import type { OrderStatus, PaymentMethod, PaymentStatus } from './orders';
import type { PagedDto } from './owner-insights';
import type { ReturnCaseStatus, ReturnOutcome } from './returns';

/**
 * Accountant workspace (/accountant). Money is always a two-decimal LKR string, worked out by the
 * server from the real order, payment, cash and expense records. Nothing here marks an order paid
 * by hand: online payments are confirmed by the payment provider, COD by the deliverer's recorded
 * collections. The Accountant records custody (cash handovers), corrections (adjustments),
 * payouts (refunds) and reviews differences.
 */

/* ---------------- References ---------------- */

const pad = (n: number) => String(n).padStart(5, '0');
/** "HND-00012" */
export const handoverRef = (n: number) => `HND-${pad(n)}`;
/** "ADJ-00012" */
export const adjustmentRef = (n: number) => `ADJ-${pad(n)}`;
/** "RF-00012" */
export const refundRef = (n: number) => `RF-${pad(n)}`;

/* ---------------- Enums ---------------- */

export const ADJUSTMENT_TYPES = ['DAMAGED_IN_TRANSIT', 'BILLING_CORRECTION', 'TIER_DISCOUNT', 'GATEWAY_FEE', 'PACK_CORRECTION', 'WRITE_OFF', 'OTHER'] as const;
export type AdjustmentType = (typeof ADJUSTMENT_TYPES)[number];

export const ADJUSTMENT_STATUSES = ['PENDING_APPROVAL', 'APPROVED', 'REJECTED'] as const;
export type AdjustmentStatus = (typeof ADJUSTMENT_STATUSES)[number];

export const REFUND_METHODS = ['BANK_TRANSFER', 'CASH', 'CARD_REVERSAL'] as const;
export type RefundMethod = (typeof REFUND_METHODS)[number];

/**
 * The money side of an order, as the Accountant sees it.
 * PENDING_GATEWAY = online payment started but not confirmed by the provider.
 * PARTIAL = some COD cash recorded but less than what is due.
 */
export const SETTLEMENT_STATES = ['PAID', 'PARTIAL', 'UNPAID', 'PENDING_GATEWAY', 'FAILED', 'REFUNDED', 'CANCELLED'] as const;
export type SettlementState = (typeof SETTLEMENT_STATES)[number];

/** Where an order's COD cash is: still with the customer, with the deliverer, or with the Accountant. */
export const HANDOVER_STATES = ['NOT_COLLECTED', 'NOT_HANDED_OVER', 'PARTIALLY_HANDED_OVER', 'HANDED_OVER', 'DIFFERENCE'] as const;
export type HandoverState = (typeof HANDOVER_STATES)[number];

/** Review status of a payment difference (from its finance exception). */
export const DIFFERENCE_REVIEW_STATES = ['NEEDS_REVIEW', 'INVESTIGATING', 'RESOLVED'] as const;
export type DifferenceReviewState = (typeof DIFFERENCE_REVIEW_STATES)[number];

/** Refund desk stages (derived from the return case and recorded payouts). */
export const REFUND_STAGES = ['WAITING_REVIEW', 'IN_PROGRESS', 'COMPLETED', 'NOT_REFUNDED'] as const;
export type RefundStage = (typeof REFUND_STAGES)[number];

export const CUSTOMER_FINANCE_STATES = ['UP_TO_DATE', 'PAYMENT_AWAITING', 'NEEDS_REVIEW'] as const;
export type CustomerFinanceState = (typeof CUSTOMER_FINANCE_STATES)[number];

export const TRANSACTION_KINDS = ['ONLINE_PAYMENT', 'COD_COLLECTION', 'CASH_HANDOVER', 'REFUND', 'CREDIT_NOTE', 'ADJUSTMENT', 'EXPENSE'] as const;
export type TransactionKind = (typeof TRANSACTION_KINDS)[number];

export const DOCUMENT_TYPES = ['INVOICE', 'RECEIPT', 'CREDIT_NOTE'] as const;
export type FinanceDocumentType = (typeof DOCUMENT_TYPES)[number];

