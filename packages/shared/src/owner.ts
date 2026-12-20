/**
 * Owner workspace (Main Owner/Admin): shared types and rules used by the API and the website.
 *
 * The Owner monitors, configures, reviews and decides. Department staff perform their own daily
 * work and submit items for review. Keep the enums in sync with apps/api/prisma/schema.prisma.
 */
import type { LoyaltyConfig, LoyaltyCode } from './loyalty';
import type { OrderStatus, PaymentMethod } from './orders';
import type { Role } from './roles';

/* ------------------------------------------------------------------ */
/* Enums                                                               */
/* ------------------------------------------------------------------ */

export const REVIEW_STATUSES = ['DRAFT', 'SUBMITTED', 'CHANGES_REQUESTED', 'APPROVED', 'REJECTED'] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const PUBLICATION_STATUSES = ['UNPUBLISHED', 'SCHEDULED', 'PUBLISHED', 'WITHDRAWN'] as const;
export type PublicationStatus = (typeof PUBLICATION_STATUSES)[number];

export const CONTENT_LANGUAGES = ['EN', 'SI'] as const;
export type ContentLanguage = (typeof CONTENT_LANGUAGES)[number];

export const STOCK_COUNT_STATUSES = ['SUBMITTED', 'APPROVED', 'REJECTED', 'CORRECTION_REQUESTED'] as const;
export type StockCountStatus = (typeof STOCK_COUNT_STATUSES)[number];

export const STOCK_MOVEMENT_KINDS = [
  'RECEIVED',
  'DISPATCHED',
  'COUNT_ADJUSTMENT',
  'CORRECTION',
  'MARKED_DAMAGED',
  'WRITTEN_OFF',
  'QUARANTINED',
  'RELEASED_FROM_QUARANTINE',
  'RETURN_RESTOCKED',
] as const;
export type StockMovementKind = (typeof STOCK_MOVEMENT_KINDS)[number];

export const EXCEPTION_AREAS = ['STOCK', 'FINANCE', 'ORDERS', 'SERVICE'] as const;
export type ExceptionArea = (typeof EXCEPTION_AREAS)[number];

export const EXCEPTION_SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;
export type ExceptionSeverity = (typeof EXCEPTION_SEVERITIES)[number];

export const EXCEPTION_STATUSES = ['OPEN', 'OWNER_DECISION_REQUIRED', 'INFO_REQUESTED', 'SENT_TO_DEPARTMENT', 'RESOLVED'] as const;
export type ExceptionStatus = (typeof EXCEPTION_STATUSES)[number];

/** Exception types each area can record, and the department that normally owns the follow-up. */
export const EXCEPTION_TYPES = {
  COLLECTION_SHORTAGE: { area: 'STOCK', department: 'STOCK_MANAGER' },
  DAMAGED_STOCK: { area: 'STOCK', department: 'STOCK_MANAGER' },
  COUNT_DISCREPANCY: { area: 'STOCK', department: 'STOCK_MANAGER' },
  RETURN_AWAITING_CLASSIFICATION: { area: 'STOCK', department: 'STOCK_MANAGER' },
  BILL_QUANTITY_DIFFERENCE: { area: 'STOCK', department: 'STOCK_MANAGER' },
  UNUSUAL_STOCK_CHANGE: { area: 'STOCK', department: 'STOCK_MANAGER' },
  AVAILABILITY_PROBLEM: { area: 'STOCK', department: 'STOCK_MANAGER' },
  PAYMENT_MISMATCH: { area: 'FINANCE', department: 'ACCOUNTANT' },
  COD_DIFFERENCE: { area: 'FINANCE', department: 'ACCOUNTANT' },
  REFUND_ISSUE: { area: 'FINANCE', department: 'ACCOUNTANT' },
  BANK_SETTLEMENT_DIFFERENCE: { area: 'FINANCE', department: 'ACCOUNTANT' },
  CLOSING_DIFFERENCE: { area: 'FINANCE', department: 'ACCOUNTANT' },
  UNUSUAL_FINANCIAL_ACTIVITY: { area: 'FINANCE', department: 'ACCOUNTANT' },
  ORDER_DELAY: { area: 'ORDERS', department: 'STOCK_MANAGER' },
  DELIVERY_EXCEPTION: { area: 'ORDERS', department: 'DELIVERER' },
  ORDER_QUANTITY_RESOLUTION: { area: 'ORDERS', department: 'STOCK_MANAGER' },
  QC_FAILURE_REPEATED: { area: 'ORDERS', department: 'QUALITY_CONTROLLER' },
  CUSTOMER_COMPLAINT: { area: 'SERVICE', department: 'SERVICE_MANAGER' },
  ESCALATION_DELAY: { area: 'SERVICE', department: 'SERVICE_MANAGER' },
} as const satisfies Record<string, { area: ExceptionArea; department: Role }>;
export type ExceptionType = keyof typeof EXCEPTION_TYPES;
export const EXCEPTION_TYPE_CODES = Object.keys(EXCEPTION_TYPES) as ExceptionType[];

