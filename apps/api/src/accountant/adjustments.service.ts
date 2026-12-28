import { Injectable, NotFoundException } from '@nestjs/common';
import { adjustmentRef, orderNumber, refundRef, type AccAdjustmentDto, type AccDifferenceDto, type AccDifferenceListDto, type AccRefundPaymentDto, type DifferenceReviewState } from '@bossone/shared';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../auth/auth-user';
import { personName } from '../common/actor';
import { ExceptionsService } from '../exceptions/exceptions.service';
import { periodRange } from '../insights/range';
import { PrismaService } from '../prisma/prisma.service';
import type { AccListQuery, DifferenceReviewDto } from './dto';
import { customerName, exceptionRef, money, ORDER_MONEY_SELECT, returnRef, settle } from './ledger';

const person = { select: { fullName: true, email: true } } as const;
const orderBrief = { select: { id: true, number: true, placedAt: true, shipName: true, shipLabel: true, shipCity: true, user: person } } as const;
const adjustmentInclude = { order: orderBrief, createdBy: person, decidedBy: person } satisfies Prisma.FinancialAdjustmentInclude;
type AdjustmentRecord = Prisma.FinancialAdjustmentGetPayload<{ include: typeof adjustmentInclude }>;
const refundInclude = { order: orderBrief, paidBy: person, returnCase: { select: { number: true } } } satisfies Prisma.RefundPaymentInclude;
type RefundRecord = Prisma.RefundPaymentGetPayload<{ include: typeof refundInclude }>;

/**
 * Corrections side of the Accountant workspace: financial adjustments and their approval,
 * refund payouts, and the review of payment differences (kept as finance exceptions, so the Owner
 * sees the same records on the risk and closing screens).
 */