/* ---------------- Shared pieces ---------------- */

export interface AccOrderRefDto {
  orderId: string;
  orderNumber: string;
  customerId: string;
  customer: string;
  branch: string;
}

export interface AccTrendPointDto {
  date: string;
  /** Sales placed that day (not cancelled). */
  sales: number;
  /** Money confirmed that day (online verified + COD collected). */
  received: number;
}

/* ---------------- Dashboard ---------------- */

export interface AccAttentionItemDto {
  kind: 'COD_SHORTFALL' | 'ONLINE_PENDING' | 'ONLINE_FAILED' | 'HANDOVER_DIFFERENCE' | 'REFUND_DECISION' | 'ADJUSTMENT_APPROVAL' | 'EXCEPTION';
  title: string;
  reference: string;
  party: string | null;
  expected: string | null;
  recorded: string | null;
  difference: string | null;
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM';
  href: string;
}

export interface AccActivityDto {
  id: string;
  kind: TransactionKind;
  title: string;
  reference: string;
  amount: string;
  /** +1 money in, -1 money out, 0 internal. */
  direction: 1 | -1 | 0;
  party: string | null;
  by: string | null;
  at: string;
}

export interface AccDashboardDto {
  range: { from: string; to: string; days: number };
  kpis: {
    revenue: string;
    revenueOrders: number;
    confirmed: string;
    pending: string;
    pendingOrders: number;
    expenses: string;
    refunds: string;
    cogs: string;
    profit: string;
    uncostedLines: number;
    unresolvedDifferences: number;
    criticalDifferences: number;
  };
  cod: { expected: string; collected: string; awaitingCollection: string; awaitingHandover: string; handedOver: string; activeOrders: number; collectionRecords: number };
  online: { verified: string; verifiedCount: number; pending: string; pendingCount: number; failed: string; failedCount: number; review: string; reviewCount: number };
  trend: AccTrendPointDto[];
  attention: AccAttentionItemDto[];
  activity: AccActivityDto[];
  topProducts: { name: string; sku: string; units: number; packs: number | null; value: string }[];
  counts: { approvals: number; refundsWaiting: number; handoversWaiting: number };
}

/* ---------------- Orders (financial review) ---------------- */

export interface AccOrderRowDto extends AccOrderRefDto {
  placedAt: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  settlement: SettlementState;
  needsReview: boolean;
  lines: number;
  units: number;
  discount: string;
  total: string;
  /** Total plus approved adjustments. */
  due: string;
  paid: string;
  outstanding: string;
  paymentRef: string | null;
  invoiceNumber: string;
}

export interface AccOrderListDto extends PagedDto<AccOrderRowDto> {
  summary: { volume: string; orders: number; settled: string; settledOrders: number; floating: string; floatingOrders: number; floatingCod: number; floatingOnline: number; review: number };
}

export interface AccOrderLineDto {
  id: string;
  sku: string;
  name: string;
  brand: string | null;
  variant: string;
  packLabel: string | null;
  unitsPerPack: number | null;
  moq: number | null;
  orderIncrement: number | null;
  quantity: number;
  unitPrice: string;
  lineTotal: string;
}

export interface AccOrderDetailDto extends AccOrderRowDto {
  customerEmail: string | null;
  customerPhone: string | null;
  address: string;
  subtotal: string;
  deliveryFee: string;
  discountLabel: string | null;
  paidAt: string | null;
  deliveredAt: string | null;
  items: AccOrderLineDto[];
  codCollections: { id: string; amount: string; by: string | null; at: string; note: string | null; handover: string | null }[];
  creditNotes: { id: string; number: string; amount: string; reason: string; at: string }[];
  adjustments: AccAdjustmentDto[];
  refunds: AccRefundPaymentDto[];
  exceptions: { id: string; reference: string; title: string; status: string; severity: string; at: string }[];
  timeline: { status: string; note: string | null; by: string | null; at: string }[];
}

/* ---------------- Customers ---------------- */

