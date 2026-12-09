/**
 * Owner workspace, part 5: stock operations oversight, stock count approval, stock exception review
 * and the business document & tax archive. Shared by the API and the website.
 */
import type { InvoiceRowDto, InvoiceStatus } from './invoices';
import type { ExceptionArea, ExceptionSeverity, StockCountDto, StockFigures } from './owner';

/* ---------------- Valuing stock movements ---------------- */

/**
 * How a quantity was turned into money.
 * COST  = the product's unit cost (what BOSSONE.LK pays), the correct basis for a stock write-down.
 * PRICE = the wholesale price, used only when no unit cost has been set yet.
 * NONE  = neither is known, so the line is counted but never valued.
 */
export const VALUE_BASES = ['COST', 'PRICE', 'NONE'] as const;
export type ValueBasis = (typeof VALUE_BASES)[number];

export interface ValuedQtyDto {
  units: number;
  /** Money value of those units, null when the basis is NONE. */
  value: string | null;
  basis: ValueBasis;
  unitValue: string | null;
}

/* ---------------- Stock operations oversight ---------------- */

export type StockAlertKind = 'COUNT_DISCREPANCY' | 'STOCK_EXCEPTION' | 'ORDER_HELD' | 'QUARANTINE' | 'RETURN_TO_CLASSIFY';

export interface StockAlertDto {
  id: string;
  kind: StockAlertKind;
  reference: string;
  title: string;
  detail: string | null;
  /** CRITICAL / HIGH / MEDIUM / LOW for exceptions; derived from the variance for counts. */
  severity: ExceptionSeverity;
  status: string;
  submittedBy: string | null;
  at: string;
  ageHours: number;
  /** Where the Owner acts on it. */
  target: 'COUNT' | 'EXCEPTION' | 'ORDER' | 'RETURN';
  targetId: string;
  location: string | null;
  value: string | null;
}

export interface BayLoadDto {
  code: string;
  name: string;
  /** Tracked products stored here. */
  variants: number;
  units: number;
  /** Units set aside as damaged or quarantined in this location. */
  held: number;
}

export interface StockOpsOverviewDto {
  checkedAt: string;
  counts: { pending: number; varianceUnits: number; varianceValue: string | null; partlyValued: boolean };
  exceptions: { open: number; critical: number; dispatchBlocking: number; awaitingOwner: number };
  held: { orders: number; units: number; value: string | null; salons: number };
  quarantine: { units: number; value: string | null; damagedUnits: number; quarantinedUnits: number; locations: number };
  delayed: { orders: number; overdueHours: number | null; targetHours: number | null };
  /** Customer returns in progress, and the units the Stock Manager still has to classify (§5.1). */
  returns: { open: number; awaitingClassification: number; units: number; oldestHours: number | null };
  stock: StockFigures & { tracked: number; available: number; lowStock: number; outOfStock: number };
  alerts: StockAlertDto[];
  bays: BayLoadDto[];
  /** Orders by stage, so the Owner can see where work is sitting. */
  pipeline: { status: string; orders: number; units: number }[];
  movements: { id: string; at: string; kind: string; sku: string; productName: string; physicalDelta: number; actor: string | null; reason: string | null }[];
}

/* ---------------- Stock count approval ---------------- */

export interface CountLineValueDto {
  variantId: string;
  /** Wholesale pack configuration, so packs and single units are never mixed up. */
  packLabel: string | null;
  unitsPerPack: number | null;
  moq: number;
  /** The product's own book value basis. */
  unitValue: string | null;
  basis: ValueBasis;
  /** difference x unitValue, negative when stock is missing. */
  valueDelta: string | null;
  /** Stock figures as they stand now. */
  figures: StockFigures;
  location: string | null;
}

export interface CountReviewDto {
  count: StockCountDto;
  lines: CountLineValueDto[];
  totals: { units: number; shortUnits: number; overUnits: number; valueDelta: string | null; partlyValued: boolean };
  /** Earlier counts of the same products, newest first. */
  previous: { reference: string; decidedAt: string | null; status: string; difference: number }[];
  /** Open stock exceptions on the same products. */
  relatedExceptions: { id: string; reference: string; title: string; severity: ExceptionSeverity; status: string }[];
}