@Injectable()
export class AdjustmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly exceptions: ExceptionsService,
  ) {}

  /* ---------------- Adjustments ---------------- */

  private adjustmentDto(a: AdjustmentRecord): AccAdjustmentDto {
    return {
      id: a.id,
      reference: adjustmentRef(a.number),
      orderId: a.orderId,
      orderNumber: orderNumber(a.order.number, a.order.placedAt),
      customer: customerName(a.order),
      branch: [a.order.shipLabel, a.order.shipCity].filter(Boolean).join(' · '),
      type: a.type,
      original: money(a.originalAmount),
      adjusted: money(a.adjustedAmount),
      difference: money(a.difference),
      reason: a.reason,
      evidenceRef: a.evidenceRef,
      status: a.status,
      createdBy: personName(a.createdBy),
      createdAt: a.createdAt.toISOString(),
      decidedBy: personName(a.decidedBy),
      decidedAt: a.decidedAt?.toISOString() ?? null,
      decisionNote: a.decisionNote,
      selfApproved: !!a.decidedById && a.decidedById === a.createdById,
    };
  }

  async forOrder(orderId: string): Promise<AccAdjustmentDto[]> {
    const rows = await this.prisma.financialAdjustment.findMany({ where: { orderId }, include: adjustmentInclude, orderBy: { createdAt: 'asc' } });
    return rows.map((a) => this.adjustmentDto(a));
  }

  /* ---------------- Refunds ---------------- */

  private refundDto(f: RefundRecord): AccRefundPaymentDto {
    return {
      id: f.id,
      reference: refundRef(f.number),
      orderId: f.orderId,
      orderNumber: orderNumber(f.order.number, f.order.placedAt),
      customer: customerName(f.order),
      amount: money(f.amount),
      method: f.method,
      transactionRef: f.reference,
      note: f.note,
      paidBy: personName(f.paidBy),
      at: f.paidAt.toISOString(),
      returnRef: f.returnCase ? returnRef(f.returnCase.number) : null,
    };
  }

  async refundsForOrder(orderId: string): Promise<AccRefundPaymentDto[]> {
    const rows = await this.prisma.refundPayment.findMany({ where: { orderId }, include: refundInclude, orderBy: { paidAt: 'asc' } });
    return rows.map((f) => this.refundDto(f));
  }

  /* ---------------- Payment differences ---------------- */

  private review(status: string | null, notes: number): DifferenceReviewState {
    if (!status) return 'NEEDS_REVIEW';
    if (status === 'RESOLVED') return 'RESOLVED';
    if (notes > 0 || status !== 'OPEN') return 'INVESTIGATING';
    return 'NEEDS_REVIEW';
  }

  async differences(q: AccListQuery): Promise<AccDifferenceListDto> {
    const r = periodRange(q.period ?? 'THIS_MONTH', q.from, q.to);
    const from = new Date(r.from);
    const to = new Date(r.to);
    const exInclude = { order: { select: ORDER_MONEY_SELECT }, actions: { orderBy: { createdAt: 'asc' as const }, include: { actor: person } } };
    const [exceptions, suspects] = await Promise.all([
      this.prisma.businessException.findMany({ where: { area: 'FINANCE', OR: [{ status: { not: 'RESOLVED' } }, { detectedAt: { gte: from, lt: to } }] }, include: exInclude, orderBy: { detectedAt: 'desc' }, take: 500 }),
      this.prisma.order.findMany({
        where: { status: { not: 'CANCELLED' }, placedAt: { gte: from, lt: to }, OR: [{ paymentMethod: 'CASH_ON_DELIVERY', status: 'DELIVERED', paymentStatus: { not: 'PAID' } }, { paymentMethod: 'ONLINE_CARD', paymentStatus: 'FAILED' }], exceptions: { none: { area: 'FINANCE' } } },
        select: ORDER_MONEY_SELECT,
        take: 500,
      }),
    ]);
    const items: AccDifferenceDto[] = [];
    for (const e of exceptions) {
      const o = e.order;
      const s = o ? settle(o) : null;
      const expected = e.expectedAmount !== null ? Number(e.expectedAmount) : (s?.due ?? 0);
      const confirmed = e.actualAmount !== null ? Number(e.actualAmount) : (s?.paid ?? 0);
      const notes = e.actions.filter((a) => a.action === 'NOTE');
      items.push({
        key: o?.id ?? e.id,
        orderId: o?.id ?? null,
        orderNumber: o ? orderNumber(o.number, o.placedAt) : null,
        customer: o ? customerName(o) : null,
        branch: o ? [o.shipLabel, o.shipCity].filter(Boolean).join(' · ') : null,
        source: e.type === 'COD_DIFFERENCE' ? (o ? 'COD' : 'HANDOVER') : e.type === 'PAYMENT_MISMATCH' || e.type === 'BANK_SETTLEMENT_DIFFERENCE' ? 'ONLINE' : e.type === 'CLOSING_DIFFERENCE' ? 'CLOSING' : 'OTHER',
        title: e.title,
        expected: money(expected),
        confirmed: money(confirmed),
        difference: money(confirmed - expected),
        paymentStatus: o?.paymentStatus ?? null,
        review: this.review(e.status, notes.length),
        exceptionId: e.id,
        exceptionRef: exceptionRef(e.number),
        detectedAt: e.detectedAt.toISOString(),
        notes: e.actions.map((a) => ({ text: a.note ?? '', by: personName(a.actor), at: a.createdAt.toISOString(), action: a.action })),
      });
    }
    // Keep one row per order: the newest exception wins; detected orders only where none exists.
    const seen = new Set<string>();
    const unique = items.filter((i) => (seen.has(i.key) ? false : (seen.add(i.key), true)));
    for (const o of suspects) {
      if (seen.has(o.id)) continue;
      const s = settle(o);
      if (o.paymentMethod === 'CASH_ON_DELIVERY' && s.outstanding <= 0) continue;
      unique.push({
        key: o.id,
        orderId: o.id,
        orderNumber: orderNumber(o.number, o.placedAt),
        customer: customerName(o),
        branch: [o.shipLabel, o.shipCity].filter(Boolean).join(' · '),
        source: o.paymentMethod === 'CASH_ON_DELIVERY' ? 'COD' : 'ONLINE',
        title: o.paymentMethod === 'CASH_ON_DELIVERY' ? 'Delivered, but COD cash recorded is below the amount due' : 'Online payment failed',
        expected: money(s.due),
        confirmed: money(s.paid),
        difference: money(s.paid - s.due),
        paymentStatus: o.paymentStatus,
        review: 'NEEDS_REVIEW',
        exceptionId: null,
        exceptionRef: null,
        detectedAt: (o.deliveredAt ?? o.placedAt).toISOString(),
        notes: [],
      });
    }
    const term = q.q?.trim().toLowerCase();
    const filtered = unique
      .filter((d) => !term || [d.orderNumber, d.customer, d.exceptionRef, d.title].some((v) => (v ?? '').toLowerCase().includes(term)))
      .filter((d) => !q.method || (q.method === 'CASH_ON_DELIVERY' ? d.source === 'COD' || d.source === 'HANDOVER' : d.source === 'ONLINE'))
      .filter((d) => !q.status || q.status === 'ALL' || d.review === q.status)
      .sort((a, b) => b.detectedAt.localeCompare(a.detectedAt));
    return {
      items: filtered,
      summary: {
        total: unique.length,
        cod: unique.filter((d) => d.source === 'COD' || d.source === 'HANDOVER').length,
        online: unique.filter((d) => d.source === 'ONLINE').length,
        other: unique.filter((d) => d.source === 'CLOSING' || d.source === 'OTHER').length,
        open: unique.filter((d) => d.review !== 'RESOLVED').length,
      },
    };
  }

  /**
   * Adds a review note, marks a difference as being investigated, or resolves it. A detected
   * difference with no record yet is recorded as a finance exception first, so the Owner sees it.
   */
  async reviewDifference(user: AuthUser, key: string, body: DifferenceReviewDto): Promise<AccDifferenceDto | null> {
    let exceptionId: string | null = null;
    const ex = await this.prisma.businessException.findFirst({ where: { area: 'FINANCE', OR: [{ id: key }, { orderId: key }] }, orderBy: { detectedAt: 'desc' } });
    if (ex && ex.status !== 'RESOLVED') exceptionId = ex.id;
    if (!exceptionId) {
      const order = await this.prisma.order.findUnique({ where: { id: key }, select: ORDER_MONEY_SELECT });
      if (!order) throw new NotFoundException('Nothing to review was found for this reference');
      const s = settle(order);
      const cod = order.paymentMethod === 'CASH_ON_DELIVERY';
      const raised = await this.exceptions.raise(user, {
        type: cod ? 'COD_DIFFERENCE' : 'PAYMENT_MISMATCH',
        severity: Math.abs(s.due - s.paid) >= 50_000 ? 'HIGH' : 'MEDIUM',
        title: `${orderNumber(order.number, order.placedAt)}: ${cod ? 'COD cash below the amount due' : 'online payment not confirmed'}`,
        details: body.note,
        orderId: order.id,
        expectedAmount: s.due,
        actualAmount: s.paid,
      });
      exceptionId = raised.id;
      if (body.action === 'NOTE' || body.action === 'INVESTIGATING') return this.differenceRow(key);
    }
    await this.exceptions.departmentUpdate(user, exceptionId, body.action === 'RESOLVED' ? 'RESOLVE' : 'NOTE', body.note);
    return this.differenceRow(key);
  }

  private async differenceRow(key: string): Promise<AccDifferenceDto | null> {
    const list = await this.differences({ period: 'THIS_YEAR' });
    return list.items.find((d) => d.key === key) ?? null;
  }
}
