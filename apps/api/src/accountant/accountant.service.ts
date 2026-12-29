import { Injectable, NotFoundException } from '@nestjs/common';
import {
  adjustmentRef,
  creditNoteNumber,
  handoverRef,
  invoiceNumber,
  orderNumber,
  receiptNumber,
  refundRef,
  type AccActivityDto,
  type AccAttentionItemDto,
  type AccCustomerDetailDto,
  type AccCustomerListDto,
  type AccCustomerRowDto,
  type AccDashboardDto,
  type AccDocumentListDto,
  type AccDocumentRowDto,
  type AccOnlinePaymentListDto,
  type AccOnlinePaymentRowDto,
  type AccOrderDetailDto,
  type AccOrderListDto,
  type AccOrderRowDto,
  type AccOutstandingListDto,
  type CustomerFinanceState,
  type OnlinePaymentState,
  type Period,
} from '@bossone/shared';
import { Prisma } from '@prisma/client';
import { DAY, personName } from '../common/actor';
import { customerCode, joinAddress } from '../insights/common';
import { periodRange } from '../insights/range';
import { PrismaService } from '../prisma/prisma.service';
import type { AccListQuery } from './dto';
import { AdjustmentsService } from './adjustments.service';
import {
  cents,
  customerName,
  exceptionRef,
  expenseRef,
  money,
  ORDER_MONEY_SELECT,
  orderRow,
  orderSearch,
  pageOf,
  returnRef,
  settle,
  type MoneyOrder,
} from './ledger';

/** Most rows one list reads before it filters in memory (money states depend on adjustments). */
const SCAN_LIMIT = 5000;
const person = { select: { fullName: true, email: true } } as const;
/** Colombo calendar day (YYYY-MM-DD) of an instant. */
const colomboDay = (d: Date) => new Date(d.getTime() + 330 * 60_000).toISOString().slice(0, 10);

/**
 * Read side of the Accountant workspace. Every figure comes from the shared order, payment,
 * cash, credit-note, refund and expense records — no number is stored twice or typed in.
 */
