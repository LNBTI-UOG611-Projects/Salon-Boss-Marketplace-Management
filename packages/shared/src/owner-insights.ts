/**
 * Owner workspace, part 2: customers & salons, orders & payments, communications, preparation & QC,
 * deliverer performance, operations & finance, business intelligence, roles, settings, audit centre.
 *
 * Every figure comes from real records. When a business rule has not been set by the Owner, the API
 * returns null and the screen shows "Not configured"; nothing is invented.
 */
import type { OrderStatus, PaymentMethod } from './orders';
import type { Permission } from './permissions';
import type { Role } from './roles';

/* ---------------- Shared ---------------- */

/** Reporting windows used by the analytics screens. CUSTOM uses from/to (YYYY-MM-DD, Sri Lanka time). */
export const PERIODS = ['TODAY', 'LAST_7', 'LAST_30', 'LAST_90', 'THIS_MONTH', 'LAST_MONTH', 'THIS_YEAR', 'CUSTOM'] as const;
export type Period = (typeof PERIODS)[number];

export interface PeriodRangeDto {
  period: Period;
  /** Inclusive start and exclusive end (ISO). */
  from: string;
  to: string;
  /** The window of the same length just before, used for "vs previous" figures. */
  previousFrom: string;
  previousTo: string;
  days: number;
}

/** Percentage change against the previous window. Null when there is nothing to compare with. */
export type Change = number | null;

export const SERIES_STEPS = ['DAY', 'WEEK', 'MONTH'] as const;
export type SeriesStep = (typeof SERIES_STEPS)[number];

export interface PagedDto<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

/* ---------------- Customers & Salons ---------------- */

export const CUSTOMER_STATES = ['ACTIVE', 'SUSPENDED'] as const;
export type CustomerState = (typeof CUSTOMER_STATES)[number];

export const CUSTOMER_SORTS = ['NEWEST', 'SPEND', 'ORDERS', 'NAME'] as const;
export type CustomerSort = (typeof CUSTOMER_SORTS)[number];

export interface CustomerDirectoryRowDto {
  id: string;
  code: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  businessName: string | null;
  businessArea: string | null;
  state: CustomerState;
  verification: string;
  branches: number;
  orders: number;
  /** Paid orders, not cancelled. */
  spend: string;
  lastOrderAt: string | null;
  joinedAt: string;
}

export interface CustomerDirectoryDto extends PagedDto<CustomerDirectoryRowDto> {
  summary: {
    customers: number;
    /** Ordered in the last 90 days. */
    purchasing: number;
    newThisMonth: number;
    newLastMonth: number;
    branches: number;
    suspended: number;
    /** Open privacy requests (export / deletion). */
    privacyRequests: number;
  };
}

export interface CustomerBranchDto {
  id: string;
  tradeName: string;
  branchTag: string | null;
  address: string;
  phone: string;
  verification: string;
  orders: number;
  lastDeliveryAt: string | null;
  isMain: boolean;
}

export interface CustomerOrderLineDto {
  id: string;
  number: string;
  status: OrderStatus;
  paid: boolean;
  total: string;
  placedAt: string;
  branch: string;
}

export interface CustomerAuditLineDto {
  id: string;
  at: string;
  action: string;
  actor: string | null;
  reason: string | null;
}

export interface CustomerDetailDto {
  id: string;
  code: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  phoneVerified: boolean;
  state: CustomerState;
  suspendedAt: string | null;
  verification: string;
  preferredLanguage: string | null;
  joinedAt: string;
  lastOrderAt: string | null;
  metrics: { completedOrders: number; openOrders: number; averageOrder: string; spend: string; points: number; level: string | null };
  branches: CustomerBranchDto[];
  orders: CustomerOrderLineDto[];
  audit: CustomerAuditLineDto[];
}

/* ---------------- Orders & Payments ---------------- */

export const ATTENTION_KINDS = ['PAYMENT_PENDING', 'PAYMENT_FAILED', 'INSPECTION_ISSUE', 'COD_SHORT', 'CANCELLATION_REQUEST', 'STUCK'] as const;
export type AttentionKind = (typeof ATTENTION_KINDS)[number];

