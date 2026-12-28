import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  handoverRef,
  orderNumber,
  refundRef,
  type AccClosingDayDto,
  type AccCodListDto,
  type AccCodRowDto,
  type AccDelivererCashDto,
  type AccHandoverDto,
  type AccPendingCollectionDto,
  type HandoverState,
  type PagedDto,
} from '@bossone/shared';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../auth/auth-user';
import { AuditService } from '../audit/audit.service';
import { actorOf, clean, colomboDayStart, colomboToday, DAY, personName } from '../common/actor';
import { ExceptionsService } from '../exceptions/exceptions.service';
import { orderPeople } from '../insights/common';
import { periodRange } from '../insights/range';
import { PrismaService } from '../prisma/prisma.service';
import type { AccListQuery, RecordHandoverDto } from './dto';
import {
  cents,
  customerName,
  exceptionRef,
  expenseRef,
  money,
  ORDER_MONEY_SELECT,
  orderSearch,
  pageOf,
  settle,
} from './ledger';

const person = { select: { fullName: true, email: true, employeeCode: true } } as const;
const handoverInclude = {
  deliverer: person,
  receivedBy: person,
  lines: { include: { codCollection: { include: { order: { select: { id: true, number: true, placedAt: true, shipName: true, user: { select: { fullName: true, email: true } } } } } } } },
} satisfies Prisma.CashHandoverInclude;
type HandoverRecord = Prisma.CashHandoverGetPayload<{ include: typeof handoverInclude }>;

/**
 * COD cash custody. A deliverer's recorded collection is what pays the customer's order (set by the
 * orders module); handing that cash to the Accountant is an internal transfer that is tracked here,
 * so the business always knows how much cash each deliverer still holds.
 */
