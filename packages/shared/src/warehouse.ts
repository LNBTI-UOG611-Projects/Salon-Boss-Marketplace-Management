/**
 * Stock Manager workspace: warehouse inventory, quantity adjustments, receiving, order collection,
 * order packing and the goals the Owner assigned.
 *
 * Quantities are always counted in individual units. A product sold by the pack also shows the
 * pack figure, worked out from its own `unitsPerPack`; a pack figure is never stored, so the two
 * can never disagree. Wholesale settings (price, MOQ, order step) belong to the Owner and are
 * read-only here.
 */
import type { StockFigures, StockMovementKind } from './owner';

export const RECEIPT_SOURCES = ['EXTERNAL_PO', 'OWNER_HUB', 'INTERNAL_TRANSFER'] as const;
export type ReceiptSource = (typeof RECEIPT_SOURCES)[number];

export const WAREHOUSE_RECORD_STATUSES = ['DRAFT', 'CONFIRMED'] as const;
export type WarehouseRecordStatus = (typeof WAREHOUSE_RECORD_STATUSES)[number];

/** Units shown as whole packs plus the leftover, e.g. 30 units of 12/pack = "2.5 packs". */
export function packsOf(units: number, unitsPerPack: number | null | undefined): number | null {
  if (!unitsPerPack || unitsPerPack <= 0) return null;
  return Math.round((units / unitsPerPack) * 100) / 100;
}

/* ---------------- UI03 Warehouse inventory ---------------- */

export interface WarehouseRowDto {
  variantId: string;
  productId: string;
  brandId: string | null;
  categoryId: string | null;
  categoryName: string | null;
  sku: string;
  productName: string;
  variantName: string;
  brandName: string | null;
  imageUrl: string | null;
  packLabel: string | null;
  unitsPerPack: number | null;
  /** Owner-controlled wholesale settings, read-only for the Stock Manager. */
  moq: number;
  orderIncrement: number;
  price: string | null;
  figures: StockFigures;
  available: number;
  lowStockAt: number | null;
  location: { code: string; name: string } | null;
  /** Shown to customers right now. Hidden products are never sellable whatever the stock. */
  customerVisible: boolean;
  state: 'AVAILABLE' | 'LOW' | 'OUT';
}

export interface WarehouseInventoryDto {
  rows: WarehouseRowDto[];
  total: number;
  page: number;
  pageSize: number;
  summary: {
    tracked: number;
    physical: number;
    available: number;
    reserved: number;
    damaged: number;
    quarantined: number;
    lowStock: number;
    outOfStock: number;
    hidden: number;
    /** Whole master packs across every tracked product, where a pack size is set. */
    packs: number;
  };
  locations: { code: string; name: string; variants: number; units: number }[];
  brands: { id: string; name: string }[];
  categories: { id: string; name: string }[];
  variants: string[];
}

/* ---------------- UI04 Stock quantity management ---------------- */

/**
 * What the Stock Manager may change directly. Adding stock, setting units aside and releasing them
 * are warehouse work. Taking units out of physical stock because a count came up short is NOT:
 * that goes to the Owner as a stock count for approval (§5.2), so a shortfall can never be written
 * off quietly. Writing off units already marked damaged is allowed and recorded.
 */
export const STOCK_ACTIONS = ['RECEIVE', 'DAMAGE', 'QUARANTINE', 'RELEASE', 'WRITE_OFF'] as const;
export type StockAction = (typeof STOCK_ACTIONS)[number];

/** Which figures each action moves, so the screen can show the effect before anything is saved. */
export const ACTION_EFFECT: Record<StockAction, { physical: number; damaged: number; quarantined: number }> = {
  RECEIVE: { physical: 1, damaged: 0, quarantined: 0 },
  DAMAGE: { physical: 0, damaged: 1, quarantined: 0 },
  QUARANTINE: { physical: 0, damaged: 0, quarantined: 1 },
  RELEASE: { physical: 0, damaged: 0, quarantined: -1 },
  WRITE_OFF: { physical: -1, damaged: -1, quarantined: 0 },
};

