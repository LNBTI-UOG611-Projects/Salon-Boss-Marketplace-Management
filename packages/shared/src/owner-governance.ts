/**
 * Owner workspace, part 3: system health and integrity checkpoints, daily financial closing,
 * general business settings, banner management and the audit centre extras.
 * Shared by the API and the website so both sides agree on every field.
 */
import type { ClosingDto, HealthCheckDto, HealthLevel, WholesaleSummaryDto } from './owner';
import type { ShopSettings } from './orders';

/* ---------------- System health & integrity checkpoints ---------------- */

/** A data set covered by an integrity checkpoint. */
export const CHECKPOINT_DATASETS = ['CATALOGUE_RULES', 'CUSTOMERS', 'ORDERS', 'PAYMENTS', 'STAFF_ACCESS'] as const;
export type CheckpointDataset = (typeof CHECKPOINT_DATASETS)[number];

/** One product's wholesale rules, frozen in a checkpoint so it can be compared later. */
export interface CheckpointSampleDto {
  variantId: string;
  sku: string;
  name: string;
  packLabel: string | null;
  unitsPerPack: number | null;
  price: string | null;
  unitPrice: string | null;
  moq: number;
  orderIncrement: number;
}

export interface CheckpointDto {
  id: string;
  /** Shown as CHK-2026-0001. */
  reference: string;
  createdAt: string;
  createdBy: string | null;
  note: string | null;
  /** SHA-256 over all data-set digests (hex). */
  digest: string;
  datasets: { key: CheckpointDataset; rows: number; digest: string }[];
  sample: CheckpointSampleDto | null;
}

/** The result of comparing a checkpoint with the data as it is now. Read-only: nothing is restored. */
export interface CheckpointVerifyDto {
  checkpointId: string;
  verifiedAt: string;
  datasets: { key: CheckpointDataset; rowsThen: number; rowsNow: number; unchanged: boolean }[];
  sample: { then: CheckpointSampleDto | null; now: CheckpointSampleDto | null; unchanged: boolean } | null;
  unchanged: boolean;
}

export interface HealthOverviewDto {
  checkedAt: string;
  checks: HealthCheckDto[];
  /** Services reporting HEALTHY, out of those that are switched on (NOT_CONFIGURED ones are left out). */
  healthy: number;
  configured: number;
  worst: HealthLevel;
  startedAt: string;
  uptimeHours: number;
  errorsLastHour: number;
  database: { latencyMs: number | null; sizeBytes: number | null };
  /** Record counts the checkpoints cover. */
  coverage: { salons: number; customers: number; products: number; variants: number; orders: number; auditEntries: number };
  /**
   * Database backups are taken by the hosting provider, outside this application.
   * The API cannot see them, so this is always reported as not configured here (never invented).
   */
  backups: { status: 'NOT_CONFIGURED' };
  checkpoints: CheckpointDto[];
}

/* ---------------- Daily financial closing & reconciliation ---------------- */

export type DayActivityKind = 'COD_COLLECTION' | 'ONLINE_PAID' | 'ONLINE_FAILED' | 'REFUND';

export interface DayActivityDto {
  id: string;
  at: string;
  kind: DayActivityKind;
  orderId: string;
  orderNumber: string;
  customer: string;
  /** Deliverer for COD, "PayHere" for online, the Accountant for refunds. */
  by: string | null;
  amount: string;
  /** For COD: the cash still missing on the order after this collection (0 = settled). */
  shortAfter: string | null;
  note: string | null;
}

export interface DayDifferenceDto {
  orderId: string;
  orderNumber: string;
  customer: string;
  branch: string | null;
  deliverer: string | null;
  deliveredAt: string | null;
  expected: string;
  collected: string;
  short: string;
  notes: string[];
  /** A finance exception already raised for this order (still open), if any. */
  exception: { id: string; status: string; reference: string } | null;
}

export interface ReadinessItemDto {
  key: 'COD' | 'ONLINE' | 'REFUNDS' | 'DIFFERENCES' | 'CLOSING';
  ok: boolean;
  done: number;
  total: number;
}