export interface AccCustomerRowDto {
  id: string;
  code: string;
  name: string;
  email: string | null;
  phone: string | null;
  primarySalon: string | null;
  salons: number;
  orders: number;
  confirmed: string;
  awaitingCod: string;
  awaitingOnline: string;
  refunds: string;
  state: CustomerFinanceState;
}

export interface AccCustomerListDto extends PagedDto<AccCustomerRowDto> {
  summary: { customers: number; confirmed: string; awaitingCod: string; awaitingOnline: string; issues: number };
}

export interface AccCustomerDetailDto extends AccCustomerRowDto {
  branches: { name: string; city: string | null; orders: number }[];
  creditNotes: string;
  issues: { reference: string; title: string; orderNumber: string | null }[];
  recentOrders: AccOrderRowDto[];
}

/* ---------------- Online payments ---------------- */

export type OnlinePaymentState = 'VERIFIED' | 'PENDING' | 'FAILED' | 'REFUNDED' | 'NEEDS_REVIEW';

export interface AccOnlinePaymentRowDto extends AccOrderRefDto {
  transactionRef: string | null;
  amount: string;
  placedAt: string;
  paidAt: string | null;
  state: OnlinePaymentState;
  paymentStatus: PaymentStatus;
}

export interface AccOnlinePaymentListDto extends PagedDto<AccOnlinePaymentRowDto> {
  summary: { verified: string; verifiedCount: number; pending: string; pendingCount: number; failed: string; failedCount: number; review: string; reviewCount: number };
}

/* ---------------- COD & cash handover ---------------- */

export interface AccCodRowDto extends AccOrderRefDto {
  delivererId: string | null;
  deliverer: string | null;
  status: OrderStatus;
  expected: string;
  collected: string;
  handedOver: string;
  heldByDeliverer: string;
  shortfall: string;
  state: HandoverState;
  deliveredAt: string | null;
}

export interface AccDelivererCashDto {
  delivererId: string;
  deliverer: string;
  code: string | null;
  collected: string;
  handedOver: string;
  held: string;
  difference: string;
  pendingCollections: number;
}

export interface AccCodListDto extends PagedDto<AccCodRowDto> {
  summary: { expected: string; expectedOrders: number; collected: string; riders: number; received: string; handovers: number; differences: string; differenceCount: number };
  deliverers: AccDelivererCashDto[];
}

export interface AccPendingCollectionDto {
  id: string;
  orderId: string;
  orderNumber: string;
  customer: string;
  amount: string;
  at: string;
}

export interface AccHandoverDto {
  id: string;
  reference: string;
  delivererId: string;
  deliverer: string;
  receivedBy: string;
  expected: string;
  counted: string;
  difference: string;
  note: string | null;
  exceptionRef: string | null;
  at: string;
  collections: AccPendingCollectionDto[];
}

/* ---------------- Outstanding balances ---------------- */

export interface AccOutstandingListDto extends PagedDto<AccOrderRowDto> {
  summary: { total: string; orders: number; online: string; onlineCount: number; cod: string; codCount: number; partial: string; partialCount: number };
}

/* ---------------- Payment differences ---------------- */

export interface AccDifferenceDto {
  /** Order id, or the exception id when the difference has no order (e.g. a cash handover). */
  key: string;
  orderId: string | null;
  orderNumber: string | null;
  customer: string | null;
  branch: string | null;
  source: 'COD' | 'ONLINE' | 'HANDOVER' | 'CLOSING' | 'OTHER';
  title: string;
  expected: string;
  confirmed: string;
  difference: string;
  paymentStatus: PaymentStatus | null;
  review: DifferenceReviewState;
  exceptionId: string | null;
  exceptionRef: string | null;
  detectedAt: string;
  notes: { text: string; by: string | null; at: string; action: string }[];
}

export interface AccDifferenceListDto {
  items: AccDifferenceDto[];
  summary: { total: number; cod: number; online: number; other: number; open: number };
}

/* ---------------- Refunds ---------------- */

export interface AccRefundPaymentDto {
  id: string;
  reference: string;
  orderId: string;
  orderNumber: string;
  customer: string;
  amount: string;
  method: RefundMethod;
  transactionRef: string;
  note: string | null;
  paidBy: string | null;
  at: string;
  returnRef: string | null;
}