export interface StockMovementRowDto {
  id: string;
  at: string;
  kind: string;
  physicalDelta: number;
  damagedDelta: number;
  quarantinedDelta: number;
  reason: string | null;
  actor: string | null;
  /** Physical stock before and after this movement, worked back from the ledger. */
  physicalBefore: number;
  physicalAfter: number;
}

export interface StockDetailDto {
  row: WarehouseRowDto;
  movements: StockMovementRowDto[];
  /** Open customer orders holding this product's reserved units. */
  reservations: { orderId: string; orderNumber: string; customer: string | null; quantity: number; status: string; placedAt: string }[];
}

/** What an adjustment would do, worked out by the server before anything is written. */
export interface AdjustPreviewDto {
  before: StockFigures & { available: number };
  after: StockFigures & { available: number };
  problem: string | null;
}

/* ---------------- UI02 Receiving ---------------- */

export interface ReceiptLineDto {
  variantId: string;
  sku: string;
  productName: string;
  variantName: string;
  packLabel: string | null;
  unitsPerPack: number | null;
  documentedQty: number;
  actualQty: number;
  note: string | null;
}

export interface EvidenceDto {
  id: string;
  url: string | null;
  fileName: string;
  mimeType: string;
  size: number;
  caption: string | null;
  at: string;
}

export interface StockReceiptDto {
  id: string;
  reference: string;
  source: ReceiptSource;
  consignor: string;
  documentRef: string | null;
  billUrl: string | null;
  location: { code: string; name: string } | null;
  status: WarehouseRecordStatus;
  note: string | null;
  receivedBy: string;
  createdAt: string;
  confirmedAt: string | null;
  lines: ReceiptLineDto[];
  evidence: EvidenceDto[];
  totals: { documented: number; actual: number; variance: number; lines: number; shortLines: number };
}

export interface ReceivingBoardDto {
  rows: StockReceiptDto[];
  today: { receipts: number; units: number; packs: number };
  variances: number;
  /** Share of confirmed receipts in the last 30 days that carry a bill and at least one photo. */
  documentedPercent: number | null;
}

/* ---------------- UI02 Order stock collection ---------------- */

export interface CollectionLineDto {
  orderItemId: string;
  sku: string;
  productName: string;
  variantName: string;
  packLabel: string | null;
  unitsPerPack: number | null;
  moq: number | null;
  unitPrice: string;
  orderedQty: number;
  pickedQty: number;
  note: string | null;
  /** Negative when short. */
  difference: number;
}

export interface OrderCollectionDto {
  id: string;
  reference: string;
  orderId: string;
  orderNumber: string;
  customer: string | null;
  branch: string;
  placedAt: string;
  orderStatus: string;
  billRef: string | null;
  billUrl: string | null;
  status: WarehouseRecordStatus;
  note: string | null;
  officer: string;
  confirmedAt: string | null;
  lines: CollectionLineDto[];
  evidence: EvidenceDto[];
  totals: { ordered: number; picked: number; shortUnits: number; shortLines: number; value: string };
}

/** An order waiting to be picked, with no collection record yet. */
export interface CollectionCandidateDto {
  orderId: string;
  orderNumber: string;
  customer: string | null;
  branch: string;
  placedAt: string;
  status: string;
  units: number;
  lines: number;
  collectionId: string | null;
  collectionStatus: WarehouseRecordStatus | null;
}

export interface CollectionBoardDto {
  awaiting: CollectionCandidateDto[];
  records: OrderCollectionDto[];
  stats: { awaiting: number; unitsToday: number; packsToday: number; shortFlagged: number; documentedPercent: number | null };
}

/* ---------------- UI05 Order preparation & packing ---------------- */

export interface PackingOrderDto {
  orderId: string;
  orderNumber: string;
  customer: string | null;
  branch: string;
  placedAt: string;
  status: string;
  units: number;
  lines: number;
  /** Set once the order has been picked. Packing needs a confirmed collection first. */
  collection: OrderCollectionDto | null;
  packing: {
    id: string;
    cartons: number;
    sealId: string | null;
    note: string | null;
    status: WarehouseRecordStatus;
    packedBy: string;
    confirmedAt: string | null;
    evidence: EvidenceDto[];
  } | null;
  /** Everything that must be true before the order may go to Quality Control. */
  readiness: { key: string; done: boolean }[];
  canSendToQc: boolean;
}