export const GOAL_SCOPES = ['INDIVIDUAL', 'TEAM'] as const;
export type GoalScope = (typeof GOAL_SCOPES)[number];

export const GOAL_STATUSES = ['ACTIVE', 'COMPLETED', 'NOT_COMPLETED', 'WITHDRAWN'] as const;
export type GoalStatus = (typeof GOAL_STATUSES)[number];
/** How a goal is shown. OVERDUE = still active after its deadline (never stored). */
export type GoalDisplayStatus = GoalStatus | 'OVERDUE';

/**
 * Measurable activities a goal can count. Each one is counted from records the staff member
 * created (never typed in by hand), and each record counts once.
 */
export const GOAL_METRICS = {
  STOCK_COUNTS_SUBMITTED: { roles: ['STOCK_MANAGER'] },
  ORDERS_PREPARED: { roles: ['STOCK_MANAGER'] },
  QC_INSPECTIONS_PASSED: { roles: ['QUALITY_CONTROLLER'] },
  ORDERS_DELIVERED: { roles: ['DELIVERER'] },
  SUPPORT_REQUESTS_RESOLVED: { roles: ['SERVICE_MANAGER'] },
  HELP_ARTICLES_SUBMITTED: { roles: ['SERVICE_MANAGER'] },
  BANNER_PROPOSALS_SUBMITTED: { roles: ['SERVICE_MANAGER'] },
} as const satisfies Record<string, { roles: Role[] }>;
export type GoalMetric = keyof typeof GOAL_METRICS;
export const GOAL_METRIC_CODES = Object.keys(GOAL_METRICS) as GoalMetric[];

/** Staff roles that can receive goals (they have a goal list in their workspace). */
export const GOAL_ROLES: Role[] = ['STOCK_MANAGER', 'QUALITY_CONTROLLER', 'SERVICE_MANAGER', 'DELIVERER'];

/** System health levels shown on the Owner's health page. */
export const HEALTH_LEVELS = ['HEALTHY', 'WARNING', 'NEEDS_ATTENTION', 'NOT_CONFIGURED'] as const;
export type HealthLevel = (typeof HEALTH_LEVELS)[number];

/* ------------------------------------------------------------------ */
/* Business rules shared by the API and the website                   */
/* ------------------------------------------------------------------ */

/** Quantities of one product variant. Damaged and quarantined units are part of physical stock. */
export interface StockFigures {
  physical: number;
  reserved: number;
  damaged: number;
  quarantined: number;
}

/** Available = physical - reserved - damaged - quarantined, never below zero. */
export function availableStock(s: StockFigures): number {
  return Math.max(0, s.physical - s.reserved - s.damaged - s.quarantined);
}

/** The MOQ customers must order: the product's own override when set, otherwise the default MOQ. */
export function effectiveMoq(override: number | null | undefined, defaultMoq: number): number {
  return override === null || override === undefined ? defaultMoq : override;
}