@Injectable()
export class AccountantService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly adjustments: AdjustmentsService,
  ) {}

  range(q: { period?: Period; from?: string; to?: string }, fallback: Period = 'LAST_30') {
    const r = periodRange(q.period ?? fallback, q.from, q.to);
    return { from: new Date(r.from), to: new Date(r.to), days: r.days };
  }

  private async moneyOrders(where: Prisma.OrderWhereInput): Promise<MoneyOrder[]> {
    return this.prisma.order.findMany({ where, select: ORDER_MONEY_SELECT, orderBy: { placedAt: 'desc' }, take: SCAN_LIMIT });
  }

  /* ---------------- Dashboard ---------------- */

  async dashboard(q: AccListQuery): Promise<AccDashboardDto> {
    const r = this.range(q, 'TODAY');
    const inRange = { gte: r.from, lt: r.to };
    const [placed, onlinePaid, codRows, refunds, credits, expenses, openOrders, heldCash, handovers, pendingAdj, openReturns, exceptions, onlineInRange] = await Promise.all([
      this.moneyOrders({ placedAt: inRange, status: { not: 'CANCELLED' } }),
      this.prisma.order.aggregate({ where: { paymentMethod: 'ONLINE_CARD', paymentStatus: { in: ['PAID', 'REFUNDED'] }, paidAt: inRange }, _sum: { total: true }, _count: true }),
      this.prisma.codCollection.findMany({ where: { createdAt: inRange }, select: { amount: true, createdAt: true } }),
      this.prisma.refundPayment.aggregate({ where: { paidAt: inRange }, _sum: { amount: true } }),
      this.prisma.creditNote.aggregate({ where: { issuedAt: inRange }, _sum: { amount: true } }),
      this.prisma.expense.aggregate({ where: { status: 'PAID', expenseDate: { gte: new Date(colomboDay(r.from) + 'T00:00:00Z'), lt: new Date(colomboDay(r.to) + 'T00:00:00Z') } }, _sum: { amount: true } }),
      this.moneyOrders({ status: { not: 'CANCELLED' }, OR: [{ paymentStatus: { not: 'PAID' } }, { adjustments: { some: { status: 'APPROVED' } } }] }),
      this.prisma.codCollection.aggregate({ where: { handoverLine: null }, _sum: { amount: true } }),
      this.prisma.cashHandover.aggregate({ where: { handedOverAt: inRange }, _sum: { countedAmount: true } }),
      this.prisma.financialAdjustment.count({ where: { status: 'PENDING_APPROVAL' } }),
      this.prisma.returnCase.findMany({ where: { status: 'OPEN' }, select: { id: true, number: true, createdAt: true, order: { select: { id: true, number: true, placedAt: true, total: true, shipName: true, user: person } } }, take: 10, orderBy: { createdAt: 'asc' } }),
      this.prisma.businessException.findMany({ where: { area: 'FINANCE', status: { not: 'RESOLVED' } }, orderBy: [{ severity: 'desc' }, { detectedAt: 'asc' }], take: 20, include: { order: { select: { number: true, placedAt: true, shipName: true, user: person } } } }),
      this.moneyOrders({ paymentMethod: 'ONLINE_CARD', placedAt: inRange }),
    ]);

    // COD orders marked paid before collection records existed (older or imported data): count the
    // order's own collected amount on its paid date so every screen agrees with the order ledger.
    const legacyCod = await this.prisma.order.findMany({ where: { paymentMethod: 'CASH_ON_DELIVERY', codCollected: { gt: 0 }, codCollections: { none: {} }, paidAt: inRange }, select: { codCollected: true, paidAt: true } });
    for (const o of legacyCod) codRows.push({ amount: o.codCollected, createdAt: o.paidAt! });

    const revenue = cents(placed.reduce((s, o) => s + Number(o.total), 0));
    const codCollected = cents(codRows.reduce((s, c) => s + Number(c.amount), 0));
    const confirmed = cents(Number(onlinePaid._sum.total ?? 0) + codCollected);
    const pendingList = openOrders.map((o) => ({ o, s: settle(o) })).filter((x) => x.s.outstanding > 0);
    const pending = cents(pendingList.reduce((s, x) => s + x.s.outstanding, 0));
    const refundTotal = cents(Number(refunds._sum.amount ?? 0) + Number(credits._sum.amount ?? 0));
    const expenseTotal = Number(expenses._sum.amount ?? 0);

    // Cost of goods from recorded unit costs; lines without a cost are counted, not guessed.
    const items = placed.length
      ? await this.prisma.orderItem.findMany({ where: { orderId: { in: placed.map((o) => o.id) } }, select: { sku: true, productName: true, variantName: true, quantity: true, unitsPerPack: true, lineTotal: true, variant: { select: { unitCost: true } } } })
      : [];
    let cogs = 0;
    let uncosted = 0;
    const bySku = new Map<string, { name: string; sku: string; units: number; per: number | null; value: number }>();
    for (const it of items) {
      if (it.variant?.unitCost != null) cogs += Number(it.variant.unitCost) * it.quantity;
      else uncosted++;
      const row = bySku.get(it.sku) ?? { name: `${it.productName} ${it.variantName}`.trim(), sku: it.sku, units: 0, per: it.unitsPerPack, value: 0 };
      row.units += it.quantity;
      row.value += Number(it.lineTotal);
      bySku.set(it.sku, row);
    }
    cogs = cents(cogs);

    // COD in the period
    const codPlaced = placed.filter((o) => o.paymentMethod === 'CASH_ON_DELIVERY');
    const codExpected = cents(codPlaced.reduce((s, o) => s + settle(o).due, 0));
    const codPaidOnPlaced = cents(codPlaced.reduce((s, o) => s + Number(o.codCollected), 0));
    const activeCod = codPlaced.filter((o) => settle(o).outstanding > 0).length;

    // Online in the period
    const online = { verified: 0, verifiedCount: 0, pending: 0, pendingCount: 0, failed: 0, failedCount: 0, review: 0, reviewCount: 0 };
    for (const o of onlineInRange) {
      const t = Number(o.total);
      if (o.exceptions.length) (online.review += t), online.reviewCount++;
      else if (o.paymentStatus === 'PAID' || o.paymentStatus === 'REFUNDED') (online.verified += t), online.verifiedCount++;
      else if (o.paymentStatus === 'FAILED') (online.failed += t), online.failedCount++;
      else if (o.status !== 'CANCELLED') (online.pending += t), online.pendingCount++;
    }

    // Daily trend
    const trendMap = new Map<string, { sales: number; received: number }>();
    for (let t = r.from.getTime(); t < r.to.getTime(); t += DAY) trendMap.set(colomboDay(new Date(t + 6 * 3_600_000)), { sales: 0, received: 0 });
    for (const o of placed) {
      const d = trendMap.get(colomboDay(o.placedAt));
      if (d) d.sales += Number(o.total);
    }
    for (const c of codRows) {
      const d = trendMap.get(colomboDay(c.createdAt));
      if (d) d.received += Number(c.amount);
    }
    const paidOnline = await this.prisma.order.findMany({ where: { paymentMethod: 'ONLINE_CARD', paymentStatus: { in: ['PAID', 'REFUNDED'] }, paidAt: inRange }, select: { total: true, paidAt: true } });
    for (const o of paidOnline) {
      const d = o.paidAt && trendMap.get(colomboDay(o.paidAt));
      if (d) d.received += Number(o.total);
    }

    // Needs attention
    const attention: AccAttentionItemDto[] = [];
    for (const e of exceptions.slice(0, 5)) {
      const exp = e.expectedAmount ? Number(e.expectedAmount) : null;
      const act = e.actualAmount ? Number(e.actualAmount) : null;
      attention.push({
        kind: 'EXCEPTION',
        title: e.title,
        reference: e.order ? orderNumber(e.order.number, e.order.placedAt) : exceptionRef(e.number),
        party: e.order ? personName(e.order.user) ?? e.order.shipName : null,
        expected: exp === null ? null : money(exp),
        recorded: act === null ? null : money(act),
        difference: exp !== null && act !== null ? money(act - exp) : null,
        priority: e.severity === 'CRITICAL' || e.severity === 'HIGH' ? (e.severity === 'CRITICAL' ? 'CRITICAL' : 'HIGH') : 'MEDIUM',
        href: '/accountant/differences',
      });
    }
    for (const x of pendingList.filter((p) => p.o.paymentMethod === 'CASH_ON_DELIVERY' && p.o.status === 'DELIVERED' && p.s.paid > 0).slice(0, 3)) {
      attention.push({ kind: 'COD_SHORTFALL', title: 'COD collection below the amount due', reference: orderNumber(x.o.number, x.o.placedAt), party: customerName(x.o), expected: money(x.s.due), recorded: money(x.s.paid), difference: money(x.s.paid - x.s.due), priority: 'CRITICAL', href: `/accountant/orders?order=${x.o.id}` });
    }
    const hourAgo = Date.now() - 3_600_000;
    for (const x of pendingList.filter((p) => p.s.state === 'PENDING_GATEWAY' && p.o.placedAt.getTime() < hourAgo).slice(0, 2)) {
      attention.push({ kind: 'ONLINE_PENDING', title: 'Online payment not confirmed by the provider', reference: orderNumber(x.o.number, x.o.placedAt), party: customerName(x.o), expected: money(x.s.due), recorded: money(0), difference: money(-x.s.due), priority: 'HIGH', href: '/accountant/online-payments' });
    }
    for (const rc of openReturns.slice(0, 2)) {
      attention.push({ kind: 'REFUND_DECISION', title: 'Customer return waiting for your decision', reference: returnRef(rc.number), party: personName(rc.order.user) ?? rc.order.shipName, expected: money(rc.order.total), recorded: null, difference: null, priority: 'MEDIUM', href: `/accountant/refunds?case=${rc.id}` });
    }
    if (pendingAdj) attention.push({ kind: 'ADJUSTMENT_APPROVAL', title: `${pendingAdj} adjustment(s) waiting for approval`, reference: 'Approvals', party: null, expected: null, recorded: null, difference: null, priority: 'MEDIUM', href: '/accountant/approvals' });

    const activity = (await this.transactionRows(r.from, r.to)).slice(0, 8);
    const handoversWaiting = await this.prisma.codCollection.groupBy({ by: ['collectedById'], where: { handoverLine: null } });

    return {
      range: { from: r.from.toISOString(), to: r.to.toISOString(), days: r.days },
      kpis: {
        revenue: money(revenue),
        revenueOrders: placed.length,
        confirmed: money(confirmed),
        pending: money(pending),
        pendingOrders: pendingList.length,
        expenses: money(expenseTotal),
        refunds: money(refundTotal),
        cogs: money(cogs),
        profit: money(revenue - refundTotal - cogs - expenseTotal),
        uncostedLines: uncosted,
        unresolvedDifferences: exceptions.length,
        criticalDifferences: exceptions.filter((e) => e.severity === 'CRITICAL' || e.severity === 'HIGH').length,
      },
      cod: {
        expected: money(codExpected),
        collected: money(codPaidOnPlaced),
        awaitingCollection: money(Math.max(0, codExpected - codPaidOnPlaced)),
        awaitingHandover: money(heldCash._sum.amount),
        handedOver: money(handovers._sum.countedAmount),
        activeOrders: activeCod,
        collectionRecords: codRows.length,
      },
      online: {
        verified: money(online.verified),
        verifiedCount: online.verifiedCount,
        pending: money(online.pending),
        pendingCount: online.pendingCount,
        failed: money(online.failed),
        failedCount: online.failedCount,
        review: money(online.review),
        reviewCount: online.reviewCount,
      },
      trend: [...trendMap.entries()].map(([date, v]) => ({ date, sales: cents(v.sales), received: cents(v.received) })),
      attention: attention.slice(0, 8),
      activity,
      topProducts: [...bySku.values()]
        .sort((a, b) => b.value - a.value)
        .slice(0, 5)
        .map((p) => ({ name: p.name, sku: p.sku, units: p.units, packs: p.per ? Math.round((p.units / p.per) * 10) / 10 : null, value: money(p.value) })),
      counts: { approvals: pendingAdj + openReturns.length, refundsWaiting: openReturns.length, handoversWaiting: handoversWaiting.length },
    };
  }

  /* ---------------- Orders ---------------- */

  private orderWhere(q: AccListQuery, r: { from: Date; to: Date }): Prisma.OrderWhereInput {
    const and: Prisma.OrderWhereInput[] = [{ placedAt: { gte: r.from, lt: r.to } }];
    const s = orderSearch(q.q);
    if (s) and.push(s);
    if (q.method) and.push({ paymentMethod: q.method });
    if (q.orderStatus) and.push({ status: q.orderStatus as Prisma.EnumOrderStatusFilter['equals'] });
    return { AND: and };
  }

  private filterState(rows: AccOrderRowDto[], status?: string) {
    if (!status || status === 'ALL') return rows;
    if (status === 'NEEDS_REVIEW') return rows.filter((r) => r.needsReview);
    return rows.filter((r) => r.settlement === status);
  }

  async orders(q: AccListQuery): Promise<AccOrderListDto> {
    const r = this.range(q);
    const all = (await this.moneyOrders(this.orderWhere(q, r))).map(orderRow);
    const live = all.filter((x) => x.settlement !== 'CANCELLED');
    const settled = live.filter((x) => x.settlement === 'PAID');
    const floating = live.filter((x) => Number(x.outstanding) > 0);
    const sum = (rows: AccOrderRowDto[], k: 'due' | 'outstanding') => money(rows.reduce((s, x) => s + Number(x[k]), 0));
    return {
      ...pageOf(this.filterState(all, q.status), q.page ?? 1, q.pageSize ?? 20),
      summary: {
        volume: sum(live, 'due'),
        orders: live.length,
        settled: sum(settled, 'due'),
        settledOrders: settled.length,
        floating: sum(floating, 'outstanding'),
        floatingOrders: floating.length,
        floatingCod: floating.filter((x) => x.paymentMethod === 'CASH_ON_DELIVERY').length,
        floatingOnline: floating.filter((x) => x.paymentMethod === 'ONLINE_CARD').length,
        review: live.filter((x) => x.needsReview).length,
      },
    };
  }

  async order(id: string): Promise<AccOrderDetailDto> {
    const o = await this.prisma.order.findUnique({
      where: { id },
      select: {
        ...ORDER_MONEY_SELECT,
        discountLabel: true,
        shipPhone: true,
        shipLine1: true,
        shipLine2: true,
        shipDistrict: true,
        shipProvince: true,
        shipPostal: true,
        user: { select: { fullName: true, email: true, phone: true } },
        items: { orderBy: { productName: 'asc' } },
        codCollections: { orderBy: { createdAt: 'asc' }, include: { collectedBy: person, handoverLine: { select: { handover: { select: { number: true } } } } } },
        creditNotes: { orderBy: { issuedAt: 'asc' } },
        events: { orderBy: { createdAt: 'asc' }, include: { actor: person } },
        exceptions: { where: { area: 'FINANCE' }, orderBy: { detectedAt: 'desc' }, select: { id: true, number: true, title: true, status: true, severity: true, detectedAt: true } },
      },
    });
    if (!o) throw new NotFoundException('Order not found');
    const base = orderRow({ ...o, exceptions: o.exceptions.filter((e) => e.status !== 'RESOLVED') });
    const [adjustments, refunds] = await Promise.all([this.adjustments.forOrder(id), this.adjustments.refundsForOrder(id)]);
    return {
      ...base,
      customerEmail: o.user.email,
      customerPhone: o.user.phone ?? o.shipPhone,
      address: joinAddress(o.shipLine1, o.shipLine2, o.shipCity, o.shipDistrict, o.shipProvince, o.shipPostal),
      subtotal: money(o.subtotal),
      deliveryFee: money(o.deliveryFee),
      discountLabel: o.discountLabel,
      paidAt: o.paidAt?.toISOString() ?? null,
      deliveredAt: o.deliveredAt?.toISOString() ?? null,
      items: o.items.map((i) => ({
        id: i.id,
        sku: i.sku,
        name: i.productName,
        brand: i.brandName,
        variant: i.variantName,
        packLabel: i.packLabel,
        unitsPerPack: i.unitsPerPack,
        moq: i.moq,
        orderIncrement: i.orderIncrement,
        quantity: i.quantity,
        unitPrice: money(i.unitPrice),
        lineTotal: money(i.lineTotal),
      })),
      codCollections: o.codCollections.map((c) => ({ id: c.id, amount: money(c.amount), by: personName(c.collectedBy), at: c.createdAt.toISOString(), note: c.note, handover: c.handoverLine ? handoverRef(c.handoverLine.handover.number) : null })),
      creditNotes: o.creditNotes.map((c) => ({ id: c.id, number: creditNoteNumber(c.number, c.issuedAt), amount: money(c.amount), reason: c.reason, at: c.issuedAt.toISOString() })),
      adjustments,
      refunds,
      exceptions: o.exceptions.map((e) => ({ id: e.id, reference: exceptionRef(e.number), title: e.title, status: e.status, severity: e.severity, at: e.detectedAt.toISOString() })),
      timeline: o.events.map((e) => ({ status: e.status, note: e.note, by: personName(e.actor), at: e.createdAt.toISOString() })),
    };
  }

  /* ---------------- Outstanding balances ---------------- */

  async outstanding(q: AccListQuery): Promise<AccOutstandingListDto> {
    const r = this.range(q, 'LAST_90');
    const rows = (await this.moneyOrders({ AND: [this.orderWhere(q, r), { status: { not: 'CANCELLED' } }] })).map(orderRow).filter((x) => Number(x.outstanding) > 0);
    const sum = (list: AccOrderRowDto[]) => money(list.reduce((s, x) => s + Number(x.outstanding), 0));
    const online = rows.filter((x) => x.paymentMethod === 'ONLINE_CARD');
    const cod = rows.filter((x) => x.paymentMethod === 'CASH_ON_DELIVERY' && x.settlement !== 'PARTIAL');
    const partial = rows.filter((x) => x.settlement === 'PARTIAL');
    return {
      ...pageOf(this.filterState(rows, q.status), q.page ?? 1, q.pageSize ?? 20),
      summary: { total: sum(rows), orders: rows.length, online: sum(online), onlineCount: online.length, cod: sum(cod), codCount: cod.length, partial: sum(partial), partialCount: partial.length },
    };
  }

  /* ---------------- Online payments ---------------- */

  async onlinePayments(q: AccListQuery): Promise<AccOnlinePaymentListDto> {
    const r = this.range(q, 'LAST_7');
    const orders = await this.moneyOrders({ AND: [this.orderWhere({ ...q, method: 'ONLINE_CARD' }, r)] });
    const rows: AccOnlinePaymentRowDto[] = orders.map((o) => {
      const state: OnlinePaymentState = o.exceptions.length ? 'NEEDS_REVIEW' : o.paymentStatus === 'PAID' ? 'VERIFIED' : o.paymentStatus === 'FAILED' ? 'FAILED' : o.paymentStatus === 'REFUNDED' ? 'REFUNDED' : 'PENDING';
      const row = orderRow(o);
      return { orderId: o.id, orderNumber: row.orderNumber, customerId: o.userId, customer: row.customer, branch: row.branch, transactionRef: o.paymentRef, amount: money(o.total), placedAt: o.placedAt.toISOString(), paidAt: o.paidAt?.toISOString() ?? null, state, paymentStatus: o.paymentStatus };
    });
    const live = rows.filter((x) => !(x.state === 'PENDING' && orders.find((o) => o.id === x.orderId)?.status === 'CANCELLED'));
    const tally = (s: OnlinePaymentState) => {
      const l = live.filter((x) => x.state === s);
      return [money(l.reduce((a, x) => a + Number(x.amount), 0)), l.length] as const;
    };
    const [verified, verifiedCount] = tally('VERIFIED');
    const [pending, pendingCount] = tally('PENDING');
    const [failed, failedCount] = tally('FAILED');
    const [review, reviewCount] = tally('NEEDS_REVIEW');
    const filtered = q.status && q.status !== 'ALL' ? rows.filter((x) => x.state === q.status) : rows;
    return { ...pageOf(filtered, q.page ?? 1, q.pageSize ?? 20), summary: { verified, verifiedCount, pending, pendingCount, failed, failedCount, review, reviewCount } };
  }

  /* ---------------- Customers ---------------- */

  private async customerRows(where: Prisma.UserWhereInput): Promise<AccCustomerRowDto[]> {
    const users = await this.prisma.user.findMany({
      where: { userType: 'CUSTOMER', deletedAt: null, ...where },
      select: { id: true, fullName: true, email: true, phone: true, salons: { where: { archivedAt: null }, select: { tradeName: true, branchTag: true }, orderBy: { createdAt: 'asc' } } },
      orderBy: { createdAt: 'desc' },
      take: 2000,
    });
    if (users.length === 0) return [];
    const ids = users.map((u) => u.id);
    const [orders, refunds] = await Promise.all([
      this.moneyOrders({ userId: { in: ids }, status: { not: 'CANCELLED' } }),
      this.prisma.refundPayment.groupBy({ by: ['customerId'], where: { customerId: { in: ids } }, _sum: { amount: true } }),
    ]);
    const refundBy = new Map(refunds.map((r) => [r.customerId, Number(r._sum.amount ?? 0)]));
    const byUser = new Map<string, MoneyOrder[]>();
    for (const o of orders) byUser.set(o.userId, [...(byUser.get(o.userId) ?? []), o]);
    return users.map((u) => {
      const list = byUser.get(u.id) ?? [];
      let confirmed = 0;
      let cod = 0;
      let onl = 0;
      let review = false;
      for (const o of list) {
        const s = settle(o);
        confirmed += s.paid;
        if (o.paymentMethod === 'CASH_ON_DELIVERY') cod += s.outstanding;
        else onl += s.outstanding;
        if (o.exceptions.length) review = true;
      }
      const state: CustomerFinanceState = review ? 'NEEDS_REVIEW' : cod + onl > 0 ? 'PAYMENT_AWAITING' : 'UP_TO_DATE';
      const first = u.salons[0];
      return {
        id: u.id,
        code: customerCode(u.id),
        name: personName(u) ?? 'Customer',
        email: u.email,
        phone: u.phone,
        primarySalon: first ? [first.tradeName, first.branchTag].filter(Boolean).join(' · ') : null,
        salons: u.salons.length,
        orders: list.length,
        confirmed: money(confirmed),
        awaitingCod: money(cod),
        awaitingOnline: money(onl),
        refunds: money(refundBy.get(u.id) ?? 0),
        state,
      };
    });
  }

  async customers(q: AccListQuery): Promise<AccCustomerListDto> {
    const term = q.q?.trim();
    const where: Prisma.UserWhereInput = term
      ? {
          OR: [
            { fullName: { contains: term, mode: 'insensitive' } },
            { email: { contains: term, mode: 'insensitive' } },
            { phone: { contains: term } },
            { salons: { some: { tradeName: { contains: term, mode: 'insensitive' } } } },
          ],
        }
      : {};
    let rows = await this.customerRows(where);
    if (term && /^CUST-/i.test(term)) rows = (await this.customerRows({})).filter((r) => r.code.toLowerCase().startsWith(term.toLowerCase()));
    const filtered = q.status && q.status !== 'ALL' ? rows.filter((r) => r.state === q.status) : rows;
    const sum = (k: 'confirmed' | 'awaitingCod' | 'awaitingOnline') => money(rows.reduce((s, r) => s + Number(r[k]), 0));
    return {
      ...pageOf(filtered, q.page ?? 1, q.pageSize ?? 20),
      summary: { customers: rows.length, confirmed: sum('confirmed'), awaitingCod: sum('awaitingCod'), awaitingOnline: sum('awaitingOnline'), issues: rows.filter((r) => r.state === 'NEEDS_REVIEW').length },
    };
  }

  async customer(id: string): Promise<AccCustomerDetailDto> {
    const [row] = await this.customerRows({ id });
    if (!row) throw new NotFoundException('Customer not found');
    const [orders, salons, credits, issues] = await Promise.all([
      this.moneyOrders({ userId: id }),
      this.prisma.salon.findMany({ where: { ownerId: id, archivedAt: null }, select: { tradeName: true, branchTag: true, city: true } }),
      this.prisma.creditNote.aggregate({ where: { customerId: id }, _sum: { amount: true } }),
      this.prisma.businessException.findMany({ where: { area: 'FINANCE', status: { not: 'RESOLVED' }, order: { userId: id } }, select: { number: true, title: true, order: { select: { number: true, placedAt: true } } } }),
    ]);
    const branchOrders = new Map<string, number>();
    for (const o of orders) branchOrders.set(o.shipLabel, (branchOrders.get(o.shipLabel) ?? 0) + 1);
    return {
      ...row,
      branches: salons.map((s) => {
        const name = [s.tradeName, s.branchTag].filter(Boolean).join(' · ');
        return { name, city: s.city, orders: branchOrders.get(s.tradeName) ?? branchOrders.get(name) ?? 0 };
      }),
      creditNotes: money(credits._sum.amount),
      issues: issues.map((e) => ({ reference: exceptionRef(e.number), title: e.title, orderNumber: e.order ? orderNumber(e.order.number, e.order.placedAt) : null })),
      recentOrders: orders.slice(0, 10).map(orderRow),
    };
  }

  /* ---------------- Documents ---------------- */

  async documents(q: AccListQuery): Promise<AccDocumentListDto> {
    const r = this.range(q);
    const inRange = { gte: r.from, lt: r.to };
    const search = orderSearch(q.q);
    const [invoices, receipts, credits] = await Promise.all([
      this.prisma.order.findMany({ where: { AND: [{ placedAt: inRange, status: { not: 'CANCELLED' } }, ...(search ? [search] : [])] }, select: { id: true, number: true, placedAt: true, total: true, paymentMethod: true, paymentStatus: true, shipLabel: true, shipCity: true, shipName: true, user: person }, take: SCAN_LIMIT }),
      this.prisma.order.findMany({ where: { AND: [{ paidAt: inRange, paymentStatus: { in: ['PAID', 'REFUNDED'] } }, ...(search ? [search] : [])] }, select: { id: true, number: true, paidAt: true, placedAt: true, total: true, shipLabel: true, shipCity: true, shipName: true, user: person }, take: SCAN_LIMIT }),
      this.prisma.creditNote.findMany({ where: { issuedAt: inRange, ...(search ? { order: search } : {}) }, include: { order: { select: { id: true, number: true, placedAt: true, shipLabel: true, shipCity: true, shipName: true, user: person } } }, take: SCAN_LIMIT }),
    ]);
    const branch = (o: { shipLabel: string; shipCity: string }) => [o.shipLabel, o.shipCity].filter(Boolean).join(' · ');
    const rows: AccDocumentRowDto[] = [
      ...invoices.map((o) => ({ key: `INV-${o.id}`, type: 'INVOICE' as const, number: invoiceNumber(o.number, o.placedAt), orderId: o.id, orderNumber: orderNumber(o.number, o.placedAt), creditNoteId: null, customer: customerName(o), branch: branch(o), amount: money(o.total), status: o.paymentStatus === 'PAID' ? 'PAID' : o.paymentStatus === 'REFUNDED' ? 'REFUNDED' : o.paymentMethod === 'CASH_ON_DELIVERY' ? 'COD_DUE' : 'AWAITING_PAYMENT', issuedAt: o.placedAt.toISOString() })),
      ...receipts.map((o) => ({ key: `REC-${o.id}`, type: 'RECEIPT' as const, number: receiptNumber(o.number, o.paidAt!), orderId: o.id, orderNumber: orderNumber(o.number, o.placedAt), creditNoteId: null, customer: customerName(o), branch: branch(o), amount: money(o.total), status: 'SETTLED', issuedAt: o.paidAt!.toISOString() })),
      ...credits.map((c) => ({ key: `CN-${c.id}`, type: 'CREDIT_NOTE' as const, number: creditNoteNumber(c.number, c.issuedAt), orderId: c.order.id, orderNumber: orderNumber(c.order.number, c.order.placedAt), creditNoteId: c.id, customer: customerName(c.order), branch: branch(c.order), amount: money(-Number(c.amount)), status: 'ADJUSTED', issuedAt: c.issuedAt.toISOString() })),
    ].sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));
    const filtered = q.type ? rows.filter((x) => x.type === q.type) : rows;
    return { ...pageOf(filtered, q.page ?? 1, q.pageSize ?? 20), summary: { total: rows.length, invoices: invoices.length, receipts: receipts.length, creditNotes: credits.length } };
  }

  /* ---------------- Transactions ---------------- */

  /** Every money movement in a window, newest first. */
  async transactionRows(from: Date, to: Date): Promise<AccActivityDto[]> {
    const inRange = { gte: from, lt: to };
    const day = (d: Date) => new Date(colomboDay(d) + 'T00:00:00Z');
    const orderSel = { id: true, number: true, placedAt: true, shipName: true, user: person } as const;
    const [online, cod, legacyCod, handovers, refunds, credits, adjustments, expenses] = await Promise.all([
      this.prisma.order.findMany({ where: { paymentMethod: 'ONLINE_CARD', paymentStatus: { in: ['PAID', 'REFUNDED'] }, paidAt: inRange }, select: { ...orderSel, total: true, paidAt: true, paymentRef: true }, take: 1000 }),
      this.prisma.codCollection.findMany({ where: { createdAt: inRange }, include: { collectedBy: person, order: { select: orderSel } }, take: 1000 }),
      // COD orders marked paid before collection records existed.
      this.prisma.order.findMany({ where: { paymentMethod: 'CASH_ON_DELIVERY', codCollected: { gt: 0 }, codCollections: { none: {} }, paidAt: inRange }, select: { ...orderSel, codCollected: true, paidAt: true }, take: 1000 }),
      this.prisma.cashHandover.findMany({ where: { handedOverAt: inRange }, include: { deliverer: person, receivedBy: person }, take: 1000 }),
      this.prisma.refundPayment.findMany({ where: { paidAt: inRange }, include: { paidBy: person, order: { select: orderSel } }, take: 1000 }),
      this.prisma.creditNote.findMany({ where: { issuedAt: inRange }, include: { issuedBy: person, order: { select: orderSel } }, take: 1000 }),
      this.prisma.financialAdjustment.findMany({ where: { status: 'APPROVED', decidedAt: inRange }, include: { decidedBy: person, order: { select: orderSel } }, take: 1000 }),
      this.prisma.expense.findMany({ where: { status: 'PAID', expenseDate: { gte: day(from), lt: day(to) } }, include: { createdBy: person }, take: 1000 }),
    ]);
    const on = (o: { number: number; placedAt: Date }) => orderNumber(o.number, o.placedAt);
    const rows: AccActivityDto[] = [
      ...online.map((o) => ({ id: `op-${o.id}`, kind: 'ONLINE_PAYMENT' as const, title: 'Online payment confirmed', reference: o.paymentRef ? `${on(o)} · ${o.paymentRef}` : on(o), amount: money(o.total), direction: 1 as const, party: customerName(o), by: 'Payment provider', at: o.paidAt!.toISOString() })),
      ...cod.map((c) => ({ id: `cod-${c.id}`, kind: 'COD_COLLECTION' as const, title: 'COD cash collected', reference: on(c.order), amount: money(c.amount), direction: 1 as const, party: customerName(c.order), by: personName(c.collectedBy), at: c.createdAt.toISOString() })),
      ...legacyCod.map((o) => ({ id: `codl-${o.id}`, kind: 'COD_COLLECTION' as const, title: 'COD cash collected (recorded on the order)', reference: on(o), amount: money(o.codCollected), direction: 1 as const, party: customerName(o), by: null, at: o.paidAt!.toISOString() })),
      ...handovers.map((h) => ({ id: `hnd-${h.id}`, kind: 'CASH_HANDOVER' as const, title: Number(h.difference) === 0 ? 'Cash handed over' : 'Cash handed over with a difference', reference: handoverRef(h.number), amount: money(h.countedAmount), direction: 0 as const, party: personName(h.deliverer), by: personName(h.receivedBy), at: h.handedOverAt.toISOString() })),
      ...refunds.map((f) => ({ id: `rf-${f.id}`, kind: 'REFUND' as const, title: 'Refund paid', reference: `${refundRef(f.number)} · ${on(f.order)}`, amount: money(f.amount), direction: -1 as const, party: customerName(f.order), by: personName(f.paidBy), at: f.paidAt.toISOString() })),
      ...credits.map((c) => ({ id: `cn-${c.id}`, kind: 'CREDIT_NOTE' as const, title: 'Credit note issued', reference: `${creditNoteNumber(c.number, c.issuedAt)} · ${on(c.order)}`, amount: money(c.amount), direction: 0 as const, party: customerName(c.order), by: personName(c.issuedBy), at: c.issuedAt.toISOString() })),
      ...adjustments.map((a) => ({ id: `adj-${a.id}`, kind: 'ADJUSTMENT' as const, title: 'Financial adjustment approved', reference: `${adjustmentRef(a.number)} · ${on(a.order)}`, amount: money(a.difference), direction: 0 as const, party: customerName(a.order), by: personName(a.decidedBy), at: a.decidedAt!.toISOString() })),
      ...expenses.map((e) => ({ id: `exp-${e.id}`, kind: 'EXPENSE' as const, title: e.description, reference: expenseRef(e.number, e.expenseDate), amount: money(e.amount), direction: -1 as const, party: e.payee, by: personName(e.createdBy), at: (e.paidAt ?? e.expenseDate).toISOString() })),
    ];
    return rows.sort((a, b) => b.at.localeCompare(a.at));
  }
}