export interface PreparationBoardDto {
  orders: PackingOrderDto[];
  stats: { awaiting: number; packedToday: number; sentToQcToday: number; shortResolved: number };
}

/* ---------------- UI06 My assigned goals ---------------- */

/**
 * The goals screen reuses `GoalDto` from the Owner workspace and `GET /staff/goals/mine`, so a
 * staff member always sees exactly the target, progress and feedback the Owner recorded. Only the
 * grouping below is specific to this screen.
 */
export interface MyGoalsSummary {
  active: number;
  completed: number;
  overdue: number;
  atRisk: number;
  /** Goals grouped by the area of work their metric belongs to. */
  groups: { metric: string; goals: number }[];
}

/* ---------------- UI09 Stock activity history ---------------- */

/**
 * The ledger is written once and never edited, so this screen only ever reads it. Every row is one
 * `StockMovement`; the figures shown are the ones recorded at the time, not a recalculation.
 */
export interface ActivityRowDto {
  id: string;
  at: string;
  kind: StockMovementKind;
  /** Who recorded it. Null when the movement came from an automatic step (a dispatch, for example). */
  actor: string | null;
  actorRole: string | null;
  variantId: string;
  sku: string;
  productName: string;
  variantName: string;
  unitsPerPack: number | null;
  physicalDelta: number;
  damagedDelta: number;
  quarantinedDelta: number;
  reason: string | null;
  orderId: string | null;
  orderNumber: string | null;
  stockCountId: string | null;
  exceptionId: string | null;
}

export interface ActivityDetailDto extends ActivityRowDto {
  /** Figures of this product immediately before and after this movement, replayed from the ledger. */
  before: { physical: number; damaged: number; quarantined: number };
  after: { physical: number; damaged: number; quarantined: number };
  /** The salon the related order belongs to, when there is one. */
  customer: string | null;
  exceptionType: string | null;
  exceptionStatus: string | null;
}

export interface ActivityBoardDto {
  rows: ActivityRowDto[];
  total: number;
  page: number;
  pageSize: number;
  /** Counts for the window asked for, so the tiles never disagree with the rows. */
  stats: { movements: number; adjustments: number; fulfilment: number; unitsIn: number; unitsOut: number };
  /** Staff who recorded something in the window, for the filter. */
  operators: { id: string; name: string }[];
}

/* ---------------- UI10 Customer returns & stock classification ---------------- */

/** One tile on the returns queue. The stock manager owns only two of these states. */
export interface ReturnQueueStats {
  awaitingReturn: number;
  awaitingQc: number;
  awaitingClassification: number;
  completed: number;
  unitsAwaitingClassification: number;
}

/** What a classification would do to the ledger, worked out before anything is written. */
export interface ClassifyPreviewDto {
  lines: {
    orderItemId: string;
    sku: string;
    productName: string;
    unitsPerPack: number | null;
    verifiedQty: number;
    allocated: number;
    remaining: number;
  }[];
  restocked: number;
  quarantined: number;
  damaged: number;
  balanced: boolean;
}

/** Works out whether a proposed classification adds up to the units QC verified. */
export function classifyPreview(
  lines: { orderItemId: string; sku: string; productName: string; unitsPerPack: number | null; verifiedQty: number | null }[],
  draft: Record<string, { restockedQty: number; quarantinedQty: number; damagedQty: number }>,
): ClassifyPreviewDto {
  let restocked = 0;
  let quarantined = 0;
  let damaged = 0;
  const out = lines.map((l) => {
    const d = draft[l.orderItemId] ?? { restockedQty: 0, quarantinedQty: 0, damagedQty: 0 };
    const allocated = d.restockedQty + d.quarantinedQty + d.damagedQty;
    const verifiedQty = l.verifiedQty ?? 0;
    restocked += d.restockedQty;
    quarantined += d.quarantinedQty;
    damaged += d.damagedQty;
    return {
      orderItemId: l.orderItemId,
      sku: l.sku,
      productName: l.productName,
      unitsPerPack: l.unitsPerPack,
      verifiedQty,
      allocated,
      remaining: verifiedQty - allocated,
    };
  });
  return { lines: out, restocked, quarantined, damaged, balanced: out.every((l) => l.remaining === 0) };
}

