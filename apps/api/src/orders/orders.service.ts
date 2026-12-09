import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  customerCanRequestCancel,
  lineTotal,
  roundUpToStep,
  type CancellationRequestDto,
  ORDER_GROUP_STATUSES,
  ORDER_RANGE_DAYS,
  parseOrderNumber,
  type OrderGroup,
  type OrderHistoryDto,
  type OrderLineDto,
  type ReorderResultDto,
  money,
  nextStatus,
  orderNumber,
  orderTotals,
  quantityProblem,
  staffCanCancel,
  type Role,
  STATUS_PERMISSION,
  unitPriceFor,
  type CheckoutDto,
  type DeliveryOptionDto,
  type OrderDto,
  type OrderStatus,
  type OrderSummaryDto,
  type Paginated,
  type PaymentMethod,
  type PaymentOptionDto,
  type PaymentRedirectDto,
  type PlaceOrderResultDto,
  type ShopSettings,
  type NotificationKind,
} from '@bossone/shared';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../auth/auth-user';
import { AuditService } from '../audit/audit.service';
import { PRODUCT_IMAGES_BUCKET, StorageService } from '../common/storage/storage.service';
import { loadEnv } from '../config/env';
import { SupabaseAdminService } from '../common/supabase/supabase-admin.service';
import { checkoutEligibility } from './checkout-eligibility';
import { DeliveryTrackingService } from '../modules/location/delivery-tracking.service';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { InventoryService } from '../inventory/inventory.service';
import { onStorefront } from '../products/products.service';
import { LoyaltyService } from '../loyalty/loyalty.service';
import { SupportService } from '../support/support.service';
import type { ListOrdersQuery, OrderHistoryQuery, PlaceOrderDto } from './dto';
import { checkoutFields, notificationIsGenuine, PAYHERE_CHECKOUT_URL, PAYHERE_STATUS, type PayHereNotification } from './payhere';
import { ShopSettingsService } from './shop-settings.service';
import { InspectionsService } from './inspections.service';

const orderInclude = {
  items: { orderBy: { productName: 'asc' as const } },
  events: { orderBy: { createdAt: 'asc' as const } },
  cancellationRequests: { orderBy: { createdAt: 'desc' as const }, take: 1 },
} satisfies Prisma.OrderInclude;

type OrderRecord = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

/** Same limit as the cart itself (ShopService). */
const MAX_CART_LINES = 100;

const cartLinesInclude = {
  items: {
    orderBy: { addedAt: 'asc' as const },
    include: {
      variant: {
        include: {
          priceTiers: { orderBy: { minQty: 'asc' as const } },
          product: { include: { brand: { select: { name: true } }, category: { select: { customerVisible: true } }, images: { orderBy: { sortOrder: 'asc' as const }, take: 1 } } },
        },
      },
    },
  },
} satisfies Prisma.CartInclude;

/**
 * Checkout, orders and delivery tracking (Section C).
 *
 * - Prices are worked out here from the current price and volume tiers; the browser never sends prices.
 * - Stock is reserved when the order is placed (and returned if it is cancelled), inside one
 *   transaction, so two salons can never buy the same last unit.
 * - The order keeps a copy of names, prices and the address, so later changes never alter it.
 */
/** Status changes the customer is told about. */
const STATUS_NOTICE: Partial<Record<OrderStatus, NotificationKind>> = {
  PICKED: 'ORDER_PICKED',
  QC_PASSED: 'ORDER_QC_PASSED',
  OUT_FOR_DELIVERY: 'ORDER_OUT_FOR_DELIVERY',
  DELIVERED: 'ORDER_DELIVERED',
};

@Injectable()
export class OrdersService {
  private readonly log = new Logger(OrdersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
    private readonly settings: ShopSettingsService,
    private readonly support: SupportService,
    private readonly notifications: NotificationsService,
    private readonly loyalty: LoyaltyService,
    private readonly inspections: InspectionsService,
    private readonly inventory: InventoryService,
    private readonly deliveryTracking: DeliveryTrackingService,
    private readonly supabaseAdmin: SupabaseAdminService,
  ) {}

  /* ---------------- Checkout ---------------- */

  async checkout(user: AuthUser): Promise<CheckoutDto> {
    const emailVerified = await this.supabaseAdmin.isEmailConfirmed(user.authUserId);
    const [cart, settings, discount, eligibility] = await Promise.all([
      this.prisma.cart.findUnique({ where: { userId: user.id }, include: cartLinesInclude }),
      this.settings.get(),
      this.loyalty.discountFor(user.id),
      checkoutEligibility(this.prisma, user.id, emailVerified),
    ]);
    const addresses = eligibility.problem ? [] : await this.deliveryOptions(user, eligibility.salonIds);
    const lines = this.priceLines(cart?.items ?? []);
    const problems = lines.filter((l) => l.problem).map((l) => `${l.productName}: ${l.problem}`);
    if (lines.length === 0) problems.push('Your cart is empty');
    if (eligibility.problem) problems.push(eligibility.problem);
    else if (addresses.length === 0) problems.push('Choose a delivery address for an eligible salon');
    const subtotal = lines.reduce((sum, l) => sum + l.lineTotal, 0);
    const totals = orderTotals(subtotal, settings, discount?.percent ?? null);
    return {
      ready: problems.length === 0,
      problems,
      itemCount: lines.length,
      unitCount: lines.reduce((sum, l) => sum + l.quantity, 0),
      subtotal: totals.subtotal.toFixed(2),
      discount: totals.discount.toFixed(2),
      discountLabel: totals.discount > 0 && discount ? discount.label : null,
      deliveryFee: totals.deliveryFee.toFixed(2),
      total: totals.total.toFixed(2),
      toFreeDelivery: totals.toFreeDelivery.toFixed(2),
      freeDeliveryFrom: settings.freeDeliveryFrom.toFixed(2),
      addresses,
      payments: this.paymentOptions(totals.total, settings),
    };
  }