export interface CountBoardDto {
  pending: number;
  approvedThisMonth: number;
  correctionsThisMonth: number;
  /** Book value of everything still awaiting a decision. */
  pendingValue: string | null;
  /** Counted units against physical units for the products in this month's counts. */
  variancePercent: number | null;
  counts: StockCountDto[];
}

/* ---------------- Stock exception review ---------------- */

export interface ExceptionBoardRowDto {
  id: string;
  reference: string;
  area: ExceptionArea;
  type: string;
  severity: ExceptionSeverity;
  status: string;
  title: string;
  product: { sku: string; name: string } | null;
  order: { id: string; number: string; customer: string | null; branch: string | null } | null;
  department: string;
  raisedBy: string | null;
  detectedAt: string;
  ageHours: number;
  /** Open and older than the Owner's stuck-order target. */
  overdue: boolean;
  location: string | null;
  exposure: string | null;
}

export interface ExceptionBoardDto {
  rows: ExceptionBoardRowDto[];
  open: number;
  critical: number;
  awaitingOwner: number;
  resolvedThisMonth: number;
  /** Average hours from detection to resolution this month, null when nothing was resolved. */
  averageDecisionHours: number | null;
  targetHours: number | null;
  areas: { area: ExceptionArea; open: number; worst: ExceptionSeverity | null }[];
  locations: { code: string; name: string; open: number }[];
  quarantine: { units: number; value: string | null; locations: number };
}

/** Everything around one exception that the Owner needs before deciding. */
export interface ExceptionContextDto {
  /** Wholesale configuration of the product the exception is about. */
  product: {
    variantId: string;
    sku: string;
    name: string;
    brand: string | null;
    imageUrl: string | null;
    packLabel: string | null;
    unitsPerPack: number | null;
    moq: number;
    price: string | null;
    unitCost: string | null;
    figures: StockFigures;
    available: number;
    location: string | null;
  } | null;
  order: {
    id: string;
    number: string;
    customer: string | null;
    branch: string | null;
    status: string;
    paymentMethod: string;
    paymentStatus: string;
    placedAt: string;
    total: string;
    /** Only the lines for the product in question. */
    lines: { sku: string; productName: string; quantity: number; unitPrice: string; lineTotal: string; packLabel: string | null; unitsPerPack: number | null }[];
  } | null;
  /** Money at stake, from the exception's own recorded figures. */
  exposure: { expected: string | null; actual: string | null; difference: string | null; basis: ValueBasis; units: number | null } | null;
  sla: { targetHours: number | null; ageHours: number; remainingHours: number | null; breached: boolean };
  /** What the Owner can do now, with what each one means. */
  options: { decision: string; available: boolean; reason: string | null }[];
}

/* ---------------- Business documents & tax ---------------- */

export interface OwnerInvoiceRowDto extends InvoiceRowDto {
  customer: string | null;
  salonId: string | null;
  lines: number;
  units: number;
  packs: number;
}

export interface DocumentArchiveDto {
  items: OwnerInvoiceRowDto[];
  total: number;
  page: number;
  pageSize: number;
  summary: { invoices: number; amount: string; paid: number; paidAmount: string; outstanding: number; outstandingAmount: string; creditNotes: number; creditNoteAmount: string };
  branches: string[];
}

export interface OwnerCreditNoteRowDto {
  id: string;
  number: string;
  orderId: string;
  orderNumber: string;
  invoiceNumber: string;
  customer: string | null;
  branch: string | null;
  amount: string;
  reason: string | null;
  issuedBy: string | null;
  issuedAt: string;
  units: number;
}

/** Issuer details printed on every invoice, receipt and credit note. */
export interface TaxProfileDto {
  issuer: { name: string; address: string | null; email: string | null; phone: string | null; regNo: string | null; vatNo: string | null; svatNo: string | null };
  /** Which fields came from the Owner's saved business profile rather than the server configuration. */
  savedFields: string[];
  updatedAt: string | null;
  updatedBy: string | null;
  /**
   * The platform adds no sales tax: invoices show exactly what the salon is charged.
   * Registration numbers are printed for the salon's own records.
   */
  salesTax: 'NOT_APPLIED';
  documents: { invoices: number; receipts: number; creditNotes: number; firstIssuedAt: string | null; lastIssuedAt: string | null };
}

export interface DocumentHistoryDto {
  id: string;
  at: string;
  action: string;
  actor: string | null;
  reference: string | null;
  detail: string | null;
}