/** Problems with a wholesale setting the Owner wants to save. */
export function wholesaleProblem(input: { moqOverride?: number | null; orderIncrement?: number; unitsPerPack?: number | null }): string | null {
  if (input.moqOverride !== undefined && input.moqOverride !== null && (!Number.isInteger(input.moqOverride) || input.moqOverride < 0)) {
    return 'MOQ must be a whole number of 0 or more';
  }
  if (input.orderIncrement !== undefined && (!Number.isInteger(input.orderIncrement) || input.orderIncrement < 1)) {
    return 'Order increment must be a whole number of 1 or more';
  }
  if (input.unitsPerPack !== undefined && input.unitsPerPack !== null && (!Number.isInteger(input.unitsPerPack) || input.unitsPerPack < 2)) {
    return 'A pack must contain at least 2 units';
  }
  return null;
}

/** Shown as BN-00012, HC-00012, SC-00012, EX-00012, GL-00012. */
export function ownerRef(prefix: 'BN' | 'HC' | 'SC' | 'EX' | 'GL' | 'QC', n: number): string {
  return `${prefix}-${String(n).padStart(5, '0')}`;
}

/** Only Paid or Unpaid is shown in the Owner workspace. */
export function paidOrUnpaid(status: string): 'PAID' | 'UNPAID' {
  return status === 'PAID' ? 'PAID' : 'UNPAID';
}

/* ------------------------------------------------------------------ */
/* DTOs                                                                */
/* ------------------------------------------------------------------ */

export interface PersonRefDto {
  id: string;
  name: string;
  roles: Role[];
}

/** A figure that may not be configured yet. */
export type Maybe<T> = T | null;

export interface OwnerDashboardDto {
  generatedAt: string;
  business: {
    customers: number;
    activeSalons: number;
    orders: number;
    processing: number;
    delivered: number;
    cancelled: number;
    /** Sum of paid orders (verified online payments and fully collected COD). */
    verifiedRevenue: string;
  };
  stock: {
    tracked: number;
    physical: number;
    available: number;
    reserved: number;
    damaged: number;
    quarantined: number;
    lowStock: number;
    openExceptions: number;
  };
  finance: {
    paidOrders: number;
    unpaidOrders: number;
    onlineVerified: string;
    codAwaiting: string;
    lastClosing: { date: string; status: string; reviewed: boolean } | null;
    openExceptions: number;
  };
  departments: DepartmentWorkloadDto[];
  decisions: { banners: number; articles: number; stockCounts: number; exceptions: number; total: number };
  goals: { active: number; completed: number; overdue: number; needsReview: number };
  /** Last 90 days (Sri Lanka dates, oldest first): value of orders placed (not cancelled) and their count. */
  trend: { date: string; value: string; orders: number }[];
  /** Orders placed in the last 30 days by weekday and time of day (Sri Lanka time), for the activity heatmap. */
  orderActivity: OrderActivityCellDto[];
  /** Orders by status, for the order-progress ring. */
  orderStatus: Partial<Record<OrderStatus, number>>;
  /** Up to 5 products that are out of stock, low or over-sold, with their wholesale pack rules. */
  watchlist: (StockRowDto & { packLabel: string | null; unitsPerPack: number | null; moq: number })[];
  /** Latest order steps across the business. */
  activity: { at: string; orderId: string; orderNumber: string; status: OrderStatus; salon: string; total: string }[];
}

/** Time-of-day bands of the order heatmap: 8-12, 12-16 and 16-20 Sri Lanka time. */
export const ACTIVITY_BANDS = ['MORNING', 'AFTERNOON', 'EVENING'] as const;
export type ActivityBand = (typeof ACTIVITY_BANDS)[number];

export interface OrderActivityCellDto {
  /** 0 = Monday ... 6 = Sunday. */
  weekday: number;
  band: ActivityBand;
  orders: number;
}

export interface DepartmentWorkloadDto {
  role: Role;
  staff: number;
  /** Items currently waiting for this department. */
  waiting: number;
  /** Short label of what is waiting, e.g. "orders to prepare". */
  label: string;
  openExceptions: number;
}

/* ---------- Decision centre ---------- */