  /**
   * Delivery branches: the customer's saved addresses. A registered salon without a saved address is
   * added once as a delivery address, so a new customer can check out straight after registering.
   */
  private async deliveryOptions(user: AuthUser, salonIds: string[]): Promise<DeliveryOptionDto[]> {
    const [salons, existing] = await Promise.all([
      this.prisma.salon.findMany({ where: { ownerId: user.id, archivedAt: null, id: { in: salonIds } } }),
      this.prisma.address.findMany({ where: { userId: user.id, deletedAt: null } }),
    ]);
    const missing = salons.filter((s) => !existing.some((a) => a.salonId === s.id));
    if (missing.length > 0) {
      const profile = await this.prisma.user.findUnique({ where: { id: user.id }, select: { fullName: true } });
      for (const [i, s] of missing.entries()) {
        await this.prisma.address.create({
          data: {
            userId: user.id,
            salonId: s.id,
            label: s.branchTag ? `${s.tradeName} (${s.branchTag})` : s.tradeName,
            recipientName: profile?.fullName ?? s.tradeName,
            phone: s.phone,
            line1: s.street,
            city: s.city,
            district: s.district,
            province: s.province,
            postalCode: s.postalCode,
            latitude: s.latitude,
            longitude: s.longitude,
            isDefault: existing.length === 0 && i === 0,
          },
        });
      }
    }
    const rows = await this.prisma.address.findMany({
      where: {
        userId: user.id,
        deletedAt: null,
        OR: [{ salonId: null }, { salonId: { in: salonIds } }],
      },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    });
    return rows.map((a) => ({
      id: a.id,
      label: a.label,
      recipientName: a.recipientName,
      phone: a.phone,
      line1: a.line1,
      line2: a.line2,
      city: a.city,
      district: a.district,
      province: a.province,
      postalCode: a.postalCode,
      notes: a.driverNotes,
      isDefault: a.isDefault,
    }));
  }

  private onlineConfigured(): boolean {
    const env = loadEnv();
    return !!(env.PAYHERE_MERCHANT_ID && env.PAYHERE_MERCHANT_SECRET);
  }

  private paymentOptions(total: number, settings: ShopSettings): PaymentOptionDto[] {
    const cod = total <= settings.codMaxTotal;
    return [
      {
        method: 'ONLINE_CARD',
        available: this.onlineConfigured(),
        reason: this.onlineConfigured() ? null : 'Online card payment is not switched on yet',
      },
      {
        method: 'CASH_ON_DELIVERY',
        available: cod,
        reason: cod ? null : `Cash on delivery is for orders up to LKR ${settings.codMaxTotal.toLocaleString('en-LK')}`,
      },
    ];
  }

  /** Works out each cart line's price and checks it can still be bought. */
  private priceLines(items: Prisma.CartGetPayload<{ include: typeof cartLinesInclude }>['items']) {
    return items.map((item) => {
      const v = item.variant;
      const tiers = v.priceTiers.map((t) => ({ minQty: t.minQty, unitPrice: t.unitPrice.toFixed(2), label: t.label }));
      const base = v.price?.toFixed(2) ?? '0';
      const sellable = v.isActive && v.price !== null && onStorefront(v.product);
      return {
        cartItemId: item.id,
        variant: v,
        productName: v.product.name,
        quantity: item.quantity,
        unitPrice: unitPriceFor(base, tiers, item.quantity),
        lineTotal: money(lineTotal(base, tiers, item.quantity)),
        problem: sellable ? quantityProblem(item.quantity, v.moq, v.availableQty, v.orderIncrement) : 'No longer available',
      };
    });
  }

  /* ---------------- Place an order ---------------- */