export interface AttentionItemDto {
  kind: AttentionKind;
  orderId: string;
  number: string;
  customer: string;
  branch: string;
  detail: string;
  amount: string | null;
  since: string;
}

export interface OrdersBoardDto {
  pipeline: { status: OrderStatus; count: number }[];
  totals: {
    orders: number;
    thisMonthValue: string;
    thisMonthOrders: number;
    preparing: number;
    onlinePending: number;
    codAwaiting: number;
    codAwaitingValue: string;
    inspectionIssues: number;
  };
  attention: AttentionItemDto[];
  /** Hours before an order counts as stuck in one stage. Null = not configured (no stuck alerts). */
  stuckAfterHours: number | null;
}

export interface OrderRegistryRowDto {
  id: string;
  number: string;
  customer: string;
  branch: string;
  province: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: string;
  paymentRef: string | null;
  total: string;
  units: number;
  placedAt: string;
  deliverer: string | null;
  issue: boolean;
}

export interface OrderItemDetailDto {
  id: string;
  sku: string;
  name: string;
  brand: string | null;
  pack: string | null;
  unitsPerPack: number | null;
  moq: number | null;
  orderIncrement: number | null;
  quantity: number;
  unitPrice: string;
  lineTotal: string;
  inspection: { accepted: number; damaged: number; missing: number; incorrect: number; rejected: number } | null;
}

export interface OrderTimelineDto {
  at: string;
  status: OrderStatus;
  note: string | null;
  actor: string | null;
  actorRole: string | null;
}

export interface OwnerOrderDetailDto {
  id: string;
  number: string;
  status: OrderStatus;
  customer: { id: string; name: string | null; email: string | null; phone: string | null };
  ship: { label: string; name: string; phone: string; address: string };
  placedAt: string;
  deliveredAt: string | null;
  money: { subtotal: string; discount: string; discountLabel: string | null; deliveryFee: string; total: string; codCollected: string; credited: string };
  payment: { method: PaymentMethod; status: string; reference: string | null; paidAt: string | null; collections: { amount: string; at: string; by: string | null }[] };
  items: OrderItemDetailDto[];
  units: number;
  inspection: { status: string; submittedAt: string | null; note: string | null; evidence: number } | null;
  cancellations: { status: string; reason: string; createdAt: string; decidedAt: string | null }[];
  creditNotes: { number: string; amount: string; reason: string; issuedAt: string }[];
  timeline: OrderTimelineDto[];
  people: { picker: string | null; qc: string | null; deliverer: string | null };
  chatId: string | null;
}

/* ---------------- Communications & Support ---------------- */

export const THREAD_FILTERS = ['ALL', 'UNREAD', 'UNASSIGNED', 'ATTENTION', 'RESOLVED'] as const;
export type ThreadFilter = (typeof THREAD_FILTERS)[number];

export interface SupportBoardDto {
  open: number;
  orderChats: number;
  helpRequests: number;
  unread: number;
  unassigned: number;
  /** Open conversations waiting on the team for longer than the configured reply time. */
  needsAttention: number;
  /** Hours a customer should wait at most for a reply. Null = not configured. */
  replyTargetHours: number | null;
  resolvedThisWeek: number;
}

export interface ThreadRowDto {
  id: string;
  kind: 'ORDER' | 'SUPPORT';
  reference: string;
  subject: string;
  customer: string;
  business: string | null;
  status: 'OPEN' | 'WAITING_CUSTOMER' | 'RESOLVED';
  assignee: string | null;
  unread: number;
  lastMessage: string | null;
  lastMessageAt: string;
  waitingHours: number | null;
  orderNumber: string | null;
  orderStatus: OrderStatus | null;
}

export interface ThreadMessageDto {
  id: string;
  author: 'CUSTOMER' | 'STAFF' | 'SYSTEM';
  authorName: string | null;
  body: string;
  event: string | null;
  internal: boolean;
  attachmentName: string | null;
  at: string;
}

