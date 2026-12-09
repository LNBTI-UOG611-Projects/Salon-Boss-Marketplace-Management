import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  BUY_AGAIN_GROUPS,
  isOrderable,
  MAX_REGULAR_PRODUCTS,
  ORDER_RANGE_DAYS,
  orderNumber,
  orderVariant,
  quantityProblem,
  roundUpToStep,
  suggestedQuantity,
  type BuyAgainDto,
  type BuyAgainGroup,
  type BuyAgainItemDto,
  type PastOrderDto,
  type ProductDto,
  type RegularListDto,
  type ReorderResultDto,
} from '@bossone/shared';
import { ProductStatus } from '@prisma/client';
import type { AuthUser } from '../auth/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { productInclude, ProductsService } from '../products/products.service';
import type { BuyAgainQueryDto } from './dto';
import { inBuyAgainGroup, summarisePurchases } from './purchases';

/** Same limit as the cart itself. */
const MAX_CART_LINES = 100;
/** How many recent delivered orders the Buy Again page offers to reorder. */
const RECENT_ORDERS = 3;

/** My Regular Products (H13) and Buy Again (H14). */
@Injectable()
export class ShoppingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly products: ProductsService,
  ) {}

  /* ---------------- My Regular Products ---------------- */

  async regular(user: AuthUser): Promise<RegularListDto> {
    const rows = await this.prisma.regularProduct.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      include: { product: { include: productInclude } },
    });
    // Products that were withdrawn stay on the list, marked unavailable, so the salon can see what changed.
    const items = rows.map((r) => {
        const product = this.products.toDto(r.product, true);
      return { product, quantity: r.quantity, addedAt: r.createdAt.toISOString(), available: isOrderable(product) };
    });
    const available = items.filter((i) => i.available).length;
    return { items, counts: { all: items.length, available, unavailable: items.length - available } };
  }

  async addRegular(user: AuthUser, productIds: string[]): Promise<RegularListDto> {
    const ids = [...new Set(productIds)];
    const [existing, found] = await Promise.all([
      this.prisma.regularProduct.findMany({ where: { userId: user.id }, select: { productId: true } }),
      this.prisma.product.findMany({ where: { id: { in: ids }, status: ProductStatus.ACTIVE }, select: { id: true } }),
    ]);
    const have = new Set(existing.map((e) => e.productId));
    const fresh = found.map((f) => f.id).filter((id) => !have.has(id));
    if (!found.length) throw new NotFoundException('Those products are not in the catalogue');
    if (have.size + fresh.length > MAX_REGULAR_PRODUCTS) {
      throw new BadRequestException(`Your regular list can hold up to ${MAX_REGULAR_PRODUCTS} products`);
    }
    if (fresh.length) {
      await this.prisma.regularProduct.createMany({
        data: fresh.map((productId) => ({ userId: user.id, productId })),
        skipDuplicates: true,
      });
    }
    return this.regular(user);
  }

  async setRegularQuantity(user: AuthUser, productId: string, quantity: number | null): Promise<{ quantity: number | null }> {
    const row = await this.prisma.regularProduct.findUnique({
      where: { userId_productId: { userId: user.id, productId } },
      include: { product: { include: { variants: { where: { isActive: true, price: { not: null } }, orderBy: { createdAt: 'asc' } } } } },
    });
    if (!row) throw new NotFoundException('This product is not on your regular list');
    const v = row.product.variants[0];
    if (quantity !== null && v) {
      const problem = quantityProblem(quantity, v.moq, Number.MAX_SAFE_INTEGER, v.orderIncrement);
      if (problem) throw new BadRequestException(problem);
    }
    await this.prisma.regularProduct.update({ where: { userId_productId: { userId: user.id, productId } }, data: { quantity } });
    return { quantity };
  }

  async removeRegular(user: AuthUser, productId: string): Promise<void> {
    await this.prisma.regularProduct.deleteMany({ where: { userId: user.id, productId } });
  }

  /** "Add Available to Cart": every orderable regular product at its usual quantity. */
  async regularToCart(user: AuthUser): Promise<ReorderResultDto> {
    const list = await this.regular(user);
    return this.addToCart(
      user,
      list.items.map((i) => ({ product: i.product, quantity: i.quantity })),
    );
  }

  /* ---------------- Buy Again ---------------- */

  async buyAgain(user: AuthUser, query: BuyAgainQueryDto): Promise<BuyAgainDto> {
    const days = ORDER_RANGE_DAYS[query.range ?? 'all'];
    const lines = await this.prisma.orderItem.findMany({
      where: {
        productId: { not: null },
        order: {
          userId: user.id,
          status: 'DELIVERED' as const,
          ...(days ? { deliveredAt: { gte: new Date(Date.now() - days * 86_400_000) } } : {}),
        },
      },
      select: { productId: true, orderId: true, quantity: true, packLabel: true, order: { select: { deliveredAt: true, placedAt: true } } },
    });
    const summaries = summarisePurchases(
      lines.map((l) => ({
        productId: l.productId as string,
        orderId: l.orderId,
        deliveredAt: l.order.deliveredAt ?? l.order.placedAt,
        quantity: l.quantity,
        packLabel: l.packLabel,
      })),
    );

    const records = summaries.length
      ? await this.prisma.product.findMany({
          where: { id: { in: summaries.map((s) => s.productId) } },
          include: productInclude,
        })
      : [];
    const byId = new Map<string, ProductDto>(records.map((r) => [r.id as string, this.products.toDto(r, true)]));

    const q = query.q?.toLowerCase();
    const matches = (p: ProductDto) =>
      (!q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || (p.brand?.name.toLowerCase().includes(q) ?? false)) &&
      (!query.category || p.category?.slug === query.category) &&
      (!query.brand || p.brand?.slug === query.brand);

    const pool: BuyAgainItemDto[] = [];
    for (const s of summaries) {
      const product = byId.get(s.productId);
      if (!product || !matches(product)) continue;
      pool.push({
        product,
        lastPurchasedAt: s.lastPurchasedAt.toISOString(),
        lastQuantity: s.lastQuantity,
        lastPackLabel: s.lastPackLabel,
        orderCount: s.orderCount,
        available: isOrderable(product),
      });
    }
    const now = Date.now();
    const group = (i: BuyAgainItemDto) => ({ lastPurchasedAt: new Date(i.lastPurchasedAt), orderCount: i.orderCount });
    const counts = Object.fromEntries(
      BUY_AGAIN_GROUPS.map((g) => [g, pool.filter((i) => inBuyAgainGroup(group(i), g, now)).length]),
    ) as Record<BuyAgainGroup, number>;
    const items = pool.filter((i) => inBuyAgainGroup(group(i), query.group ?? 'all', now));
    sortBuyAgain(items, query.sort ?? 'recent');

    return { items, counts, recentOrders: await this.recentOrders(user) };
  }

  private async recentOrders(user: AuthUser): Promise<PastOrderDto[]> {
    const orders = await this.prisma.order.findMany({
      where: { userId: user.id, status: 'DELIVERED' as const },
      orderBy: [{ deliveredAt: 'desc' }, { placedAt: 'desc' }],
      take: RECENT_ORDERS,
      include: { items: { select: { productId: true, quantity: true } } },
    });
    const productIds = [...new Set(orders.flatMap((o) => o.items.map((i) => i.productId).filter((id): id is string => !!id)))];
    const records = productIds.length
      ? await this.prisma.product.findMany({ where: { id: { in: productIds } }, include: productInclude })
      : [];
    const orderable = new Set(records.filter((r) => isOrderable(this.products.toDto(r, true))).map((r) => r.id));
    return orders.map((o) => ({
      id: o.id,
      number: orderNumber(o.number, o.placedAt),
      deliveredAt: (o.deliveredAt ?? o.placedAt).toISOString(),
      itemCount: o.items.length,
      unitCount: o.items.reduce((n, i) => n + i.quantity, 0),
      total: o.total.toFixed(2),
      availableCount: new Set(o.items.filter((i) => i.productId && orderable.has(i.productId)).map((i) => i.productId)).size,
    }));
  }

  /* ---------------- Cart ---------------- */

  /** Adds products to the cart at their usual quantity; the same rules as "Reorder all". */
  private async addToCart(user: AuthUser, wanted: { product: ProductDto; quantity: number | null }[]): Promise<ReorderResultDto> {
    const cart = await this.prisma.cart.upsert({ where: { userId: user.id }, update: {}, create: { userId: user.id } });
    let lines = await this.prisma.cartItem.count({ where: { cartId: cart.id } });
    const result: ReorderResultDto = { added: 0, skipped: [] };
    for (const { product, quantity: preferred } of wanted) {
      const v = orderVariant(product);
      if (!v || !isOrderable(product)) {
        result.skipped.push({ name: product.name, reason: 'Not available right now' });
        continue;
      }
      const existing = await this.prisma.cartItem.findUnique({ where: { cartId_variantId: { cartId: cart.id, variantId: v.id } } });
      const add = suggestedQuantity(preferred, v.moq, v.available, v.orderIncrement);
      const quantity = existing ? roundUpToStep(existing.quantity + add, v.moq, v.orderIncrement) : add;
      const problem = quantityProblem(quantity, v.moq, v.available, v.orderIncrement);
      if (problem) {
        result.skipped.push({ name: product.name, reason: problem });
        continue;
      }
      if (existing) {
        await this.prisma.cartItem.update({ where: { id: existing.id }, data: { quantity } });
      } else {
        if (lines >= MAX_CART_LINES) {
          result.skipped.push({ name: product.name, reason: 'Your cart is full' });
          continue;
        }
        await this.prisma.cartItem.create({ data: { cartId: cart.id, variantId: v.id, quantity } });
        lines += 1;
      }
      result.added += 1;
    }
    return result;
  }
}

function priceOf(p: ProductDto): number {
  const v = orderVariant(p);
  return v?.price ? Number(v.price) : Number.POSITIVE_INFINITY;
}

export function sortBuyAgain(items: BuyAgainItemDto[], sort: string): void {
  const byRecent = (a: BuyAgainItemDto, b: BuyAgainItemDto) => b.lastPurchasedAt.localeCompare(a.lastPurchasedAt);
  const cmp: Record<string, (a: BuyAgainItemDto, b: BuyAgainItemDto) => number> = {
    recent: byRecent,
    frequent: (a, b) => b.orderCount - a.orderCount || byRecent(a, b),
    name: (a, b) => a.product.name.localeCompare(b.product.name),
    price_asc: (a, b) => priceOf(a.product) - priceOf(b.product),
    price_desc: (a, b) => {
      const pa = priceOf(a.product), pb = priceOf(b.product);
      return (Number.isFinite(pb) ? pb : -1) - (Number.isFinite(pa) ? pa : -1);
    },
  };
  items.sort(cmp[sort] ?? byRecent);
}