  async place(user: AuthUser, dto: PlaceOrderDto): Promise<PlaceOrderResultDto> {
    // Same checkout submitted twice (double click, slow network): return the first order.
    const already = await this.prisma.order.findUnique({ where: { checkoutToken: dto.checkoutToken }, include: orderInclude });
    if (already) {
      if (already.userId !== user.id) throw new ConflictException('Please refresh the page and try again');
      return { order: await this.toDto(already), payment: null };
    }

    const [settings, discount, emailVerified] = await Promise.all([
      this.settings.get(),
      this.loyalty.discountFor(user.id),
      this.supabaseAdmin.isEmailConfirmed(user.authUserId),
    ]);

    let order: OrderRecord;
    try {
      order = await this.prisma.$transaction(
        async (tx) => {
          // Re-evaluate the account and selected address on the server before reserving stock.
          const eligibility = await checkoutEligibility(tx, user.id, emailVerified);
          if (eligibility.problem) throw new ForbiddenException(eligibility.problem);
          const address = await tx.address.findFirst({
            where: {
              id: dto.addressId,
              userId: user.id,
              deletedAt: null,
              OR: [{ salonId: null }, { salonId: { in: eligibility.salonIds } }],
            },
          });
          if (!address) throw new BadRequestException('Choose a delivery address for an eligible salon');
          const cart = await tx.cart.findUnique({ where: { userId: user.id }, include: cartLinesInclude });
          const lines = this.priceLines(cart?.items ?? []);
          if (lines.length === 0) throw new BadRequestException('Your cart is empty');
          const problem = lines.find((l) => l.problem);
          if (problem) throw new BadRequestException(`${problem.productName}: ${problem.problem}`);

          const totals = orderTotals(lines.reduce((sum, l) => sum + l.lineTotal, 0), settings, discount?.percent ?? null);
          const payment = this.paymentOptions(totals.total, settings).find((p) => p.method === dto.paymentMethod);
          if (!payment?.available) throw new BadRequestException(payment?.reason ?? 'Choose a payment method');

          // Reserve stock. The condition makes this safe when two orders race for the last units.
          for (const l of lines) {
            const reserved = await tx.productVariant.updateMany({
              where: { id: l.variant.id, availableQty: { gte: l.quantity } },
              data: { availableQty: { decrement: l.quantity } },
            });
            if (reserved.count === 0) {
              throw new ConflictException(`${l.productName}: only ${l.variant.availableQty} left. Please update your cart.`);
            }
          }

          const created = await tx.order.create({
            data: {
              userId: user.id,
              checkoutToken: dto.checkoutToken,
              paymentMethod: dto.paymentMethod,
              subtotal: totals.subtotal,
              discount: totals.discount,
              discountLabel: totals.discount > 0 && discount ? discount.label : null,
              deliveryFee: totals.deliveryFee,
              total: totals.total,
              itemCount: lines.length,
              unitCount: lines.reduce((sum, l) => sum + l.quantity, 0),
              addressId: address.id,
              shipLabel: address.label,
              shipName: address.recipientName,
              shipPhone: address.phone,
              shipLine1: address.line1,
              shipLine2: address.line2,
              shipCity: address.city,
              shipDistrict: address.district,
              shipProvince: address.province,
              shipPostal: address.postalCode,
              shipCountry: address.countryCode,
              shipFormatted: address.formattedAddress,
              // Frozen destination pin: editing or deleting the address later never moves it.
              shipLatitude: address.latitude,
              shipLongitude: address.longitude,
              notes: dto.notes?.trim() || address.driverNotes || null,
              items: {
                create: lines.map((l) => ({
                  productId: l.variant.product.id,
                  variantId: l.variant.id,
                  sku: l.variant.sku,
                  productName: l.variant.product.name,
                  brandName: l.variant.product.brand?.name ?? null,
                  variantName: l.variant.name,
                  packLabel: l.variant.packLabel,
                  unitsPerPack: l.variant.unitsPerPack,
                  // Wholesale rules at the time of ordering (later changes never alter this order).
                  moq: l.variant.moq,
                  orderIncrement: l.variant.orderIncrement,
                  imagePath: l.variant.product.images[0]?.storagePath ?? null,
                  quantity: l.quantity,
                  unitPrice: l.unitPrice,
                  lineTotal: l.lineTotal,
                })),
              },
              events: { create: [{ status: 'PLACED', actorId: user.id }] },
            },
            include: orderInclude,
          });

          await tx.cartItem.deleteMany({ where: { id: { in: lines.map((l) => l.cartItemId) } } });
          await this.audit.record(
            { actorId: user.id, action: 'order.place', entityType: 'Order', entityId: created.id, newValues: { total: totals.total, paymentMethod: dto.paymentMethod } },
            tx,
          );
          return created;
        },
        { timeout: 15000 },
      );
    } catch (err) {
      // The same checkout token arrived twice at the same moment: return the order the first one made.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        const first = await this.prisma.order.findUnique({ where: { checkoutToken: dto.checkoutToken }, include: orderInclude });
        if (first && first.userId === user.id) return { order: await this.toDto(first), payment: null };
      }
      throw err;
    }