export interface ThreadDetailDto extends ThreadRowDto {
  customerId: string;
  customerPhone: string | null;
  topic: string | null;
  createdAt: string;
  resolvedAt: string | null;
  messages: ThreadMessageDto[];
  order: { id: string; number: string; status: OrderStatus; total: string; paymentMethod: PaymentMethod; paymentStatus: string; ship: string; items: { sku: string; name: string; pack: string | null; quantity: number; unitPrice: string; available: number | null; moq: number | null }[] } | null;
  assignable: { id: string; name: string; open: number }[];
}

/* ---------------- Preparation & QC ---------------- */

export interface PrepBoardDto {
  awaiting: number;
  picked: number;
  qcPassed: number;
  outForDelivery: number;
  qcExceptions: number;
  /** Orders waiting longer than the configured preparation time. Null when not configured. */
  overdue: number | null;
  prepTargetHours: number | null;
  averagePrepHours: number | null;
  averageQcHours: number | null;
  exceptions: { id: string; type: string; severity: string; status: string; title: string; orderNumber: string | null; orderId: string | null; raisedAt: string }[];
}

export interface PrepRowDto {
  id: string;
  number: string;
  customer: string;
  branch: string;
  units: number;
  lines: number;
  status: OrderStatus;
  placedAt: string;
  stageSince: string;
  stageHours: number;
  picker: string | null;
  qc: string | null;
  overdue: boolean;
  exception: boolean;
}

/* ---------------- Deliverer performance ---------------- */

export const VIOLATION_STATUSES = ['PROPOSED', 'CONFIRMED', 'DISMISSED', 'APPEALED', 'APPEAL_UPHELD', 'APPEAL_REJECTED'] as const;
export type ViolationStatus = (typeof VIOLATION_STATUSES)[number];

/** Statuses whose points count against the deliverer. */
export const COUNTING_VIOLATIONS: readonly ViolationStatus[] = ['CONFIRMED', 'APPEALED', 'APPEAL_REJECTED'];

export interface DemeritRuleDto {
  id: string;
  code: string;
  version: number;
  name: string;
  description: string | null;
  points: number;
  active: boolean;
  changedBy: string | null;
  createdAt: string;
  violations: number;
}

/** Owner-set standing levels. Null = not configured (no warning or restriction is shown). */
export interface DemeritThresholdsDto {
  warningAt: number | null;
  reviewAt: number | null;
  restrictAt: number | null;
  /** Only violations from the last N days count. Null = every confirmed violation counts. */
  windowDays: number | null;
}

export const DEMERIT_THRESHOLDS_KEY = 'deliverers.demerit_thresholds';

export type DelivererStanding = 'GOOD' | 'WARNING' | 'REVIEW' | 'RESTRICTED' | 'NOT_CONFIGURED';

export interface DelivererRowDto {
  id: string;
  name: string;
  code: string | null;
  phone: string | null;
  active: boolean;
  onRoad: number;
  delivered30: number;
  points: number;
  standing: DelivererStanding;
  openViolations: number;
  codOutstanding: string;
}

export interface ViolationRowDto {
  id: string;
  reference: string;
  deliverer: { id: string; name: string; code: string | null };
  order: { id: string; number: string; customer: string } | null;
  rule: { code: string; name: string; version: number };
  points: number;
  status: ViolationStatus;
  details: string;
  source: string;
  reportedBy: string | null;
  occurredAt: string;
  createdAt: string;
}

export interface ViolationDetailDto extends ViolationRowDto {
  decisionNote: string | null;
  decidedBy: string | null;
  decidedAt: string | null;
  appealNote: string | null;
  appealedAt: string | null;
  currentPoints: number;
  pointsIfConfirmed: number;
  standingNow: DelivererStanding;
  standingIfConfirmed: DelivererStanding;
  orderSummary: { address: string; deliveredAt: string | null; items: { name: string; ordered: number; accepted: number | null; damaged: number | null }[] } | null;
  actions: { status: ViolationStatus; note: string | null; actor: string | null; at: string }[];
}