export interface AccRefundCaseDto extends AccOrderRefDto {
  returnCaseId: string;
  returnRef: string;
  status: ReturnCaseStatus;
  stage: RefundStage;
  requestedOutcome: ReturnOutcome;
  decidedOutcome: ReturnOutcome | null;
  paymentMethod: PaymentMethod;
  orderTotal: string;
  orderPaid: string;
  eligible: string;
  refunded: string;
  remaining: string;
  reasonSummary: string;
  itemsSummary: string;
  createdAt: string;
}

export interface AccRefundListDto extends PagedDto<AccRefundCaseDto> {
  summary: { cases: number; requested: string; waiting: number; inProgress: number; completed: number; paidOut: string };
  payouts: AccRefundPaymentDto[];
}

/* ---------------- Adjustments and approvals ---------------- */

export interface AccAdjustmentDto {
  id: string;
  reference: string;
  orderId: string;
  orderNumber: string;
  customer: string;
  branch: string;
  type: AdjustmentType;
  original: string;
  adjusted: string;
  difference: string;
  reason: string;
  evidenceRef: string | null;
  status: AdjustmentStatus;
  createdBy: string | null;
  createdAt: string;
  decidedBy: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
  selfApproved: boolean;
}

export interface AccAdjustmentListDto extends PagedDto<AccAdjustmentDto> {
  summary: { total: number; net: string; waiting: number; approved: number; rejected: number };
}

export interface AccApprovalItemDto {
  kind: 'ADJUSTMENT' | 'RETURN' | 'CANCELLATION';
  id: string;
  reference: string;
  orderId: string;
  orderNumber: string;
  customer: string;
  amount: string;
  summary: string;
  submittedBy: string | null;
  at: string;
}

export interface AccApprovalsDto {
  pending: AccApprovalItemDto[];
  history: AccAdjustmentDto[];
  summary: { pending: number; approved: number; rejected: number };
}

/* ---------------- Documents ---------------- */

export interface AccDocumentRowDto {
  key: string;
  type: FinanceDocumentType;
  number: string;
  orderId: string;
  orderNumber: string;
  creditNoteId: string | null;
  customer: string;
  branch: string;
  amount: string;
  status: string;
  issuedAt: string;
}

export interface AccDocumentListDto extends PagedDto<AccDocumentRowDto> {
  summary: { total: number; invoices: number; receipts: number; creditNotes: number };
}

/* ---------------- Transactions and audit ---------------- */

export interface AccTransactionListDto extends PagedDto<AccActivityDto> {
  summary: { count: number; received: string; paidOut: string; changes: number };
}

export interface AccAuditRowDto {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  by: string | null;
  roles: string[];
  reason: string | null;
  oldValues: unknown;
  newValues: unknown;
  at: string;
}

export interface AccAuditListDto extends PagedDto<AccAuditRowDto> {
  summary: { total: number; today: number; flagged: number };
}

/* ---------------- Daily closing ---------------- */

export interface AccClosingDayDto {
  date: string;
  received: { online: string; onlineCount: number; cod: string; codCount: number; total: string };
  cash: { collected: string; handedOver: string; awaiting: string; deliverers: AccDelivererCashDto[] };
  paidOut: { items: { kind: 'REFUND' | 'EXPENSE'; reference: string; description: string; amount: string }[]; total: string };
  net: string;
  checklist: { key: string; done: boolean; detail: string }[];
  closing: { id: string; status: 'DRAFT' | 'SUBMITTED'; notes: string | null; submittedAt: string | null; ownerReviewNote: string | null } | null;
}

/* ---------------- Profile ---------------- */

export interface AccProfileDto {
  id: string;
  fullName: string | null;
  email: string | null;
  employeeCode: string | null;
  jobTitle: string | null;
  phone: string | null;
  defaultPeriod: string;
  pageSize: number;
  roles: string[];
  activity: { handovers: number; adjustments: number; refunds: number; closings: number };
}