    await this.notifications.notify(user.id, 'ORDER_PLACED', { orderId: order.id, orderNumber: orderNumber(order.number, order.placedAt), total: order.total.toFixed(2) });
    const payment = order.paymentMethod === 'ONLINE_CARD' ? await this.paymentRedirect(user, order) : null;
    return { order: await this.toDto(order), payment };
  }

  /** Return only the caller's matching order; foreign and unknown tokens look identical. */
  async recoverCheckout(user: AuthUser, token: string): Promise<{ orderId: string | null }> {
    const order = await this.prisma.order.findFirst({
      where: { checkoutToken: token, userId: user.id },
      select: { id: true },
    });
    return { orderId: order?.id ?? null };
  }

  /* ---------------- Customer views ---------------- */

  async list(user: AuthUser, query: ListOrdersQuery): Promise<Paginated<OrderSummaryDto>> {
    const where: Prisma.OrderWhereInput = { userId: user.id, ...(query.status ? { status: query.status } : {}) };
    return this.page(where, query);
  }

  async get(user: AuthUser, id: string): Promise<OrderDto> {
    const order = await this.prisma.order.findFirst({ where: { id, userId: user.id }, include: orderInclude });
    if (!order) throw new NotFoundException('Order not found');
    return this.toDto(order);
  }

  /** My Orders (H07): tab counts, search, branch and timeframe filters, full lines for each order. */
  async history(user: AuthUser, query: OrderHistoryQuery): Promise<OrderHistoryDto> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 5;
    const base: Prisma.OrderWhereInput[] = [{ userId: user.id }];
    if (query.paymentStatus) base.push({ paymentStatus: query.paymentStatus });
    if (query.branch) base.push({ addressId: query.branch });
    const days = ORDER_RANGE_DAYS[query.range ?? 'all'];
    if (days) base.push({ placedAt: { gte: new Date(Date.now() - days * 86_400_000) } });
    const q = query.q?.trim();
    if (q) {
      const n = parseOrderNumber(q);
      base.push({
        OR: [
          ...(n !== null ? [{ number: n }] : []),
          {
            items: {
              some: {
                OR: [
                  { productName: { contains: q, mode: 'insensitive' } },
                  { sku: { contains: q, mode: 'insensitive' } },
                  { brandName: { contains: q, mode: 'insensitive' } },
                ],
              },
            },
          },
        ],
      });
    }
    const inGroup = (g: OrderGroup): Prisma.OrderWhereInput => (g === 'all' ? {} : { status: { in: ORDER_GROUP_STATUSES[g] } });
    const group = query.group ?? 'all';
    const where: Prisma.OrderWhereInput = { AND: [...base, inGroup(group)] };

    const [rows, total, all, active, completed, cancelled, branchRows] = await Promise.all([
      this.prisma.order.findMany({
        where,
        orderBy: { placedAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { items: { orderBy: { productName: 'asc' } }, cancellationRequests: { orderBy: { createdAt: 'desc' }, take: 1 } },
      }),
      this.prisma.order.count({ where }),
      this.prisma.order.count({ where: { AND: base } }),
      this.prisma.order.count({ where: { AND: [...base, inGroup('active')] } }),
      this.prisma.order.count({ where: { AND: [...base, inGroup('completed')] } }),
      this.prisma.order.count({ where: { AND: [...base, inGroup('cancelled')] } }),
      this.prisma.order.findMany({
        where: { userId: user.id, addressId: { not: null } },
        distinct: ['addressId'],
        orderBy: { placedAt: 'desc' },
        select: { addressId: true, shipLabel: true },
      }),
    ]);
    const unread = await this.support.unreadForOrders(user.id, rows.map((r) => r.id));

    return {
      items: rows.map((o) => ({
        ...this.toSummary(o, o.items),
        address: { label: o.shipLabel, recipientName: o.shipName, line1: o.shipLine1, city: o.shipCity },
        lines: o.items.map((i) => this.toLine(i)),
        deliveredAt: o.deliveredAt?.toISOString() ?? null,
        cancelledAt: o.cancelledAt?.toISOString() ?? null,
        canRequestCancel: this.canRequestCancel(o.status as OrderStatus, o.cancellationRequests[0]?.status),
        cancelPending: o.cancellationRequests[0]?.status === 'PENDING',
        unreadMessages: unread.get(o.id) ?? 0,
      })),
      page,
      pageSize,
      total,
      counts: { all, active, completed, cancelled },
      branches: branchRows.map((b) => ({ id: b.addressId as string, label: b.shipLabel })),
    };
  }

  /**
   * Buy again: puts the products of an earlier order back in the cart — all of them, or only the
   * chosen lines. Prices are never copied from the old order: the cart always uses today's price,
   * stock, MOQ and order increment. Lines that can't be bought are skipped and listed.
   */
  async reorder(user: AuthUser, id: string, itemIds?: string[]): Promise<ReorderResultDto> {
    const order = await this.prisma.order.findFirst({ where: { id, userId: user.id }, include: { items: true } });
    if (!order) throw new NotFoundException('Order not found');
    const chosen = itemIds?.length ? order.items.filter((i) => itemIds.includes(i.id)) : order.items;
    if (itemIds?.length && chosen.length !== new Set(itemIds).size) throw new BadRequestException('Some of the chosen products are not on this order');
    const cart = await this.prisma.cart.upsert({ where: { userId: user.id }, update: {}, create: { userId: user.id } });
    let lines = await this.prisma.cartItem.count({ where: { cartId: cart.id } });
    const result: ReorderResultDto = { added: 0, skipped: [] };

    for (const item of chosen) {
      const variant = item.variantId
        ? await this.prisma.productVariant.findUnique({ where: { id: item.variantId }, include: { product: { include: { category: { select: { customerVisible: true } } } } } })
        : null;
      if (!variant || !variant.isActive || variant.price === null || !onStorefront(variant.product)) {
        result.skipped.push({ name: item.productName, reason: 'No longer available' });
        continue;
      }
      const existing = await this.prisma.cartItem.findUnique({ where: { cartId_variantId: { cartId: cart.id, variantId: variant.id } } });
      const wanted = (existing?.quantity ?? 0) + item.quantity;
      const quantity = roundUpToStep(wanted, variant.moq, variant.orderIncrement);
      const problem = quantityProblem(quantity, variant.moq, variant.availableQty, variant.orderIncrement);
      if (problem) {
        result.skipped.push({ name: item.productName, reason: problem });
        continue;
      }
      if (existing) {
        await this.prisma.cartItem.update({ where: { id: existing.id }, data: { quantity } });
      } else {
        if (lines >= MAX_CART_LINES) {
          result.skipped.push({ name: item.productName, reason: 'Your cart is full' });
          continue;
        }
        await this.prisma.cartItem.create({ data: { cartId: cart.id, variantId: variant.id, quantity } });
        lines += 1;
      }
      result.added += 1;
    }
    return result;
  }

  /* ---------------- Cancellation requests (H10) ---------------- */

  private canRequestCancel(status: OrderStatus, latest?: string | null): boolean {
    return customerCanRequestCancel(status) && latest !== 'PENDING';
  }

  /** The customer asks to cancel. Nothing changes on the order or the stock until the Accountant decides. */
  async requestCancel(user: AuthUser, id: string, reason: string): Promise<OrderDto> {
    const text = reason.trim();
    if (text.length < 3) throw new BadRequestException('Tell us why you want to cancel');
    await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({ where: { id, userId: user.id }, include: { cancellationRequests: { where: { status: 'PENDING' } } } });
      if (!order) throw new NotFoundException('Order not found');
      if (!customerCanRequestCancel(order.status as OrderStatus)) {
        throw new BadRequestException('This order has left for delivery and can no longer be cancelled. Please message us in the order chat.');
      }
      if (order.cancellationRequests.length > 0) throw new ConflictException('A cancellation request is already waiting for a decision');
      const created = await tx.cancellationRequest.create({ data: { orderId: id, customerId: user.id, reason: text } });
      await this.audit.record({ actorId: user.id, action: 'order.cancel_request', entityType: 'CancellationRequest', entityId: created.id, newValues: { orderId: id, reason: text } }, tx);
    });
    return this.get(user, id);
  }

  /** The customer takes the request back while it is still waiting. */
  async withdrawCancel(user: AuthUser, id: string): Promise<OrderDto> {
    const moved = await this.prisma.cancellationRequest.updateMany({
      where: { orderId: id, customerId: user.id, status: 'PENDING' },
      data: { status: 'WITHDRAWN', decidedAt: new Date() },
    });
    if (moved.count === 0) throw new NotFoundException('There is no waiting cancellation request on this order');
    return this.get(user, id);
  }

  /** Staff contract: waiting requests, oldest first (permission cancellations.decide). */
  async pendingCancellations(): Promise<(CancellationRequestDto & { orderId: string; orderNumber: string; orderStatus: OrderStatus; total: string })[]> {
    const rows = await this.prisma.cancellationRequest.findMany({
      where: { status: 'PENDING' },
      orderBy: { createdAt: 'asc' },
      take: 200,
      include: { order: { select: { id: true, number: true, placedAt: true, status: true, total: true } } },
    });
    return rows.map((r) => ({
      ...this.toCancellation(r),
      orderId: r.order.id,
      orderNumber: orderNumber(r.order.number, r.order.placedAt),
      orderStatus: r.order.status as OrderStatus,
      total: r.order.total.toFixed(2),
    }));
  }

  /**
   * Staff contract: the Accountant approves (order cancelled, reserved stock released) or rejects.
   * If the order has already left for delivery the request can only be rejected.
   */
  async decideCancellation(staff: AuthUser, requestId: string, approve: boolean, note?: string): Promise<CancellationRequestDto> {
    const request = await this.prisma.cancellationRequest.findUnique({ where: { id: requestId }, include: { order: true } });
    if (!request) throw new NotFoundException('Cancellation request not found');
    if (request.status !== 'PENDING') throw new ConflictException('This request has already been decided');
    const text = note?.trim() || null;
    if (approve && !customerCanRequestCancel(request.order.status as OrderStatus)) {
      throw new BadRequestException('The order has left for delivery; it can no longer be cancelled');
    }
    if (approve) {
      await this.cancel(staff, request.orderId, `Cancelled at the customer's request: ${request.reason}`, async (tx) => {
        const current = await tx.order.findUniqueOrThrow({ where: { id: request.orderId }, select: { status: true } });
        if (!customerCanRequestCancel(current.status as OrderStatus)) throw new BadRequestException('The order has left for delivery; it can no longer be cancelled');
        const moved = await tx.cancellationRequest.updateMany({
          where: { id: requestId, status: 'PENDING' },
          data: { status: 'APPROVED', decidedById: staff.id, decidedAt: new Date(), decisionNote: text },
        });
        if (moved.count === 0) throw new ConflictException('This request has already been decided');
      }, false);
    } else {
      await this.prisma.$transaction(async (tx) => {
        const moved = await tx.cancellationRequest.updateMany({
          where: { id: requestId, status: 'PENDING' },
          data: { status: 'REJECTED', decidedById: staff.id, decidedAt: new Date(), decisionNote: text },
        });
        if (moved.count === 0) throw new ConflictException('This request has already been decided');
        await this.audit.record({ actorId: staff.id, action: 'order.cancel_rejected', entityType: 'CancellationRequest', entityId: requestId, newValues: { note: text } }, tx);
      });
    }
    await this.notifications.notify(request.customerId, approve ? 'CANCEL_APPROVED' : 'CANCEL_REJECTED', {
      orderId: request.orderId,
      orderNumber: orderNumber(request.order.number, request.order.placedAt),
      ...(text ? { reason: text } : {}),
    });
    const saved = await this.prisma.cancellationRequest.findUniqueOrThrow({ where: { id: requestId } });
    return this.toCancellation(saved);
  }

  private toCancellation(r: { id: string; status: string; reason: string; createdAt: Date; decidedAt: Date | null; decisionNote: string | null }): CancellationRequestDto {
    return {
      id: r.id,
      status: r.status as CancellationRequestDto['status'],
      reason: r.reason,
      requestedAt: r.createdAt.toISOString(),
      decidedAt: r.decidedAt?.toISOString() ?? null,
      decisionNote: r.decisionNote,
    };
  }

  /** A fresh PayHere form for an online order that is not paid yet (payment cancelled or failed). */
  async payAgain(user: AuthUser, id: string): Promise<PaymentRedirectDto> {
    const order = await this.prisma.order.findFirst({ where: { id, userId: user.id }, include: orderInclude });
    if (!order) throw new NotFoundException('Order not found');
    if (order.paymentMethod !== 'ONLINE_CARD' || order.paymentStatus === 'PAID' || order.status === 'CANCELLED') {
      throw new BadRequestException('This order does not need an online payment');
    }
    return this.paymentRedirect(user, order);
  }

  /* ---------------- Staff ---------------- */

  /**
   * Staff roles that read every order as part of their job: management, finance,
   * support, the warehouse and QC. A Deliverer is deliberately not one of them.
   */
  private static readonly ALL_ORDERS_ROLES: readonly Role[] = [
    'OWNER_ADMIN',
    'ACCOUNTANT',
    'SERVICE_MANAGER',
    'STOCK_MANAGER',
    'QUALITY_CONTROLLER',
  ];

  /**
   * A Deliverer may only reach the consignments assigned to them.
   *
   * `DeliveryAssignment` is the authorization record (it already gates every GPS
   * read and write), so the same record scopes order reads and delivery actions.
   * Returns an extra `where` fragment: empty for a role that reads everything,
   * an assignment filter for a Deliverer. An account carrying both a Deliverer
   * and a broader staff role still reads everything.
   */
  private assignmentScope(user: AuthUser): Prisma.OrderWhereInput {
    const readsAll = (user.roles ?? []).some((r) => OrdersService.ALL_ORDERS_ROLES.includes(r));
    if (readsAll || !user.permissions.has('delivery.read_assigned')) return {};
    return { deliveryAssignment: { delivererId: user.id } };
  }

  async listAll(user: AuthUser, query: ListOrdersQuery): Promise<Paginated<OrderSummaryDto>> {
    return this.page({ ...(query.status ? { status: query.status } : {}), ...this.assignmentScope(user) }, query);
  }

  async getAny(user: AuthUser, id: string): Promise<OrderDto> {
    // The assignment filter is part of the lookup, so an order that is not this
    // Deliverer's reads as missing rather than confirming that it exists.
    const order = await this.prisma.order.findFirst({
      where: { id, ...this.assignmentScope(user) },
      include: orderInclude,
    });
    if (!order) throw new NotFoundException('Order not found');
    return this.toDto(order, true);
  }

  /** Throws unless this actor may act on the order at all. */
  private async assertMayHandle(user: AuthUser, id: string): Promise<void> {
    const scope = this.assignmentScope(user);
    if (Object.keys(scope).length === 0) return;
    const mine = await this.prisma.order.findFirst({ where: { id, ...scope }, select: { id: true } });
    if (!mine) throw new NotFoundException('Order not found');
  }

  /** Moves an order one step along (picked → QC → out for delivery → delivered), or cancels it. */
  async advance(user: AuthUser, id: string, to: OrderStatus, note?: string): Promise<OrderDto> {
    if (to === 'PLACED') throw new BadRequestException('Orders cannot be moved back to "placed"');
    await this.assertMayHandle(user, id);
    if (!user.permissions.has(STATUS_PERMISSION[to])) throw new ForbiddenException('Your role cannot set this status');
    const order = await this.prisma.order.findUnique({ where: { id } });
    if (!order) throw new NotFoundException('Order not found');
    const current = order.status as OrderStatus;

    if (to === 'CANCELLED') {
      if (!staffCanCancel(current)) throw new BadRequestException('Delivered or cancelled orders cannot be cancelled');
      return this.cancel(user, id, note?.trim() || 'Cancelled by BOSSONE.LK');
    }
    if (nextStatus(current) !== to) {
      throw new BadRequestException(`This order is "${current}". The next step is "${nextStatus(current) ?? 'none'}".`);
    }
    if (order.paymentMethod === 'ONLINE_CARD' && order.paymentStatus !== 'PAID') {
      throw new BadRequestException('Wait for the online payment before preparing this order');
    }
    if (to === 'DELIVERED') {
      if (user.permissions.has('delivery.update') && !order.arrivedAt) {
        throw new ConflictException('Mark the delivery as arrived before completing the handover.');
      }
      // The customer is checking the goods at the door: wait for the inspection to be submitted.
      const inspection = await this.prisma.deliveryInspection.findUnique({ where: { orderId: id } });
      if (inspection && inspection.status !== 'SUBMITTED') {
        throw new ConflictException('The customer is still inspecting this delivery. Wait until they submit it.');
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      // Guard against two staff members pressing the button at the same time.
      const moved = await tx.order.updateMany({
        where: { id, status: current },
        data: { status: to, ...(to === 'DELIVERED' ? { deliveredAt: new Date() } : {}) },
      });
      if (moved.count === 0) throw new ConflictException('Someone else just updated this order. Refresh to see it.');
      await tx.orderEvent.create({ data: { orderId: id, status: to, note: note?.trim() || null, actorId: user.id } });
      // The goods leave the warehouse: reserved units now leave physical stock.
      if (to === 'OUT_FOR_DELIVERY') await this.inventory.recordDispatch(tx, id, user.id);
      await this.audit.record({ actorId: user.id, action: 'order.status', entityType: 'Order', entityId: id, oldValues: { status: current }, newValues: { status: to } }, tx);
      return tx.order.findUniqueOrThrow({ where: { id }, include: orderInclude });
    });
    await this.noteInChat(id, to);
    await this.notifyStatus(updated.userId, updated.id, updated.number, updated.placedAt, to);
    if (to === 'DELIVERED') await this.loyalty.awardForOrder(id);
    // Delivered or cancelled: live location collection ends and the stored position is removed.
    await this.deliveryTracking.syncFromOrderStatus(id, to);
    return this.toDto(updated, true);
  }

  /* ---------------- Delivery contracts (Deliverer) ---------------- */

  /** Deliverer reports arriving at the branch. The customer can now inspect the goods (H09). */
  async arrived(staff: AuthUser, id: string, note?: string): Promise<OrderDto> {
    await this.assertMayHandle(staff, id);
    const order = await this.prisma.order.findUnique({ where: { id } });
    if (!order) throw new NotFoundException('Order not found');
    if (order.status !== 'OUT_FOR_DELIVERY') throw new BadRequestException('Only an order that is out for delivery can be marked as arrived');
    if (order.arrivedAt) return this.getAny(staff, id);
    const updated = await this.prisma.$transaction(async (tx) => {
      const moved = await tx.order.updateMany({ where: { id, status: 'OUT_FOR_DELIVERY', arrivedAt: null }, data: { arrivedAt: new Date() } });
      if (moved.count === 0) throw new ConflictException('This order was just updated. Refresh to see it.');
      await this.audit.record({ actorId: staff.id, action: 'delivery.arrived', entityType: 'Order', entityId: id, newValues: { note: note?.trim() || null } }, tx);
      return tx.order.findUniqueOrThrow({ where: { id }, include: orderInclude });
    });
    await this.notifications.notify(updated.userId, 'DELIVERY_ARRIVED', { orderId: id, orderNumber: orderNumber(updated.number, updated.placedAt) });
    return this.toDto(updated, true);
  }

  /**
   * Deliverer records cash collected for a cash-on-delivery order.
   *
   * BOSSONE settles COD in one movement: the deliverer either collects the whole
   * order total or collects nothing. There is no partial payment state, and a
   * short collection is not recorded as one — an order that cannot be paid in
   * full at the door is a delivery exception (POST /staff/exceptions), which is
   * what the Deliverer app offers beside this action.
   *
   * So this endpoint accepts exactly the amount outstanding and writes one
   * collection row. The order remains PENDING until an Accountant records the
   * matching cash handover; collection at the door is not payment reconciliation.
   */
  async collectCod(staff: AuthUser, id: string, amount: number, note?: string): Promise<OrderDto> {
    const cash = money(amount);
    if (!(cash > 0)) throw new BadRequestException('Enter the amount collected');
    await this.assertMayHandle(staff, id);
    const result = await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({ where: { id } });
      if (!order) throw new NotFoundException('Order not found');
      if (order.paymentMethod !== 'CASH_ON_DELIVERY') throw new BadRequestException('This order is not cash on delivery');
      if (order.status === 'CANCELLED') throw new BadRequestException('This order is cancelled');
      if (order.status !== 'OUT_FOR_DELIVERY' && order.status !== 'DELIVERED') throw new BadRequestException('Cash is collected at delivery');
      if (order.paymentStatus === 'PAID') throw new BadRequestException('This order is already paid');

      const total = Number(order.total);
      const before = Number(order.codCollected);
      if (before >= total) throw new ConflictException('The full cash amount is already recorded and is awaiting Accountant handover confirmation.');
      const due = money(total - before);

      // Full collection only. `due` is the whole total for a clean order, and the
      // remainder for one carrying a historical part-collection from before this
      // rule; either way the order leaves this call either PAID or untouched.
      if (cash !== due) {
        throw new BadRequestException(
          `Collect the full amount due, LKR ${due.toFixed(2)}. BOSSONE does not accept part payment — ` +
            'if the customer cannot pay in full, report a delivery exception instead.',
        );
      }

      // Optimistic guard: two collections recorded at once can't both use the old total.
      const moved = await tx.order.updateMany({
        where: { id, codCollected: order.codCollected, paymentStatus: { not: 'PAID' } },
        data: { codCollected: money(before + cash) },
      });
      if (moved.count === 0) throw new ConflictException('Another collection was just recorded. Refresh and try again.');
      await tx.codCollection.create({ data: { orderId: id, amount: cash, note: note?.trim() || null, collectedById: staff.id } });
      await this.audit.record({ actorId: staff.id, action: 'payment.cod_collected', entityType: 'Order', entityId: id, oldValues: { collected: before }, newValues: { collected: money(before + cash), paymentStatus: order.paymentStatus } }, tx);
      return { order: await tx.order.findUniqueOrThrow({ where: { id }, include: orderInclude }) };
    });
    return this.toDto(result.order, true);
  }

  /* ---------------- PayHere ---------------- */

  private async paymentRedirect(user: AuthUser, order: OrderRecord): Promise<PaymentRedirectDto> {
    const env = loadEnv();
    if (!env.PAYHERE_MERCHANT_ID || !env.PAYHERE_MERCHANT_SECRET) {
      throw new BadRequestException('Online card payment is not switched on yet');
    }
    const customer = await this.prisma.user.findUnique({ where: { id: user.id }, select: { fullName: true, email: true, phone: true } });
    const [firstName, ...rest] = (customer?.fullName ?? order.shipName).trim().split(/\s+/);
    const number = orderNumber(order.number, order.placedAt);
    return {
      action: env.PAYHERE_SANDBOX ? PAYHERE_CHECKOUT_URL.sandbox : PAYHERE_CHECKOUT_URL.live,
      fields: checkoutFields({
        merchantId: env.PAYHERE_MERCHANT_ID,
        secret: env.PAYHERE_MERCHANT_SECRET,
        orderId: number,
        orderLabel: `BOSSONE.LK order ${number}`,
        amount: order.total.toString(),
        returnUrl: `${env.WEB_URL}/orders/${order.id}?payment=return`,
        cancelUrl: `${env.WEB_URL}/orders/${order.id}?payment=cancelled`,
        notifyUrl: `${env.API_PUBLIC_URL}/payments/payhere/notify`,
        customer: {
          firstName: firstName || 'Customer',
          lastName: rest.join(' ') || '-',
          email: customer?.email ?? '',
          phone: customer?.phone ?? order.shipPhone,
          address: [order.shipLine1, order.shipLine2].filter(Boolean).join(', '),
          city: order.shipCity,
        },
      }),
    };
  }

  /** PayHere server callback. Checks the signature and the amount before marking the order paid. */
  async payhereNotify(n: PayHereNotification): Promise<void> {
    const env = loadEnv();
    if (!env.PAYHERE_MERCHANT_ID || !env.PAYHERE_MERCHANT_SECRET) return;
    if (!notificationIsGenuine(n, env.PAYHERE_MERCHANT_ID, env.PAYHERE_MERCHANT_SECRET)) {
      this.log.warn(`Rejected PayHere notification with a bad signature for ${n.order_id ?? '?'}`);
      return;
    }
    const match = /^BO-\d{4}-(\d+)$/.exec(n.order_id ?? '');
    if (!match) return;
    const order = await this.prisma.order.findUnique({ where: { number: Number(match[1]) } });
    if (!order || order.paymentMethod !== 'ONLINE_CARD' || order.paymentStatus === 'PAID') return;

    if (n.status_code === PAYHERE_STATUS.SUCCESS) {
      if (n.payhere_currency !== 'LKR' || Number(n.payhere_amount) !== Number(order.total)) {
        this.log.error(`PayHere amount mismatch for ${n.order_id}: ${n.payhere_amount} ${n.payhere_currency}`);
        return;
      }
      await this.prisma.$transaction(async (tx) => {
        await tx.order.update({ where: { id: order.id }, data: { paymentStatus: 'PAID', paidAt: new Date(), paymentRef: n.payment_id ?? null } });
        await this.audit.record({ actorId: null, action: 'order.paid_online', entityType: 'Order', entityId: order.id, newValues: { paymentId: n.payment_id ?? null } }, tx);
      });
      await this.notifications.notify(order.userId, 'PAYMENT_CONFIRMED', { orderId: order.id, orderNumber: orderNumber(order.number, order.placedAt), total: order.total.toFixed(2) });
      await this.loyalty.awardForOrder(order.id);
    } else if (n.status_code === PAYHERE_STATUS.FAILED || n.status_code === PAYHERE_STATUS.CANCELLED || n.status_code === PAYHERE_STATUS.CHARGEDBACK) {
      await this.prisma.order.update({ where: { id: order.id }, data: { paymentStatus: 'FAILED' } });
      await this.notifications.notify(order.userId, 'PAYMENT_FAILED', { orderId: order.id, orderNumber: orderNumber(order.number, order.placedAt), total: order.total.toFixed(2) });
    }
  }

  /* ---------------- Helpers ---------------- */

  /** Cancels and releases the reserved stock, in one transaction. `inTx` runs inside the same transaction. */
  private async cancel(
    user: AuthUser,
    id: string,
    reason: string,
    inTx?: (tx: Prisma.TransactionClient) => Promise<void>,
    notifyCustomer = true,
  ): Promise<OrderDto> {
    const updated = await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUniqueOrThrow({ where: { id }, include: { items: true } });
      if (order.status === 'DELIVERED' || order.status === 'CANCELLED') throw new ConflictException('This order can no longer be cancelled');
      if (inTx) await inTx(tx);
      const moved = await tx.order.updateMany({
        where: { id, status: order.status },
        data: { status: 'CANCELLED', cancelledAt: new Date(), cancelReason: reason },
      });
      if (moved.count === 0) throw new ConflictException('This order was just updated. Refresh to see it.');
      // Put the reserved stock back.
      for (const item of order.items) {
        if (item.variantId) await tx.productVariant.update({ where: { id: item.variantId }, data: { availableQty: { increment: item.quantity } } });
      }
      await tx.orderEvent.create({ data: { orderId: id, status: 'CANCELLED', note: reason, actorId: user.id } });
      // Any waiting request is closed by the cancellation itself.
      await tx.cancellationRequest.updateMany({ where: { orderId: id, status: 'PENDING' }, data: { status: 'APPROVED', decidedById: user.id, decidedAt: new Date() } });
      await this.audit.record({ actorId: user.id, action: 'order.cancel', entityType: 'Order', entityId: id, oldValues: { status: order.status }, newValues: { reason } }, tx);
      return tx.order.findUniqueOrThrow({ where: { id }, include: orderInclude });
    });
    await this.noteInChat(id, 'CANCELLED');
    if (notifyCustomer && updated.userId !== user.id) {
      await this.notifications.notify(updated.userId, 'ORDER_CANCELLED', { orderId: id, orderNumber: orderNumber(updated.number, updated.placedAt), reason });
    }
    // Cancelled: live location collection ends and the stored position is removed.
    await this.deliveryTracking.syncFromOrderStatus(id, 'CANCELLED');
    return this.toDto(updated, true);
  }

  private async notifyStatus(userId: string, orderId: string, number: number, placedAt: Date, to: OrderStatus): Promise<void> {
    const kind = STATUS_NOTICE[to];
    if (kind) await this.notifications.notify(userId, kind, { orderId, orderNumber: orderNumber(number, placedAt) });
  }

  /** Posts the new status into the order's chat. A chat problem never blocks the order change. */
  private async noteInChat(orderId: string, status: OrderStatus): Promise<void> {
    try {
      await this.support.orderStatusChanged(orderId, status);
    } catch (e) {
      this.log.warn(`Could not add status note to chat for order ${orderId}: ${(e as Error).message}`);
    }
  }

  private async page(where: Prisma.OrderWhereInput, query: ListOrdersQuery): Promise<Paginated<OrderSummaryDto>> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const [rows, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        orderBy: { placedAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { items: { take: 4, orderBy: { productName: 'asc' } } },
      }),
      this.prisma.order.count({ where }),
    ]);
    return { items: rows.map((o) => this.toSummary(o, o.items)), page, pageSize, total };
  }

  private toSummary(o: Prisma.OrderGetPayload<object>, items: { imagePath: string | null }[]): OrderSummaryDto {
    return {
      id: o.id,
      number: orderNumber(o.number, o.placedAt),
      status: o.status as OrderStatus,
      paymentMethod: o.paymentMethod as PaymentMethod,
      paymentStatus: o.paymentStatus,
      total: o.total.toFixed(2),
      itemCount: o.itemCount,
      unitCount: o.unitCount,
      placedAt: o.placedAt.toISOString(),
      deliverTo: `${o.shipLabel}, ${o.shipCity}`,
      previewImages: items
        .map((i) => i.imagePath)
        .filter((p): p is string => !!p)
        .map((p) => this.storage.publicUrl(PRODUCT_IMAGES_BUCKET, p)),
    };
  }

  private toLine(i: Prisma.OrderItemGetPayload<object>): OrderLineDto {
    return {
      id: i.id,
      productId: i.productId,
      sku: i.sku,
      productName: i.productName,
      brandName: i.brandName,
      variantName: i.variantName,
      packLabel: i.packLabel,
      unitsPerPack: i.unitsPerPack,
      imageUrl: i.imagePath ? this.storage.publicUrl(PRODUCT_IMAGES_BUCKET, i.imagePath) : null,
      quantity: i.quantity,
      unitPrice: i.unitPrice.toFixed(2),
      lineTotal: i.lineTotal.toFixed(2),
    };
  }

  private async toDto(o: OrderRecord, staffView = false): Promise<OrderDto> {
    const latest = o.cancellationRequests[0] ?? null;
    const inspection = await this.inspections.forOrder(o.id);
    const status = o.status as OrderStatus;
    const due = o.paymentMethod === 'CASH_ON_DELIVERY' && o.paymentStatus !== 'PAID' ? money(Number(o.total) - Number(o.codCollected)) : 0;
    return {
      ...this.toSummary(o, o.items),
      subtotal: o.subtotal.toFixed(2),
      discount: o.discount.toFixed(2),
      discountLabel: o.discountLabel,
      deliveryFee: o.deliveryFee.toFixed(2),
      paymentRef: o.paymentRef,
      paidAt: o.paidAt?.toISOString() ?? null,
      address: {
        label: o.shipLabel,
        recipientName: o.shipName,
        phone: o.shipPhone,
        line1: o.shipLine1,
        line2: o.shipLine2,
        city: o.shipCity,
        district: o.shipDistrict,
        province: o.shipProvince,
        postalCode: o.shipPostal,
        notes: o.notes,
      },
      lines: o.items.map((i) => this.toLine(i)),
      events: o.events.map((e) => ({ status: e.status as OrderStatus, note: e.note, at: e.createdAt.toISOString() })),
      cancelledAt: o.cancelledAt?.toISOString() ?? null,
      cancelReason: o.cancelReason,
      deliveredAt: o.deliveredAt?.toISOString() ?? null,
      arrivedAt: o.arrivedAt?.toISOString() ?? null,
      canRequestCancel: !staffView && this.canRequestCancel(status, latest?.status),
      cancellation: latest ? this.toCancellation(latest) : null,
      canPayOnline: o.paymentMethod === 'ONLINE_CARD' && o.paymentStatus !== 'PAID' && status !== 'CANCELLED' && this.onlineConfigured(),
      codCollected: o.codCollected.toFixed(2),
      codDue: due.toFixed(2),
      inspection,
      canInspect: !staffView && status === 'OUT_FOR_DELIVERY' && !!o.arrivedAt && inspection?.status !== 'SUBMITTED',
    };
  }
}