export interface DeliverersBoardDto {
  fleet: number;
  onRoad: number;
  withPoints: number;
  proposed: number;
  appeals: number;
  atRestriction: number | null;
  thresholds: DemeritThresholdsDto;
  standing: Record<DelivererStanding, number>;
  deliverers: DelivererRowDto[];
}

/* ---------------- Operations & Finance ---------------- */

export interface FinanceIntelDto {
  range: PeriodRangeDto;
  kpis: {
    onlineCollected: string;
    onlineCollectedCount: number;
    onlineChange: Change;
    codCollected: string;
    codCollectedCount: number;
    codChange: Change;
    codOutstanding: string;
    codOutstandingOrders: number;
    refunds: string;
    refundsCount: number;
    discounts: string;
    discountsChange: Change;
  };
  series: { date: string; online: string; cod: string }[];
  gateway: { configured: boolean; sandbox: boolean; paid: number; pending: number; failed: number; paidValue: string; failedValue: string };
  cod: { expected: string; expectedOrders: number; collected: string; outstanding: string; outstandingOrders: number; shortOrders: number; shortValue: string };
}

export interface CodRowDto {
  id: string;
  number: string;
  customer: string;
  branch: string;
  deliverer: string | null;
  expected: string;
  collected: string;
  difference: string;
  status: OrderStatus;
  state: 'COLLECTED' | 'PARTIAL' | 'AWAITING' | 'NOT_DUE';
  deliveredAt: string | null;
}

export interface QuantityRowDto {
  variantId: string | null;
  sku: string;
  name: string;
  pack: string | null;
  unitsPerPack: number | null;
  moq: number | null;
  ordered: number;
  dispatched: number;
  delivered: number;
  accepted: number;
  damaged: number;
  missing: number;
  unitPrice: string;
}

/* ---------------- Business intelligence ---------------- */

export interface AnalyticsFilter {
  period: Period;
  from?: string;
  to?: string;
  step?: SeriesStep;
  categoryId?: string;
  brandId?: string;
}

export interface AnalyticsDto {
  range: PeriodRangeDto;
  step: SeriesStep;
  kpis: {
    gross: string;
    grossChange: Change;
    discounts: string;
    discountsChange: Change;
    refunds: string;
    refundsChange: Change;
    net: string;
    netChange: Change;
    orders: number;
    ordersChange: Change;
    averageOrder: string;
    units: number;
    customers: number;
  };
  series: { date: string; net: string; gross: string; orders: number; previousNet: string }[];
  categories: { id: string; name: string; value: string; share: number; units: number }[];
  brands: { id: string; name: string; value: string; share: number; units: number }[];
  products: { variantId: string | null; sku: string; name: string; brand: string | null; units: number; packs: number | null; unitsPerPack: number | null; moq: number | null; orderIncrement: number | null; unitPrice: string; revenue: string; orders: number }[];
  customers: { id: string; name: string; business: string | null; orders: number; value: string; lastOrderAt: string }[];
  filters: { categories: { id: string; name: string }[]; brands: { id: string; name: string }[] };
}

/* ---------------- Roles & permissions ---------------- */

/** Business areas used to group the permission matrix. */
export const PERMISSION_GROUPS: { key: string; permissions: Permission[] }[] = [
  { key: 'catalogue', permissions: ['products.read_all', 'products.create', 'products.update', 'products.submit', 'products.approve', 'products.discontinue', 'pricing.manage', 'wholesale.manage'] },
  { key: 'inventory', permissions: ['inventory.read', 'inventory.adjust', 'inventory.availability', 'stock.count', 'stock.decide', 'locations.manage'] },
  { key: 'orders', permissions: ['orders.read', 'orders.cancel', 'cancellations.decide', 'orders.internal_notes', 'qc.inspect', 'delivery.read_assigned', 'delivery.update'] },
  { key: 'payments', permissions: ['payments.verify', 'payments.reconcile', 'credit_notes.issue', 'finance.close', 'expenses.manage'] },
  { key: 'customers', permissions: ['users.read', 'verification.review', 'support.handle', 'support.oversee', 'customers.manage', 'loyalty.manage', 'content.submit', 'content.review'] },
  { key: 'people', permissions: ['staff.manage', 'deliverers.report', 'deliverers.discipline', 'demerits.appeal', 'goals.manage', 'goals.self'] },
  { key: 'control', permissions: ['owner.oversight', 'exceptions.raise', 'exceptions.decide', 'audit.read', 'audit.export', 'system.health', 'settings.manage', 'account.self'] },
];

