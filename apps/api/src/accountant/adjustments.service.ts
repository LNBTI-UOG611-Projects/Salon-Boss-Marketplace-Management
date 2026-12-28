import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  adjustmentRef,
  orderNumber,
  refundRef,
  type AccAdjustmentDto,
  type AccAdjustmentListDto,
  type AccApprovalsDto,
  type AccDifferenceDto,
  type AccDifferenceListDto,
  type AccRefundCaseDto,
  type AccRefundListDto,
  type AccRefundPaymentDto,
  type DifferenceReviewState,
  type RefundStage,
} from '@bossone/shared';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../auth/auth-user';
import { AuditService } from '../audit/audit.service';
import { actorOf, clean, personName } from '../common/actor';
import { ExceptionsService } from '../exceptions/exceptions.service';
import { periodRange } from '../insights/range';
import { PrismaService } from '../prisma/prisma.service';
import type { AccListQuery, CreateAdjustmentDto, DifferenceReviewDto, RecordRefundDto } from './dto';
import {
  cents,
  customerName,
  exceptionRef,
  money,
  numberFrom,
  ORDER_MONEY_SELECT,
  orderSearch,
  pageOf,
  returnRef,
  settle,
} from './ledger';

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
    private readonly audit: AuditService,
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

  async adjustments(q: AccListQuery): Promise<AccAdjustmentListDto> {
    const r = periodRange(q.period ?? 'LAST_90', q.from, q.to);
    const term = q.q?.trim();
    const n = term ? numberFrom(term) : null;
    const search = orderSearch(term);
    const where: Prisma.FinancialAdjustmentWhereInput = {
      createdAt: { gte: new Date(r.from), lt: new Date(r.to) },
      ...(q.type && (q.type as string) in { DAMAGED_IN_TRANSIT: 1, BILLING_CORRECTION: 1, TIER_DISCOUNT: 1, GATEWAY_FEE: 1, PACK_CORRECTION: 1, WRITE_OFF: 1, OTHER: 1 } ? { type: q.type as AccAdjustmentDto['type'] } : {}),
      ...(term ? { OR: [...(n ? [{ number: n }] : []), { reason: { contains: term, mode: 'insensitive' as const } }, ...(search ? [{ order: search }] : [])] } : {}),
    };
    const rows = (await this.prisma.financialAdjustment.findMany({ where, include: adjustmentInclude, orderBy: { createdAt: 'desc' }, take: 5000 })).map((a) => this.adjustmentDto(a));
    const filtered = q.status && q.status !== 'ALL' ? rows.filter((a) => a.status === q.status) : rows;
    return {
      ...pageOf(filtered, q.page ?? 1, q.pageSize ?? 20),
      summary: {
        total: rows.length,
        net: money(rows.filter((a) => a.status === 'APPROVED').reduce((s, a) => s + Number(a.difference), 0)),
        waiting: rows.filter((a) => a.status === 'PENDING_APPROVAL').length,
        approved: rows.filter((a) => a.status === 'APPROVED').length,
        rejected: rows.filter((a) => a.status === 'REJECTED').length,
      },
    };
  }

  async createAdjustment(user: AuthUser, body: CreateAdjustmentDto): Promise<AccAdjustmentDto> {
    const order = await this.prisma.order.findUnique({ where: { id: body.orderId }, select: ORDER_MONEY_SELECT });
    if (!order) throw new NotFoundException('Order not found');
    if (order.status === 'CANCELLED') throw new BadRequestException('A cancelled order cannot be adjusted');
    const pending = await this.prisma.financialAdjustment.count({ where: { orderId: order.id, status: 'PENDING_APPROVAL' } });
    if (pending) throw new ConflictException('This order already has an adjustment waiting for approval');
    const original = settle(order).due;
    const adjusted = cents(body.adjustedAmount);
    if (adjusted === original) throw new BadRequestException('The adjusted amount is the same as the current amount due');
    if (adjusted > original * 3 + 1) throw new BadRequestException('The adjusted amount is far above the order total. Check the figure.');
    const difference = cents(adjusted - original);
    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.financialAdjustment.create({
        data: {
          orderId: order.id,
          customerId: order.userId,
          type: body.type,
          originalAmount: original.toFixed(2),
          adjustedAmount: adjusted.toFixed(2),
          difference: difference.toFixed(2),
          reason: body.reason.trim(),
          evidenceRef: clean(body.evidenceRef),
          createdById: user.id,
        },
        include: adjustmentInclude,
      });
      await this.audit.record({ ...actorOf(user), action: 'adjustment.create', entityType: 'FinancialAdjustment', entityId: row.id, newValues: { order: order.id, type: body.type, original, adjusted, difference }, reason: body.reason }, tx);
      return row;
    });
    return this.adjustmentDto(created);
  }

  async decideAdjustment(user: AuthUser, id: string, approve: boolean, note: string): Promise<AccAdjustmentDto> {
    const text = clean(note);
    if (!text || text.length < 3) throw new BadRequestException('Give a reason for the decision');
    const row = await this.prisma.financialAdjustment.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Adjustment not found');
    const status = approve ? 'APPROVED' : 'REJECTED';
    const self = row.createdById === user.id;
    await this.prisma.$transaction(async (tx) => {
      const moved = await tx.financialAdjustment.updateMany({ where: { id, status: 'PENDING_APPROVAL' }, data: { status, decidedById: user.id, decidedAt: new Date(), decisionNote: text } });
      if (moved.count === 0) throw new ConflictException('This adjustment has already been decided');
      await this.audit.record(
        { ...actorOf(user), action: approve ? (self ? 'adjustment.approve_self_approved' : 'adjustment.approve') : 'adjustment.reject', entityType: 'FinancialAdjustment', entityId: id, oldValues: { status: 'PENDING_APPROVAL' }, newValues: { status, difference: money(row.difference) }, reason: text },
        tx,
      );
    });
    const fresh = await this.prisma.financialAdjustment.findUniqueOrThrow({ where: { id }, include: adjustmentInclude });
    return this.adjustmentDto(fresh);
  }

  /* ---------------- Approvals ---------------- */

  async approvals(): Promise<AccApprovalsDto> {
    const [adjustments, returns, cancellations, history, approved, rejected] = await Promise.all([
      this.prisma.financialAdjustment.findMany({ where: { status: 'PENDING_APPROVAL' }, include: adjustmentInclude, orderBy: { createdAt: 'asc' } }),
      this.prisma.returnCase.findMany({ where: { status: 'OPEN' }, include: { order: { select: { ...orderBrief.select, total: true } }, customer: person }, orderBy: { createdAt: 'asc' } }),
      this.prisma.cancellationRequest.findMany({ where: { status: 'PENDING' }, include: { order: { select: { ...orderBrief.select, total: true } }, customer: person }, orderBy: { createdAt: 'asc' } }),
      this.prisma.financialAdjustment.findMany({ where: { status: { not: 'PENDING_APPROVAL' } }, include: adjustmentInclude, orderBy: { decidedAt: 'desc' }, take: 30 }),
      this.prisma.financialAdjustment.count({ where: { status: 'APPROVED' } }),
      this.prisma.financialAdjustment.count({ where: { status: 'REJECTED' } }),
    ]);
    const pending: AccApprovalsDto['pending'] = [
      ...adjustments.map((a) => {
        const d = this.adjustmentDto(a);
        return { kind: 'ADJUSTMENT' as const, id: a.id, reference: d.reference, orderId: a.orderId, orderNumber: d.orderNumber, customer: d.customer, amount: d.difference, summary: a.reason, submittedBy: d.createdBy, at: d.createdAt };
      }),
      ...returns.map((c) => ({ kind: 'RETURN' as const, id: c.id, reference: returnRef(c.number), orderId: c.orderId, orderNumber: orderNumber(c.order.number, c.order.placedAt), customer: customerName(c.order), amount: money(c.order.total), summary: c.customerNote ?? `Customer asks for ${c.requestedOutcome.toLowerCase().replace('_', ' ')}`, submittedBy: personName(c.customer), at: c.createdAt.toISOString() })),
      ...cancellations.map((c) => ({ kind: 'CANCELLATION' as const, id: c.id, reference: orderNumber(c.order.number, c.order.placedAt), orderId: c.orderId, orderNumber: orderNumber(c.order.number, c.order.placedAt), customer: customerName(c.order), amount: money(c.order.total), summary: c.reason, submittedBy: personName(c.customer), at: c.createdAt.toISOString() })),
    ].sort((a, b) => a.at.localeCompare(b.at));
    return { pending, history: history.map((a) => this.adjustmentDto(a)), summary: { pending: pending.length, approved, rejected } };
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

  async refunds(q: AccListQuery): Promise<AccRefundListDto> {
    const r = periodRange(q.period ?? 'LAST_90', q.from, q.to);
    const term = q.q?.trim();
    const search = orderSearch(term);
    const n = term && /^RT-\d+$/i.test(term) ? numberFrom(term) : null;
    const cases = await this.prisma.returnCase.findMany({
      where: {
        createdAt: { gte: new Date(r.from), lt: new Date(r.to) },
        ...(q.method ? { order: { paymentMethod: q.method } } : {}),
        ...(term ? { OR: [...(n ? [{ number: n }] : []), ...(search ? [{ order: search }] : [])] } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 2000,
      include: {
        order: { select: ORDER_MONEY_SELECT },
        lines: { include: { orderItem: { select: { productName: true, variantName: true, unitPrice: true } } } },
        refundPayments: { select: { amount: true } },
        inspection: { select: { note: true } },
      },
    });
    const rows: AccRefundCaseDto[] = cases.map((c) => {
      const s = settle(c.order);
      const eligibleLines = cents(c.lines.reduce((sum, l) => sum + (l.verifiedQty ?? l.requestedQty) * Number(l.orderItem.unitPrice), 0));
      const refunded = cents(c.refundPayments.reduce((sum, p) => sum + Number(p.amount), 0));
      const eligible = cents(Math.min(eligibleLines, s.paid));
      const outcome = c.decidedOutcome;
      let stage: RefundStage;
      if (c.status === 'OPEN') stage = 'WAITING_REVIEW';
      else if (c.status === 'CLOSED') stage = outcome === 'REPLACEMENT' ? 'NOT_REFUNDED' : 'COMPLETED';
      else stage = outcome === 'REPLACEMENT' ? 'NOT_REFUNDED' : 'IN_PROGRESS';
      return {
        orderId: c.orderId,
        orderNumber: orderNumber(c.order.number, c.order.placedAt),
        customerId: c.customerId,
        customer: customerName(c.order),
        branch: [c.order.shipLabel, c.order.shipCity].filter(Boolean).join(' · '),
        returnCaseId: c.id,
        returnRef: returnRef(c.number),
        status: c.status,
        stage,
        requestedOutcome: c.requestedOutcome,
        decidedOutcome: outcome,
        paymentMethod: c.order.paymentMethod,
        orderTotal: money(c.order.total),
        orderPaid: money(s.paid),
        eligible: money(eligible),
        refunded: money(refunded),
        remaining: money(Math.max(0, eligible - refunded)),
        reasonSummary: c.customerNote ?? c.inspection?.note ?? '—',
        itemsSummary: c.lines.map((l) => `${l.verifiedQty ?? l.requestedQty}× ${l.orderItem.productName} ${l.orderItem.variantName}`.trim()).join(', '),
        createdAt: c.createdAt.toISOString(),
      };
    });
    const filtered = q.status && q.status !== 'ALL' ? rows.filter((x) => x.stage === q.status) : rows;
    const payouts = await this.prisma.refundPayment.findMany({ where: { paidAt: { gte: new Date(r.from), lt: new Date(r.to) } }, include: refundInclude, orderBy: { paidAt: 'desc' }, take: 50 });
    return {
      ...pageOf(filtered, q.page ?? 1, q.pageSize ?? 20),
      summary: {
        cases: rows.length,
        requested: money(rows.reduce((s, x) => s + Number(x.eligible), 0)),
        waiting: rows.filter((x) => x.stage === 'WAITING_REVIEW').length,
        inProgress: rows.filter((x) => x.stage === 'IN_PROGRESS').length,
        completed: rows.filter((x) => x.stage === 'COMPLETED').length,
        paidOut: money(payouts.reduce((s, p) => s + Number(p.amount), 0)),
      },
      payouts: payouts.map((f) => this.refundDto(f)),
    };
  }

  /**
   * Records money paid back to a customer. It can never exceed what was actually received for the
   * order (minus earlier refunds), and for a return it can't exceed the value of the returned units.
   */
  async recordRefund(user: AuthUser, body: RecordRefundDto): Promise<AccRefundPaymentDto> {
    const order = await this.prisma.order.findUnique({ where: { id: body.orderId }, select: ORDER_MONEY_SELECT });
    if (!order) throw new NotFoundException('Order not found');
    const amount = cents(body.amount);
    const created = await this.prisma.$transaction(
      async (tx) => {
        const refundedBefore = Number((await tx.refundPayment.aggregate({ where: { orderId: order.id }, _sum: { amount: true } }))._sum.amount ?? 0);
        const paid = settle(order).paid;
        if (paid <= 0) throw new BadRequestException('No payment has been received for this order, so there is nothing to refund');
        if (amount > cents(paid - refundedBefore)) throw new BadRequestException(`At most LKR ${money(Math.max(0, paid - refundedBefore))} can still be refunded on this order`);
        if (body.returnCaseId) {
          const rc = await tx.returnCase.findUnique({ where: { id: body.returnCaseId }, include: { lines: { include: { orderItem: { select: { unitPrice: true } } } }, refundPayments: { select: { amount: true } } } });
          if (!rc || rc.orderId !== order.id) throw new BadRequestException('This return does not belong to the order');
          if (rc.decidedOutcome !== 'REFUND') throw new BadRequestException('Decide the return as a refund before paying it out');
          const eligible = rc.lines.reduce((s, l) => s + (l.verifiedQty ?? l.requestedQty) * Number(l.orderItem.unitPrice), 0);
          const done = rc.refundPayments.reduce((s, p) => s + Number(p.amount), 0);
          if (amount > cents(eligible - done)) throw new BadRequestException(`At most LKR ${money(Math.max(0, eligible - done))} is refundable for the returned units`);
        }
        const row = await tx.refundPayment.create({
          data: { orderId: order.id, customerId: order.userId, returnCaseId: body.returnCaseId ?? null, amount: amount.toFixed(2), method: body.method, reference: body.reference.trim(), note: clean(body.note), paidById: user.id },
          include: refundInclude,
        });
        await this.audit.record({ ...actorOf(user), action: 'refund.paid', entityType: 'RefundPayment', entityId: row.id, newValues: { order: order.id, amount, method: body.method, reference: body.reference.trim(), returnCase: body.returnCaseId ?? null }, reason: clean(body.note) }, tx);
        return row;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
    return this.refundDto(created);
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
