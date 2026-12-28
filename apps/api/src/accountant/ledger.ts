import { invoiceNumber, orderNumber, type AccOrderRowDto, type SettlementState } from '@bossone/shared';
import { Prisma } from '@prisma/client';
import { personName } from '../common/actor';

/** Two-decimal string for money. */
export const money = (d: Prisma.Decimal | number | string | null | undefined) => Number(d ?? 0).toFixed(2);

/** Rounds to cents so sums of Decimal values never drift (e.g. 0.1 + 0.2). */
export const cents = (n: number) => Math.round(n * 100) / 100;

export const exceptionRef = (n: number) => `EX-${String(n).padStart(5, '0')}`;
export const returnRef = (n: number) => `RT-${String(n).padStart(5, '0')}`;
/** Shown as EXP-2026-00012. */
export const expenseRef = (n: number, date: Date) => `EXP-${date.getUTCFullYear()}-${String(n).padStart(5, '0')}`;

/** The order fields every financial view needs. */
export const ORDER_MONEY_SELECT = {
  id: true,
  number: true,
  userId: true,
  status: true,
  paymentMethod: true,
  paymentStatus: true,
  paymentRef: true,
  paidAt: true,
  subtotal: true,
  discount: true,
  deliveryFee: true,
  total: true,
  codCollected: true,
  itemCount: true,
  unitCount: true,
  shipLabel: true,
  shipName: true,
  shipCity: true,
  placedAt: true,
  deliveredAt: true,
  user: { select: { fullName: true, email: true } },
  adjustments: { where: { status: 'APPROVED' }, select: { difference: true } },
  exceptions: { where: { area: 'FINANCE', status: { not: 'RESOLVED' } }, select: { id: true } },
} satisfies Prisma.OrderSelect;

export type MoneyOrder = Prisma.OrderGetPayload<{ select: typeof ORDER_MONEY_SELECT }>;

/**
 * The money rules of the Accountant workspace, in one place:
 * - due  = order total + approved adjustments (an adjustment never edits the order itself)
 * - paid = provider-confirmed online payment, or the COD cash the deliverer recorded
 * - outstanding = what is still owed (never negative)
 */
export function settle(o: MoneyOrder) {
  const total = Number(o.total);
  const adjust = o.adjustments.reduce((s, a) => s + Number(a.difference), 0);
  const due = cents(Math.max(0, total + adjust));
  const online = o.paymentMethod === 'ONLINE_CARD';
  const paid = cents(online ? (o.paymentStatus === 'PAID' || o.paymentStatus === 'REFUNDED' ? total : 0) : Number(o.codCollected));
  const outstanding = o.status === 'CANCELLED' ? 0 : cents(Math.max(0, due - paid));
  let state: SettlementState;
  if (o.status === 'CANCELLED') state = 'CANCELLED';
  else if (o.paymentStatus === 'REFUNDED') state = 'REFUNDED';
  else if (online) state = o.paymentStatus === 'PAID' ? 'PAID' : o.paymentStatus === 'FAILED' ? 'FAILED' : 'PENDING_GATEWAY';
  else state = paid >= due ? 'PAID' : paid > 0 ? 'PARTIAL' : 'UNPAID';
  return { due, paid, outstanding, adjust: cents(adjust), state };
}

export function customerName(o: { shipName: string; user: { fullName: string | null; email: string | null } }): string {
  return personName(o.user) ?? o.shipName;
}

export function orderRow(o: MoneyOrder): AccOrderRowDto {
  const s = settle(o);
  return {
    orderId: o.id,
    orderNumber: orderNumber(o.number, o.placedAt),
    customerId: o.userId,
    customer: customerName(o),
    branch: [o.shipLabel, o.shipCity].filter(Boolean).join(' · '),
    placedAt: o.placedAt.toISOString(),
    status: o.status,
    paymentMethod: o.paymentMethod,
    paymentStatus: o.paymentStatus,
    settlement: s.state,
    needsReview: o.exceptions.length > 0,
    lines: o.itemCount,
    units: o.unitCount,
    discount: money(o.discount),
    total: money(o.total),
    due: money(s.due),
    paid: money(s.paid),
    outstanding: money(s.outstanding),
    paymentRef: o.paymentRef,
    invoiceNumber: invoiceNumber(o.number, o.placedAt),
  };
}

/** Accepts "BO-2026-00125", "INV-2026-00125", "00125" or "125" and returns 125. */
export function numberFrom(term: string): number | null {
  const m = term.trim().match(/(\d+)\s*$/);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isSafeInteger(n) && n > 0 && n < 2_147_483_647 ? n : null;
}

/** Search across order number, customer name/email and branch. */
export function orderSearch(q?: string): Prisma.OrderWhereInput | undefined {
  const term = q?.trim();
  if (!term) return undefined;
  const n = numberFrom(term);
  return {
    OR: [
      ...(n ? [{ number: n }] : []),
      { shipName: { contains: term, mode: 'insensitive' as const } },
      { shipLabel: { contains: term, mode: 'insensitive' as const } },
      { shipCity: { contains: term, mode: 'insensitive' as const } },
      { paymentRef: { contains: term, mode: 'insensitive' as const } },
      { user: { fullName: { contains: term, mode: 'insensitive' as const } } },
      { user: { email: { contains: term, mode: 'insensitive' as const } } },
    ],
  };
}

export function pageOf<T>(items: T[], page: number, pageSize: number) {
  const total = items.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const p = Math.min(Math.max(1, page), pages);
  return { items: items.slice((p - 1) * pageSize, p * pageSize), total, page: p, pageSize };
}