export type DecisionKind = 'BANNER' | 'ARTICLE' | 'STOCK_COUNT' | 'EXCEPTION';

export interface DecisionItemDto {
  kind: DecisionKind;
  id: string;
  reference: string;
  title: string;
  submittedBy: string | null;
  submittedAt: string;
  priority: ExceptionSeverity | null;
  status: string;
  action: string;
  /** Article language, when the item is a Help Centre version. */
  language?: ContentLanguage;
}

/* ---------- Banners ---------- */

export interface BannerVersionDto {
  id: string;
  version: number;
  heading: string;
  description: string | null;
  imageUrl: string | null;
  mobileImageUrl: string | null;
  linkUrl: string;
  displayFrom: string | null;
  displayTo: string | null;
  reviewStatus: ReviewStatus;
  submittedBy: string | null;
  submittedAt: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
}

export interface BannerDto {
  id: string;
  reference: string;
  createdBy: string;
  publication: PublicationStatus;
  publishAt: string | null;
  publishedAt: string | null;
  publishedBy: string | null;
  liveVersionId: string | null;
  /** Newest first. */
  versions: BannerVersionDto[];
}

/** What customers see (only approved, published, in-date banners). */
export interface PublicBannerDto {
  id: string;
  heading: string;
  description: string | null;
  imageUrl: string | null;
  mobileImageUrl: string | null;
  linkUrl: string;
}

/* ---------- Help Centre articles ---------- */

export interface ArticleVersionDto {
  id: string;
  language: ContentLanguage;
  version: number;
  title: string;
  summary: string | null;
  body: string;
  reviewStatus: ReviewStatus;
  submittedBy: string | null;
  submittedAt: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  live: boolean;
}

export interface ArticleDto {
  id: string;
  reference: string;
  slug: string;
  topic: string | null;
  createdBy: string;
  /** Published version per language, if any. */
  live: Partial<Record<ContentLanguage, { versionId: string; publishedAt: string }>>;
  versions: ArticleVersionDto[];
}

export interface PublicArticleDto {
  slug: string;
  topic: string | null;
  title: string;
  summary: string | null;
  body: string;
  language: ContentLanguage;
  publishedAt: string;
}

/* ---------- Stock ---------- */

export interface StockRowDto extends StockFigures {
  variantId: string;
  productId: string;
  sku: string;
  productName: string;
  variantName: string;
  brand: string | null;
  category: string | null;
  available: number;
  /** Quantity customers can currently order (set by the Stock Manager). */
  sellable: number;
  lowStockAt: number | null;
  location: string | null;
  tracked: boolean;
  flags: ('LOW_STOCK' | 'OUT_OF_STOCK' | 'NOT_TRACKED' | 'AVAILABILITY_MISMATCH')[];
}

export interface StockSummaryDto {
  tracked: number;
  physical: number;
  reserved: number;
  damaged: number;
  quarantined: number;
  available: number;
  lowStock: number;
  outOfStock: number;
  mismatches: number;
}

export interface StockMovementDto {
  id: string;
  kind: StockMovementKind;
  physicalDelta: number;
  damagedDelta: number;
  quarantinedDelta: number;
  reason: string | null;
  reference: string | null;
  actor: string | null;
  createdAt: string;
  sku?: string;
  productName?: string;
}

export interface StockCountLineDto {
  variantId: string;
  sku: string;
  productName: string;
  variantName: string;
  systemQty: number;
  countedQty: number;
  difference: number;
  reason: string | null;
  evidenceUrl: string | null;
}

export interface StockCountDto {
  id: string;
  reference: string;
  status: StockCountStatus;
  note: string | null;
  submittedBy: string;
  submittedAt: string;
  decidedBy: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
  revisesReference: string | null;
  lines: StockCountLineDto[];
  totalDifference: number;
}

export interface StockLocationDto {
  id: string;
  code: string;
  name: string;
  note: string | null;
  isActive: boolean;
  variants: number;
}

/* ---------- Exceptions ---------- */

export interface ExceptionActionDto {
  id: string;
  action: string;
  note: string | null;
  actor: string | null;
  actorRoles: string[];
  createdAt: string;
}