export interface DailyClosingDto {
  date: string;
  today: string;
  expected: { total: string; cod: string; online: string; codOrders: number; onlineOrders: number };
  confirmed: { total: string; cod: string; online: string; share: number };
  refunds: { total: string; count: number };
  differences: { total: string; count: number; share: number };
  streams: {
    cod: { expected: string; collected: string; short: string; share: number; orders: number };
    online: { expected: string; verified: string; pending: string; failed: string; share: number; orders: number; gatewayConfigured: boolean; sandbox: boolean };
  };
  activity: DayActivityDto[];
  differencesList: DayDifferenceDto[];
  readiness: ReadinessItemDto[];
  closing: ClosingDto | null;
  recent: { date: string; status: 'DRAFT' | 'SUBMITTED'; hasDifferences: boolean; reviewed: boolean }[];
}

/* ---------------- General business & operations settings ---------------- */

export const BUSINESS_PROFILE_KEY = 'business.profile';

export interface BusinessProfile {
  tradingName: string | null;
  legalName: string | null;
  registrationNo: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  /** Printed on invoices, receipts and credit notes when set. */
  vatNo: string | null;
  svatNo: string | null;
}

export interface OrderFlowStageDto {
  status: 'PLACED' | 'PICKED' | 'QC_PASSED' | 'OUT_FOR_DELIVERY' | 'DELIVERED';
  /** The role that moves an order out of this stage. */
  role: string | null;
  current: number;
}

export interface GeneralSettingsDto {
  profile: BusinessProfile;
  profileUpdatedAt: string | null;
  profileUpdatedBy: string | null;
  /** Built into the platform; shown for reference, not editable. */
  fixed: { currency: 'LKR'; timeZone: 'Asia/Colombo'; languages: ('EN' | 'SI')[]; paymentMethods: ('CASH_ON_DELIVERY' | 'ONLINE_CARD')[] };
  shop: ShopSettings;
  targets: { stuckAfterHours: number | null; replyTargetHours: number | null; prepTargetHours: number | null };
  wholesale: WholesaleSummaryDto;
  flow: OrderFlowStageDto[];
  lastChange: { at: string; by: string | null; action: string } | null;
}

/* ---------------- Website banners ---------------- */

/** Where a banner's button leads, checked against the live catalogue. */
export interface BannerLinkCheckDto {
  linkUrl: string;
  kind: 'PRODUCT' | 'BRAND' | 'CATEGORY' | 'PAGE' | 'UNKNOWN';
  /** The page exists and customers can open it. */
  ok: boolean;
  title: string | null;
  detail: string | null;
  product: {
    id: string;
    name: string;
    brand: string | null;
    imageUrl: string | null;
    onStorefront: boolean;
    variants: { sku: string; name: string; packLabel: string | null; unitsPerPack: number | null; price: string | null; unitPrice: string | null; moq: number; orderIncrement: number; sellable: number }[];
  } | null;
  products: number | null;
}

export interface BannerBoardDto {
  awaiting: number;
  changesRequested: number;
  approvedNotLive: number;
  scheduled: number;
  live: number;
  latestSubmittedAt: string | null;
  nextScheduledAt: string | null;
}

/* ---------------- Audit centre extras ---------------- */

/** Tabs of the audit centre: business activity, security & staff activity, export history. */
export const AUDIT_GROUPS = ['BUSINESS', 'SECURITY', 'EXPORTS'] as const;
export type AuditGroup = (typeof AUDIT_GROUPS)[number];

export interface AuditDailyDto {
  date: string;
  count: number;
}

export interface AuditPulseDto {
  daily: AuditDailyDto[];
  peak: AuditDailyDto | null;
  averagePerDay: number;
  activeStaff: number;
  activeRoles: number;
  priceChanges: number;
  moqChanges: number;
  stockChanges: number;
  ownerActions: number;
  exportsList: { id: string; at: string; actor: string | null; format: string | null; rows: number | null }[];
}

/** One audit record with its integrity hash and the record it points to, for the inspection panel. */
export interface AuditInspectDto {
  id: string;
  /** SHA-256 of the stored row (time, actor, action, record, values, reason). */
  hash: string;
  linked: { kind: 'ORDER' | 'PRODUCT' | 'BANNER' | 'STAFF' | 'CUSTOMER' | 'OTHER'; label: string; detail: string | null; sku: string | null; packLabel: string | null; moq: number | null } | null;
}
