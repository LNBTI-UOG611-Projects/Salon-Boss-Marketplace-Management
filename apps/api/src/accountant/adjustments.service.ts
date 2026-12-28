import { Injectable } from '@nestjs/common';
import { adjustmentRef, orderNumber, refundRef, type AccAdjustmentDto, type AccRefundPaymentDto } from '@bossone/shared';
import { Prisma } from '@prisma/client';
import { personName } from '../common/actor';
import { PrismaService } from '../prisma/prisma.service';
import { customerName, money, returnRef } from './ledger';

const person = { select: { fullName: true, email: true } } as const;
const orderBrief = { select: { id: true, number: true, placedAt: true, shipName: true, shipLabel: true, shipCity: true, user: person } } as const;
const adjustmentInclude = { order: orderBrief, createdBy: person, decidedBy: person } satisfies Prisma.FinancialAdjustmentInclude;
type AdjustmentRecord = Prisma.FinancialAdjustmentGetPayload<{ include: typeof adjustmentInclude }>;
const refundInclude = { order: orderBrief, paidBy: person, returnCase: { select: { number: true } } } satisfies Prisma.RefundPaymentInclude;
type RefundRecord = Prisma.RefundPaymentGetPayload<{ include: typeof refundInclude }>;

/**
 * Corrections side of the Accountant workspace: financial adjustments and refund payouts recorded
 * against an order.
 */
@Injectable()
export class AdjustmentsService {
  constructor(
    private readonly prisma: PrismaService,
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
}