export interface ExceptionDto {
  id: string;
  reference: string;
  area: ExceptionArea;
  type: string;
  severity: ExceptionSeverity;
  status: ExceptionStatus;
  title: string;
  details: string | null;
  department: Role;
  product: { sku: string; name: string } | null;
  order: { id: string; number: string } | null;
  expectedQty: number | null;
  actualQty: number | null;
  difference: number | null;
  expectedAmount: string | null;
  actualAmount: string | null;
  proposedPhysicalDelta: number | null;
  evidenceUrls: string[];
  raisedBy: string | null;
  detectedAt: string;
  resolvedAt: string | null;
  resolution: string | null;
  actions: ExceptionActionDto[];
}

export interface RiskItemDto {
  /** Stored exception id, or a system check code for detected items. */
  id: string;
  source: 'EXCEPTION' | 'DETECTED';
  area: ExceptionArea;
  type: string;
  severity: ExceptionSeverity;
  department: Role;
  title: string;
  detectedAt: string;
  status: string;
  related: { kind: 'ORDER' | 'PRODUCT' | 'THREAD' | 'BANNER' | 'ARTICLE' | 'CLOSING' | 'EXCEPTION'; id: string; label: string } | null;
  nextAction: string | null;
}

export interface RiskThresholds {
  /** Hours an order can wait in "placed" before it is flagged. Null = not configured. */
  orderDelayHours: number | null;
  /** Hours an order can stay out for delivery before it is flagged. */
  deliveryDelayHours: number | null;
  /** Hours a customer request can wait for a first reply before it is flagged. */
  supportReplyHours: number | null;
  /** Days a banner or article can wait for the Owner before it is flagged. */
  approvalWaitDays: number | null;
}

export const RISK_THRESHOLDS_KEY = 'owner.riskThresholds';
export const EMPTY_RISK_THRESHOLDS: RiskThresholds = {
  orderDelayHours: null,
  deliveryDelayHours: null,
  supportReplyHours: null,
  approvalWaitDays: null,
};

export function parseRiskThresholds(value: unknown): RiskThresholds {
  const v = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? x : null);
  return {
    orderDelayHours: n(v.orderDelayHours),
    deliveryDelayHours: n(v.deliveryDelayHours),
    supportReplyHours: n(v.supportReplyHours),
    approvalWaitDays: n(v.approvalWaitDays),
  };
}

/* ---------- Finance ---------- */

export interface ClosingDto {
  id: string;
  businessDate: string;
  status: 'DRAFT' | 'SUBMITTED';
  ordersPlaced: number;
  salesTotal: string;
  onlinePaidTotal: string;
  codCollectedTotal: string;
  unpaidCount: number;
  unpaidTotal: string;
  refundsTotal: string;
  cashDifference: string;
  bankDifference: string;
  notes: string | null;
  preparedBy: string;
  submittedAt: string | null;
  ownerReviewedBy: string | null;
  ownerReviewedAt: string | null;
  ownerReviewNote: string | null;
  hasDifferences: boolean;
}

export interface FinanceOverviewDto {
  paidOrders: number;
  unpaidOrders: number;
  paidTotal: string;
  unpaidTotal: string;
  onlineVerified: string;
  codCollected: string;
  codAwaiting: string;
  refunds: string;
  closings: ClosingDto[];
  exceptions: ExceptionDto[];
}

/* ---------- Wholesale ---------- */

export interface WholesaleVariantDto {
  id: string;
  sku: string;
  name: string;
  packLabel: string | null;
  /** Price per sale unit (one item, or one pack when unitsPerPack is set). Null = not priced. */
  price: string | null;
  unitsPerPack: number | null;
  /** Price of one individual unit when sold in packs (price / unitsPerPack). */
  unitPrice: string | null;
  moq: number;
  moqOverride: number | null;
  orderIncrement: number;
  sellable: number;
  isActive: boolean;
}