@Injectable()
export class CashService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly exceptions: ExceptionsService,
  ) {}

  /* ---------------- COD board ---------------- */

  async cod(q: AccListQuery): Promise<AccCodListDto> {
    const r = periodRange(q.period ?? 'LAST_7', q.from, q.to);
    const from = new Date(r.from);
    const to = new Date(r.to);
    const search = orderSearch(q.q);
    const orders = await this.prisma.order.findMany({
      where: { AND: [{ paymentMethod: 'CASH_ON_DELIVERY', status: { not: 'CANCELLED' }, placedAt: { gte: from, lt: to } }, ...(search ? [search] : [])] },
      select: {
        ...ORDER_MONEY_SELECT,
        codCollections: { select: { id: true, amount: true, collectedById: true, collectedBy: person, handoverLine: { select: { handover: { select: { difference: true } } } } } },
      },
      orderBy: { placedAt: 'desc' },
      take: 5000,
    });
    const people = await orderPeople(this.prisma, orders.map((o) => o.id));
    const rows: AccCodRowDto[] = orders.map((o) => {
      const s = settle(o);
      const collected = cents(o.codCollections.reduce((a, c) => a + Number(c.amount), 0));
      const handed = cents(o.codCollections.filter((c) => c.handoverLine).reduce((a, c) => a + Number(c.amount), 0));
      const handoverDiff = o.codCollections.some((c) => c.handoverLine && Number(c.handoverLine.handover.difference) !== 0);
      const shortfall = o.status === 'DELIVERED' ? cents(Math.max(0, s.due - collected)) : 0;
      let state: HandoverState;
      if (handoverDiff || shortfall > 0) state = 'DIFFERENCE';
      else if (collected === 0) state = 'NOT_COLLECTED';
      else if (handed === 0) state = 'NOT_HANDED_OVER';
      else if (handed < collected) state = 'PARTIALLY_HANDED_OVER';
      else state = 'HANDED_OVER';
      const collector = o.codCollections[0];
      const p = people.get(o.id);
      return {
        orderId: o.id,
        orderNumber: orderNumber(o.number, o.placedAt),
        customerId: o.userId,
        customer: customerName(o),
        branch: [o.shipLabel, o.shipCity].filter(Boolean).join(' · '),
        delivererId: collector?.collectedById ?? p?.delivererId ?? null,
        deliverer: collector ? personName(collector.collectedBy) : (p?.deliverer ?? null),
        status: o.status,
        expected: money(s.due),
        collected: money(collected),
        handedOver: money(handed),
        heldByDeliverer: money(collected - handed),
        shortfall: money(shortfall),
        state,
        deliveredAt: o.deliveredAt?.toISOString() ?? null,
      };
    });
    const [deliverers, handovers] = await Promise.all([this.delivererCash(from, to), this.prisma.cashHandover.findMany({ where: { handedOverAt: { gte: from, lt: to } }, select: { countedAmount: true, difference: true } })]);
    const filtered = q.status && q.status !== 'ALL' ? rows.filter((x) => x.state === q.status) : rows;
    const diffs = handovers.filter((h) => Number(h.difference) !== 0);
    return {
      ...pageOf(filtered, q.page ?? 1, q.pageSize ?? 20),
      summary: {
        expected: money(rows.reduce((a, x) => a + Number(x.expected), 0)),
        expectedOrders: rows.length,
        collected: money(rows.reduce((a, x) => a + Number(x.collected), 0)),
        riders: deliverers.length,
        received: money(handovers.reduce((a, h) => a + Number(h.countedAmount), 0)),
        handovers: handovers.length,
        differences: money(diffs.reduce((a, h) => a + Number(h.difference), 0) - rows.reduce((a, x) => a + Number(x.shortfall), 0)),
        differenceCount: diffs.length + rows.filter((x) => Number(x.shortfall) > 0).length,
      },
      deliverers,
    };
  }

  /** Per deliverer: cash collected in the window, what was handed over, and what is still held. */
  async delivererCash(from: Date, to: Date): Promise<AccDelivererCashDto[]> {
    const [collections, held, handovers] = await Promise.all([
      this.prisma.codCollection.findMany({ where: { createdAt: { gte: from, lt: to } }, select: { amount: true, collectedById: true, collectedBy: person, handoverLine: { select: { id: true } } } }),
      this.prisma.codCollection.groupBy({ by: ['collectedById'], where: { handoverLine: null }, _sum: { amount: true }, _count: true }),
      this.prisma.cashHandover.groupBy({ by: ['delivererId'], where: { handedOverAt: { gte: from, lt: to } }, _sum: { difference: true } }),
    ]);
    const out = new Map<string, AccDelivererCashDto>();
    const names = new Map<string, { name: string; code: string | null }>();
    for (const c of collections) names.set(c.collectedById, { name: personName(c.collectedBy) ?? 'Deliverer', code: c.collectedBy.employeeCode });
    const missing = held.map((h) => h.collectedById).filter((id) => !names.has(id));
    if (missing.length) {
      for (const u of await this.prisma.user.findMany({ where: { id: { in: missing } }, select: { id: true, fullName: true, email: true, employeeCode: true } })) names.set(u.id, { name: personName(u) ?? 'Deliverer', code: u.employeeCode });
    }
    const row = (id: string) => {
      let r = out.get(id);
      if (!r) {
        const n = names.get(id);
        r = { delivererId: id, deliverer: n?.name ?? 'Deliverer', code: n?.code ?? null, collected: '0.00', handedOver: '0.00', held: '0.00', difference: '0.00', pendingCollections: 0 };
        out.set(id, r);
      }
      return r;
    };
    for (const c of collections) {
      const r = row(c.collectedById);
      r.collected = money(Number(r.collected) + Number(c.amount));
      if (c.handoverLine) r.handedOver = money(Number(r.handedOver) + Number(c.amount));
    }
    for (const h of held) {
      const r = row(h.collectedById);
      r.held = money(h._sum.amount);
      r.pendingCollections = h._count;
    }
    for (const h of handovers) row(h.delivererId).difference = money(h._sum.difference);
    return [...out.values()].sort((a, b) => Number(b.held) - Number(a.held));
  }

  async pendingCollections(delivererId: string): Promise<AccPendingCollectionDto[]> {
    const rows = await this.prisma.codCollection.findMany({
      where: { collectedById: delivererId, handoverLine: null },
      orderBy: { createdAt: 'asc' },
      include: { order: { select: { id: true, number: true, placedAt: true, shipName: true, user: { select: { fullName: true, email: true } } } } },
    });
    return rows.map((c) => ({ id: c.id, orderId: c.orderId, orderNumber: orderNumber(c.order.number, c.order.placedAt), customer: customerName(c.order), amount: money(c.amount), at: c.createdAt.toISOString() }));
  }

  /* ---------------- Handovers ---------------- */

  private handoverDto(h: HandoverRecord, exRef: string | null): AccHandoverDto {
    return {
      id: h.id,
      reference: handoverRef(h.number),
      delivererId: h.delivererId,
      deliverer: personName(h.deliverer) ?? 'Deliverer',
      receivedBy: personName(h.receivedBy) ?? 'Accountant',
      expected: money(h.expectedAmount),
      counted: money(h.countedAmount),
      difference: money(h.difference),
      note: h.note,
      exceptionRef: exRef,
      at: h.handedOverAt.toISOString(),
      collections: h.lines.map((l) => ({ id: l.codCollectionId, orderId: l.codCollection.orderId, orderNumber: orderNumber(l.codCollection.order.number, l.codCollection.order.placedAt), customer: customerName(l.codCollection.order), amount: money(l.amount), at: l.codCollection.createdAt.toISOString() })),
    };
  }

  async handovers(q: AccListQuery): Promise<PagedDto<AccHandoverDto>> {
    const r = periodRange(q.period ?? 'LAST_30', q.from, q.to);
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 20;
    const where: Prisma.CashHandoverWhereInput = { handedOverAt: { gte: new Date(r.from), lt: new Date(r.to) } };
    const [total, rows] = await Promise.all([
      this.prisma.cashHandover.count({ where }),
      this.prisma.cashHandover.findMany({ where, include: handoverInclude, orderBy: { handedOverAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
    ]);
    const exIds = rows.map((h) => h.exceptionId).filter((x): x is string => !!x);
    const exs = exIds.length ? await this.prisma.businessException.findMany({ where: { id: { in: exIds } }, select: { id: true, number: true } }) : [];
    const ref = new Map(exs.map((e) => [e.id, exceptionRef(e.number)]));
    return { items: rows.map((h) => this.handoverDto(h, h.exceptionId ? (ref.get(h.exceptionId) ?? null) : null)), total, page, pageSize };
  }

  /**
   * Records cash a deliverer hands over. The expected amount is the sum of the chosen collections
   * (never typed in). A difference is kept on the handover and raised as a finance exception.
   */
  async recordHandover(user: AuthUser, body: RecordHandoverDto): Promise<AccHandoverDto> {
    const ids = [...new Set(body.collectionIds)];
    const deliverer = await this.prisma.user.findUnique({ where: { id: body.delivererId }, select: { id: true, fullName: true, email: true } });
    if (!deliverer) throw new NotFoundException('Deliverer not found');
    const counted = cents(body.countedAmount);
    const created = await this.prisma.$transaction(
      async (tx) => {
        const cols = await tx.codCollection.findMany({ where: { id: { in: ids } }, select: { id: true, amount: true, collectedById: true, handoverLine: { select: { id: true } } } });
        if (cols.length !== ids.length) throw new BadRequestException('Some of the chosen collections no longer exist. Refresh and try again.');
        if (cols.some((c) => c.collectedById !== deliverer.id)) throw new BadRequestException('Choose only collections recorded by this deliverer');
        if (cols.some((c) => c.handoverLine)) throw new ConflictException('Some of this cash has already been handed over. Refresh and try again.');
        const expected = cents(cols.reduce((s, c) => s + Number(c.amount), 0));
        const difference = cents(counted - expected);
        const h = await tx.cashHandover.create({
          data: {
            delivererId: deliverer.id,
            receivedById: user.id,
            expectedAmount: expected.toFixed(2),
            countedAmount: counted.toFixed(2),
            difference: difference.toFixed(2),
            note: clean(body.note),
            lines: { create: cols.map((c) => ({ codCollectionId: c.id, amount: c.amount })) },
          },
        });
        await this.audit.record(
          { ...actorOf(user), action: difference === 0 ? 'handover.record' : 'handover.record_difference', entityType: 'CashHandover', entityId: h.id, newValues: { deliverer: deliverer.id, collections: ids.length, expected, counted, difference }, reason: clean(body.note) },
          tx,
        );
        return { id: h.id, number: h.number, expected, difference };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
    let exRef: string | null = null;
    if (created.difference !== 0) {
      const ex = await this.exceptions.raise(user, {
        type: 'COD_DIFFERENCE',
        severity: Math.abs(created.difference) >= 10_000 ? 'HIGH' : 'MEDIUM',
        title: `${handoverRef(created.number)}: ${personName(deliverer)} handed over LKR ${money(counted)} for LKR ${money(created.expected)} collected`,
        details: clean(body.note) ?? undefined,
        expectedAmount: created.expected,
        actualAmount: counted,
      });
      await this.prisma.cashHandover.update({ where: { id: created.id }, data: { exceptionId: ex.id } });
      exRef = ex.reference;
    }
    const h = await this.prisma.cashHandover.findUniqueOrThrow({ where: { id: created.id }, include: handoverInclude });
    return this.handoverDto(h, exRef);
  }

  /* ---------------- Daily closing breakdown ---------------- */

  async closingDay(date: string): Promise<AccClosingDayDto> {
    if (date > colomboToday()) throw new BadRequestException('Choose today or an earlier date');
    const start = colomboDayStart(date);
    const end = new Date(start.getTime() + DAY);
    const inDay = { gte: start, lt: end };
    const dayDate = new Date(`${date}T00:00:00Z`);
    const [online, cod, handovers, refunds, expenses, closing, pendingOnline, heldAll, diffs] = await Promise.all([
      this.prisma.order.aggregate({ where: { paymentMethod: 'ONLINE_CARD', paymentStatus: { in: ['PAID', 'REFUNDED'] }, paidAt: inDay }, _sum: { total: true }, _count: true }),
      this.prisma.codCollection.aggregate({ where: { createdAt: inDay }, _sum: { amount: true }, _count: true }),
      this.prisma.cashHandover.aggregate({ where: { handedOverAt: inDay }, _sum: { countedAmount: true } }),
      this.prisma.refundPayment.findMany({ where: { paidAt: inDay }, include: { order: { select: { number: true, placedAt: true } } } }),
      this.prisma.expense.findMany({ where: { status: 'PAID', expenseDate: dayDate } }),
      this.prisma.financialClosing.findUnique({ where: { businessDate: dayDate } }),
      this.prisma.order.count({ where: { paymentMethod: 'ONLINE_CARD', paymentStatus: 'PENDING', status: { not: 'CANCELLED' }, placedAt: inDay } }),
      this.prisma.codCollection.aggregate({ where: { createdAt: { lt: end }, handoverLine: null }, _sum: { amount: true }, _count: true }),
      this.prisma.businessException.count({ where: { area: 'FINANCE', status: { not: 'RESOLVED' }, detectedAt: { lt: end } } }),
    ]);
    const onlineTotal = Number(online._sum.total ?? 0);
    const codTotal = Number(cod._sum.amount ?? 0);
    const items = [
      ...refunds.map((f) => ({ kind: 'REFUND' as const, reference: refundRef(f.number), description: `Refund for ${orderNumber(f.order.number, f.order.placedAt)} (${f.method.replace('_', ' ').toLowerCase()})`, amount: money(f.amount) })),
      ...expenses.map((e) => ({ kind: 'EXPENSE' as const, reference: expenseRef(e.number, e.expenseDate), description: e.description, amount: money(e.amount) })),
    ];
    const paidOut = items.reduce((s, i) => s + Number(i.amount), 0);
    const deliverers = await this.delivererCash(start, end);
    const noReceipt = expenses.filter((e) => !e.receiptPath).length;
    return {
      date,
      received: { online: money(onlineTotal), onlineCount: online._count, cod: money(codTotal), codCount: cod._count, total: money(onlineTotal + codTotal) },
      cash: { collected: money(codTotal), handedOver: money(handovers._sum.countedAmount), awaiting: money(heldAll._sum.amount), deliverers },
      paidOut: { items, total: money(paidOut) },
      net: money(onlineTotal + codTotal - paidOut),
      checklist: [
        { key: 'ONLINE_CONFIRMED', done: pendingOnline === 0, detail: pendingOnline === 0 ? 'Every online payment of the day is confirmed or failed' : `${pendingOnline} online payment(s) still waiting for the provider` },
        { key: 'CASH_HANDED_OVER', done: heldAll._count === 0, detail: heldAll._count === 0 ? 'All COD cash is with the Accountant' : `LKR ${money(heldAll._sum.amount)} still held by deliverers (${heldAll._count} collection(s))` },
        { key: 'REFUNDS_POSTED', done: true, detail: `${refunds.length} refund payout(s) recorded` },
        { key: 'RECEIPTS_UPLOADED', done: noReceipt === 0, detail: noReceipt === 0 ? `${expenses.length} paid expense(s), all with receipts` : `${noReceipt} paid expense(s) without a receipt` },
        { key: 'DIFFERENCES_REVIEWED', done: diffs === 0, detail: diffs === 0 ? 'No open payment differences' : `${diffs} payment difference(s) still open` },
      ],
      closing: closing ? { id: closing.id, status: closing.status, notes: closing.notes, submittedAt: closing.submittedAt?.toISOString() ?? null, ownerReviewNote: closing.ownerReviewNote } : null,
    };
  }
}