/* ---------------- UI08 Stock reports & analytics ---------------- */

/**
 * Every figure here is read from the same places the operational screens read: the stock ledger,
 * the inventory levels and the orders. Nothing is cached or recomputed a second way, so a report
 * can never disagree with the screen the number came from.
 */
export interface StockReportDto {
  /** The window the figures cover, as ISO dates. */
  period: { from: string; to: string; label: string };
  /** Stock as it stands right now, not at the end of the window. */
  stock: {
    physical: number;
    reserved: number;
    damaged: number;
    quarantined: number;
    available: number;
    packs: number;
    skus: number;
    /** Available as a percentage of physical. Null when there is no physical stock. */
    availablePercent: number | null;
  };
  /** What the ledger recorded inside the window. */
  movement: { unitsIn: number; unitsOut: number; byKind: { kind: StockMovementKind; movements: number; units: number }[] };
  /** The warehouse's own work in the window, counted from the records it created. */
  work: {
    collectionsConfirmed: number;
    unitsPicked: number;
    shortageUnits: number;
    shortagePercent: number | null;
    packingsConfirmed: number;
    sentToQc: number;
    receiptsConfirmed: number;
    unitsReceived: number;
  };
  /** Products at or below their low-stock mark right now. */
  attention: { variantId: string; sku: string; productName: string; available: number; lowStockAt: number | null; unitsPerPack: number | null }[];
  /** The newest movements, so the report links back to the ledger it came from. */
  recent: ActivityRowDto[];
}

/* ---------------- UI11 Physical stock count & reconciliation ---------------- */

export const COUNT_TABS = ['DRAFT', 'SUBMITTED', 'DECIDED'] as const;
export type CountTab = (typeof COUNT_TABS)[number];

export interface CountLineDto {
  variantId: string;
  sku: string;
  productName: string;
  variantName: string;
  unitsPerPack: number | null;
  /** Physical stock the system held when the line was written. Never changed by counting. */
  systemQty: number;
  countedQty: number;
  reason: string | null;
  evidencePath: string | null;
  evidenceUrl: string | null;
}

export interface CountBatchDto {
  id: string;
  reference: string;
  status: 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'CORRECTION_REQUESTED';
  note: string | null;
  submittedBy: string | null;
  submittedAt: string | null;
  witness: string | null;
  witnessId: string | null;
  location: string | null;
  locationId: string | null;
  decidedBy: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
  lines: CountLineDto[];
  /** Counted minus system, over every line. */
  variance: number;
  /** Lines where counted and system agree, and lines in total. */
  matched: number;
  /** Set while the count is a draft: what still has to be true before it can be submitted. */
  blocking: string[];
}

export interface StaffCountBoardDto {
  batches: CountBatchDto[];
  stats: { drafts: number; submitted: number; decidedThisMonth: number; varianceThisMonth: number; matchedPercent: number | null };
}

/** A line as the counter is typing it, before anything is saved. */
export interface CountDraftLineInput {
  variantId: string;
  countedQty: number;
  reason?: string;
  evidencePath?: string;
}

/**
 * The rules a draft must satisfy before it may be submitted to the Owner, worked out in one place
 * so the screen and the server can never disagree about whether the button should work.
 */
export function countBlockers(lines: { countedQty: number; systemQty: number; reason: string | null }[]): string[] {
  const out: string[] = [];
  if (!lines.length) out.push('NO_LINES');
  if (lines.some((l) => l.countedQty < 0)) out.push('NEGATIVE');
  if (lines.some((l) => l.countedQty !== l.systemQty && !l.reason?.trim())) out.push('REASON_REQUIRED');
  return out;
}

/* ---------------- UI07 Goal history & performance ---------------- */

export interface GoalHistoryStats {
  completed: number;
  missed: number;
  total: number;
  /** Completed as a percentage of goals that were closed. Null when none were. */
  completionPercent: number | null;
}