export interface WholesaleProductDto {
  id: string;
  sku: string;
  name: string;
  brand: string | null;
  category: string | null;
  categoryVisible: boolean;
  status: string;
  customerVisible: boolean;
  /** Shown to customers: active, priced, visible product in a visible category. */
  onStorefront: boolean;
  imageUrl: string | null;
  variants: WholesaleVariantDto[];
}

export interface WholesaleSummaryDto {
  defaultMoq: number;
  products: number;
  onStorefront: number;
  hidden: number;
  overrides: number;
  unpriced: number;
}

export interface CategoryVisibilityDto {
  id: string;
  name: string;
  slug: string;
  group: string | null;
  customerVisible: boolean;
  products: number;
}

/* ---------- Loyalty ---------- */

export interface LoyaltyMemberDto {
  userId: string;
  name: string;
  salon: string | null;
  points: number;
  level: LoyaltyCode | null;
  discountPercent: number | null;
  lastActivity: string | null;
}

export interface OwnerLoyaltyDto {
  config: LoyaltyConfig;
  members: number;
  levelCounts: Record<string, number>;
  history: { at: string; by: string | null; reason: string | null }[];
}

/* ---------- Goals ---------- */

export interface GoalProgressDto {
  value: number;
  percent: number;
  /** Team goals: each member's own contribution. */
  members?: { userId: string; name: string; value: number }[];
}

export interface GoalRevisionDto {
  at: string;
  by: string;
  reason: string;
  oldValues: Record<string, unknown>;
  newValues: Record<string, unknown>;
}

export interface GoalDto {
  id: string;
  reference: string;
  name: string;
  description: string | null;
  scope: GoalScope;
  role: Role;
  assignee: PersonRefDto | null;
  metric: GoalMetric;
  target: number;
  startDate: string;
  deadline: string;
  reviewPeriod: string | null;
  instructions: string | null;
  status: GoalStatus;
  displayStatus: GoalDisplayStatus;
  progress: GoalProgressDto;
  resultValue: number | null;
  closedAt: string | null;
  feedback: string | null;
  createdBy: string;
  createdAt: string;
  revisions: GoalRevisionDto[];
}

/* ---------- Staff ---------- */

export interface StaffMemberDto {
  id: string;
  employeeCode: string | null;
  fullName: string | null;
  email: string | null;
  phone: string | null;
  roles: Role[];
  status: 'ACTIVE' | 'SUSPENDED' | 'INVITED';
  lastSignInAt: string | null;
  createdAt: string;
}

export interface StaffDetailDto extends StaffMemberDto {
  permissions: string[];
  activity: { at: string; action: string; by: string | null }[];
}

export interface StaffSummaryDto {
  total: number;
  active: number;
  suspended: number;
  invited: number;
  byRole: Partial<Record<Role, number>>;
}

/* ---------- Customers ---------- */

export interface OwnerCustomerDto {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  businessName: string | null;
  verification: string;
  salons: number;
  orders: number;
  paidTotal: string;
  points: number;
  level: LoyaltyCode | null;
  joinedAt: string;
}

/* ---------- Orders oversight ---------- */

export interface OwnerOrderRowDto {
  id: string;
  number: string;
  customer: string;
  salon: string;
  status: OrderStatus;
  payment: 'PAID' | 'UNPAID';
  paymentMethod: PaymentMethod;
  total: string;
  items: number;
  placedAt: string;
  ageHours: number;
}

/* ---------- Audit ---------- */

export interface AuditRowDto {
  id: string;
  at: string;
  actor: string | null;
  actorRoles: string[];
  action: string;
  entityType: string;
  entityId: string;
  reason: string | null;
  oldValues: Record<string, unknown> | null;
  newValues: Record<string, unknown> | null;
}

/* ---------- System health ---------- */

export interface HealthCheckDto {
  key: 'API' | 'DATABASE' | 'BACKGROUND_JOBS' | 'PAYMENTS' | 'STORAGE' | 'NOTIFICATIONS' | 'SMS' | 'ERRORS';
  level: HealthLevel;
  /** Short plain explanation. Never contains secrets or connection strings. */
  detail: string;
  checkedAt: string;
  latencyMs?: number;
}
