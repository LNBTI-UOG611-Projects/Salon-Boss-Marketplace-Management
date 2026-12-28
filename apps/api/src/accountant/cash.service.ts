import { Injectable } from '@nestjs/common';
import { orderNumber, type AccCodListDto, type AccCodRowDto, type AccDelivererCashDto, type AccPendingCollectionDto, type HandoverState } from '@bossone/shared';
import { personName } from '../common/actor';
import { orderPeople } from '../insights/common';
import { periodRange } from '../insights/range';
import { PrismaService } from '../prisma/prisma.service';
import type { AccListQuery } from './dto';
import { cents, customerName, money, ORDER_MONEY_SELECT, orderSearch, pageOf, settle } from './ledger';

const person = { select: { fullName: true, email: true, employeeCode: true } } as const;

/**
 * COD cash custody. A deliverer's recorded collection is what pays the customer's order (set by the
 * orders module); handing that cash to the Accountant is an internal transfer that is tracked here,
 * so the business always knows how much cash each deliverer still holds.
 */
@Injectable()
export class CashService {
  constructor(
    private readonly prisma: PrismaService,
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
}