/** Permissions that are never granted outside the Owner role (shown as protected). */
export const PROTECTED_PERMISSIONS: readonly Permission[] = ['staff.manage', 'owner.oversight', 'settings.manage', 'customers.manage', 'deliverers.discipline', 'audit.export', 'stock.decide', 'exceptions.decide', 'content.review'];

export interface RoleSummaryDto {
  role: Role;
  people: number;
  active: number;
  permissions: Permission[];
}

export interface RolesMatrixDto {
  roles: RoleSummaryDto[];
  groups: { key: string; permissions: Permission[] }[];
  protectedPermissions: Permission[];
  /** Separation-of-duty rules enforced by the API. */
  safeguards: string[];
  totals: { roles: number; staffRoles: number; staff: number; permissions: number; protected: number };
}

/* ---------------- Settings ---------------- */

export interface SettingsDto {
  payments: {
    online: { configured: boolean; sandbox: boolean; merchantIdHint: string | null; notifyUrl: string; returnUrl: string; failedToday: number; lastPaidAt: string | null };
    shop: { deliveryFee: number; freeDeliveryFrom: number; codMaxTotal: number };
    currency: 'LKR';
  };
  notifications: { category: string; sent30: number; unread: number; optedOut: number }[];
  privacy: { open: number; completed30: number; requests: { id: string; type: string; status: string; customer: string; createdAt: string; completedAt: string | null }[] };
  security: {
    staff: number;
    activeStaff: number;
    suspendedStaff: number;
    owners: number;
    events: { id: string; at: string; action: string; actor: string | null; detail: string | null }[];
  };
  thresholds: { stuckAfterHours: number | null; replyTargetHours: number | null; prepTargetHours: number | null };
}

export const OPS_TARGETS_KEY = 'owner.operation_targets';

/* ---------------- Audit centre ---------------- */

export const AUDIT_AREAS = ['ORDERS', 'INVENTORY', 'CATALOGUE', 'PEOPLE', 'CUSTOMERS', 'CONTENT', 'FINANCE', 'SECURITY', 'OTHER'] as const;
export type AuditArea = (typeof AUDIT_AREAS)[number];

/** Which area an audit action belongs to, by the start of its action name. */
export const AUDIT_AREA_PREFIXES: Record<Exclude<AuditArea, 'OTHER'>, string[]> = {
  ORDERS: ['order', 'orders', 'payment', 'delivery', 'credit_note', 'cancellation'],
  INVENTORY: ['stock', 'stock_count', 'location', 'inventory'],
  CATALOGUE: ['product', 'wholesale', 'pricing', 'category'],
  PEOPLE: ['staff', 'goal', 'demerits', 'roles'],
  CUSTOMERS: ['customer', 'salon', 'verification', 'support', 'loyalty', 'account'],
  CONTENT: ['banner', 'article'],
  FINANCE: ['finance', 'closing', 'analytics', 'exception'],
  SECURITY: ['audit', 'settings', 'risk', 'security', 'privacy'],
};

export function auditArea(action: string): AuditArea {
  const root = action.split('.')[0];
  for (const [area, roots] of Object.entries(AUDIT_AREA_PREFIXES)) if (roots.includes(root)) return area as AuditArea;
  return 'OTHER';
}

export interface AuditOverviewDto {
  range: PeriodRangeDto;
  total: number;
  change: Change;
  staffChanges: number;
  businessChanges: number;
  securityEvents: number;
  exports: number;
  areas: { area: AuditArea; count: number; share: number }[];
}
