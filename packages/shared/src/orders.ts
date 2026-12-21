import type { BrandSummaryDto } from './catalogue';
import type { Permission } from './permissions';
import type { ProductDto } from './products';

/**
 * Orders (Section C): checkout, payment and delivery tracking.
 * Keep the enums in sync with OrderStatus / PaymentMethod / PaymentStatus in apps/api/prisma/schema.prisma.
 */

/** The order moves left to right. CANCELLED can happen before DELIVERED. */
export const ORDER_FLOW = ['PLACED', 'PICKED', 'QC_PASSED', 'OUT_FOR_DELIVERY', 'DELIVERED'] as const;
export const ORDER_STATUSES = [...ORDER_FLOW, 'CANCELLED'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/**
 * Only two ways to pay. Online is PAID only after the payment provider's server notification is
 * verified; Cash on delivery is PAID only when the Deliverer records the full amount as collected.
 * There is no bank transfer, bank slip or manual "mark as paid".
 */
export const PAYMENT_METHODS = ['CASH_ON_DELIVERY', 'ONLINE_CARD'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_STATUSES = ['PENDING', 'PAID', 'FAILED', 'REFUNDED'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

/** Which staff permission moves an order into each status. */
export const STATUS_PERMISSION: Record<Exclude<OrderStatus, 'PLACED'>, Permission> = {
  PICKED: 'inventory.adjust',
  QC_PASSED: 'qc.inspect',
  OUT_FOR_DELIVERY: 'delivery.update',
  DELIVERED: 'delivery.update',
  CANCELLED: 'orders.cancel',
};

/** The next step in the flow, or null when the order is finished or cancelled. */
export function nextStatus(status: OrderStatus): OrderStatus | null {
  const i = (ORDER_FLOW as readonly string[]).indexOf(status);
  return i >= 0 && i < ORDER_FLOW.length - 1 ? ORDER_FLOW[i + 1] : null;
}

/**
 * Customers never cancel an order themselves: they send a cancellation request, which the
 * Accountant approves (stock is released) or rejects. Requests are possible until the order leaves
 * for delivery.
 */
export const CANCEL_REQUEST_STATUSES: readonly OrderStatus[] = ['PLACED', 'PICKED', 'QC_PASSED'];

export function customerCanRequestCancel(status: OrderStatus): boolean {
  return CANCEL_REQUEST_STATUSES.includes(status);
}

/** Staff can cancel any order that has not been delivered yet. */
export function staffCanCancel(status: OrderStatus): boolean {
  return status !== 'DELIVERED' && status !== 'CANCELLED';
}

/** "BO-2026-00125": year the order was placed + running number. */
export function orderNumber(no: number, placedAt: Date | string): string {
  const year = new Date(placedAt).getUTCFullYear();
  return `BO-${year}-${String(no).padStart(5, '0')}`;
}

/** Shop rules the Owner can change (system_settings). Defaults are used until a value is saved. */
export interface ShopSettings {
  /** Flat delivery fee in LKR when the order is under the free-delivery amount. */
  deliveryFee: number;
  /** Orders at or above this subtotal deliver free. */
  freeDeliveryFrom: number;
  /** Cash on delivery is offered up to this order total. */
  codMaxTotal: number;
}

export const DEFAULT_SHOP_SETTINGS: ShopSettings = {
  deliveryFee: 750,
  freeDeliveryFrom: 50000,
  codMaxTotal: 100000,
};

export const SHOP_SETTING_KEYS: Record<keyof ShopSettings, string> = {
  deliveryFee: 'shop.delivery_fee',
  freeDeliveryFrom: 'shop.free_delivery_from',
  codMaxTotal: 'shop.cod_max_total',
};

/** Rounds money to 2 decimals without floating-point drift (e.g. 0.1 + 0.2). */
export function money(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function deliveryFeeFor(subtotal: number, settings: ShopSettings): number {
  if (subtotal <= 0) return 0;
  return subtotal >= settings.freeDeliveryFrom ? 0 : settings.deliveryFee;
}

export interface OrderTotals {
  subtotal: number;
  /** Loyalty level discount (0 when none is configured for the customer's level). */
  discount: number;
  deliveryFee: number;
  total: number;
  /** How much more to spend for free delivery (0 when it is already free). */
  toFreeDelivery: number;
}

/** Totals for an order. The free-delivery amount is checked on the products subtotal before any discount. */
export function orderTotals(subtotal: number, settings: ShopSettings, discountPercent: number | null = null): OrderTotals {
  const sub = money(subtotal);
  const fee = deliveryFeeFor(sub, settings);
  const discount = discountPercent && discountPercent > 0 ? money((sub * Math.min(discountPercent, 50)) / 100) : 0;
  return {
    subtotal: sub,
    discount,
    deliveryFee: fee,
    total: money(sub - discount + fee),
    toFreeDelivery: fee > 0 ? money(Math.max(0, settings.freeDeliveryFrom - sub)) : 0,
  };
}

/* ---------------- API shapes ---------------- */

export interface OrderAddressDto {
  label: string;
  recipientName: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  district: string;
  province: string;
  postalCode: string | null;
  notes: string | null;
}

export interface OrderLineDto {
  id: string;
  productId: string | null;
  sku: string;
  productName: string;
  brandName: string | null;
  variantName: string;
  packLabel: string | null;
  unitsPerPack: number | null;
  imageUrl: string | null;
  quantity: number;
  unitPrice: string;
  lineTotal: string;
}

export interface OrderEventDto {
  status: OrderStatus;
  note: string | null;
  at: string;
}

export interface OrderSummaryDto {
  id: string;
  number: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  total: string;
  itemCount: number;
  unitCount: number;
  placedAt: string;
  deliverTo: string;
  /** First few product pictures, for the list. */
  previewImages: string[];
}

export interface OrderDto extends OrderSummaryDto {
  subtotal: string;
  /** Loyalty discount applied when the order was placed. */
  discount: string;
  discountLabel: string | null;
  deliveryFee: string;
  paymentRef: string | null;
  paidAt: string | null;
  address: OrderAddressDto;
  lines: OrderLineDto[];
  events: OrderEventDto[];
  cancelledAt: string | null;
  cancelReason: string | null;
  deliveredAt: string | null;
  /** The Deliverer reported arriving at the branch (inspection can start). */
  arrivedAt: string | null;
  /** The customer may send a cancellation request now. */
  canRequestCancel: boolean;
  /** The latest cancellation request, if any. */
  cancellation: CancellationRequestDto | null;
  /** Online payment still to be completed (card payment cancelled or failed). */
  canPayOnline: boolean;
  /** Cash on delivery: total collected so far by the Deliverer, and what is still due. */
  codCollected: string;
  codDue: string;
  /** Delivery inspection (H09): null until it is started. */
  inspection: InspectionDto | null;
  /** The customer may record the inspection now (Deliverer has arrived, not yet delivered). */
  canInspect: boolean;
}

/* ---------- Cancellation requests (H10) ---------- */

export const CANCELLATION_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN'] as const;
export type CancellationStatus = (typeof CANCELLATION_STATUSES)[number];

export interface CancellationRequestDto {
  id: string;
  status: CancellationStatus;
  reason: string;
  requestedAt: string;
  decidedAt: string | null;
  /** The Accountant's note to the customer (shown when approved or rejected). */
  decisionNote: string | null;
}

export interface CancellationRequestBody {
  reason: string;
}

/** Staff contract: the Accountant decides (permission cancellations.decide). */
export interface CancellationDecisionBody {
  approve: boolean;
  note?: string;
}

/* ---------- Delivery inspection & damage reports (H09) ---------- */

/** What happened to each ordered unit at the door. The five numbers always add up to the quantity ordered. */
export const INSPECTION_OUTCOMES = ['accepted', 'damaged', 'missing', 'incorrect', 'rejected'] as const;
export type InspectionOutcome = (typeof INSPECTION_OUTCOMES)[number];

/** Outcomes that need a live photo or video as evidence. */
export const EVIDENCE_REQUIRED: readonly InspectionOutcome[] = ['damaged', 'incorrect'];

export const INSPECTION_STATUSES = ['IN_PROGRESS', 'SUBMITTED'] as const;
export type InspectionStatus = (typeof INSPECTION_STATUSES)[number];

/** Evidence limits (also enforced by the storage bucket). */
export const EVIDENCE_MAX_FILES = 12;
export const EVIDENCE_IMAGE_MAX_BYTES = 8 * 1024 * 1024;
export const EVIDENCE_VIDEO_MAX_BYTES = 40 * 1024 * 1024;
export const EVIDENCE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'video/mp4', 'video/quicktime', 'video/webm'] as const;

export function evidenceProblem(type: string, size: number): string | null {
  if (!(EVIDENCE_TYPES as readonly string[]).includes(type)) return 'Use a photo (JPG, PNG, WEBP, HEIC) or a video (MP4, MOV, WEBM)';
  const max = type.startsWith('video/') ? EVIDENCE_VIDEO_MAX_BYTES : EVIDENCE_IMAGE_MAX_BYTES;
  if (size <= 0 || size > max) return `The file must be under ${Math.round(max / 1024 / 1024)} MB`;
  return null;
}

export type InspectionCounts = Record<InspectionOutcome, number>;

export interface InspectionLineDto extends InspectionCounts {
  orderItemId: string;
  productName: string;
  variantName: string;
  sku: string;
  ordered: number;
  note: string | null;
}

export interface InspectionEvidenceDto {
  id: string;
  orderItemId: string | null;
  type: string;
  name: string;
  size: number;
  /** Short-lived signed link (private bucket). */
  url: string | null;
  capturedAt: string;
}

export interface InspectionDto {
  id: string;
  status: InspectionStatus;
  startedAt: string;
  submittedAt: string | null;
  note: string | null;
  lines: InspectionLineDto[];
  evidence: InspectionEvidenceDto[];
  /** Totals across lines. */
  totals: InspectionCounts;
}

export interface InspectionLineBody extends InspectionCounts {
  orderItemId: string;
  note?: string;
}

export interface InspectionSubmitBody {
  lines: InspectionLineBody[];
  note?: string;
}

/** Checks one line: whole numbers, never negative, adding up to the ordered quantity. */
export function inspectionLineProblem(counts: InspectionCounts, ordered: number): string | null {
  let sum = 0;
  for (const k of INSPECTION_OUTCOMES) {
    const v = counts[k];
    if (!Number.isInteger(v) || v < 0) return 'Enter whole numbers';
    sum += v;
  }
  if (sum !== ordered) return `The quantities must add up to ${ordered}`;
  return null;
}

/** Signed upload for one evidence file: the browser PUTs the file to uploadUrl, then confirms. */
export interface EvidenceUploadDto {
  evidenceId: string;
  uploadUrl: string;
  token: string;
  path: string;
}

export interface EvidenceUploadBody {
  orderItemId?: string;
  name: string;
  type: string;
  size: number;
}

/* ---------- Staff contracts: delivery (Deliverer) ---------- */

/** Deliverer reports arriving at the branch; the customer can now inspect. */
export interface DeliveryArrivedBody {
  note?: string;
}

/** Deliverer records cash collected. The order becomes PAID only when the full total is collected. */
export interface CodCollectionBody {
  amount: number;
  note?: string;
}

export interface DeliveryOptionDto {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  district: string;
  province: string;
  postalCode: string | null;
  notes: string | null;
  isDefault: boolean;
}

export interface PaymentOptionDto {
  method: PaymentMethod;
  available: boolean;
  /** Why it is not available, e.g. "Cash on delivery is for orders up to LKR 100,000". */
  reason: string | null;
}

export interface CheckoutDto {
  ready: boolean;
  problems: string[];
  itemCount: number;
  unitCount: number;
  subtotal: string;
  discount: string;
  /** e.g. "Signature level 3%". Null when no discount applies. */
  discountLabel: string | null;
  deliveryFee: string;
  total: string;
  toFreeDelivery: string;
  freeDeliveryFrom: string;
  addresses: DeliveryOptionDto[];
  payments: PaymentOptionDto[];
}

export interface PlaceOrderBody {
  addressId: string;
  paymentMethod: PaymentMethod;
  notes?: string;
  /** Random id made by the browser for this checkout, so a double click never creates two orders. */
  checkoutToken: string;
}

/** Online card payment: the browser posts these fields to the payment page. */
export interface PaymentRedirectDto {
  action: string;
  fields: Record<string, string>;
}

export interface PlaceOrderResultDto {
  order: OrderDto;
  payment: PaymentRedirectDto | null;
}

/** Personalised home for signed-in customers (design H01). */
export interface CustomerHomeDto {
  greetingName: string;
  city: string | null;
  interests: { name: string; slug: string; icon: string | null }[];
  regularProducts: ProductDto[];
  picks: ProductDto[];
  favouriteBrands: BrandSummaryDto[];
  lastOrder: OrderSummaryDto | null;
}

/* ---------- Order history (design H07) ---------- */

/** Tabs on My Orders. */
export const ORDER_GROUPS = ['all', 'active', 'completed', 'cancelled'] as const;
export type OrderGroup = (typeof ORDER_GROUPS)[number];

export const ORDER_GROUP_STATUSES: Record<Exclude<OrderGroup, 'all'>, OrderStatus[]> = {
  active: ['PLACED', 'PICKED', 'QC_PASSED', 'OUT_FOR_DELIVERY'],
  completed: ['DELIVERED'],
  cancelled: ['CANCELLED'],
};

/** Timeframe filter on My Orders, in days (all = no limit). */
export const ORDER_RANGES = ['30d', '90d', '365d', 'all'] as const;
export type OrderRange = (typeof ORDER_RANGES)[number];
export const ORDER_RANGE_DAYS: Record<OrderRange, number | null> = { '30d': 30, '90d': 90, '365d': 365, all: null };

/** Reads "BO-2026-00125", "00125" or "125" as order number 125; null when it is not a number. */
export function parseOrderNumber(text: string): number | null {
  const m = /^(?:BO-?\d{4}-?)?0*(\d{1,9})$/i.exec(text.trim().replace(/^#/, ''));
  return m ? Number(m[1]) : null;
}

export interface OrderHistoryItemDto extends OrderSummaryDto {
  address: Pick<OrderAddressDto, 'label' | 'recipientName' | 'line1' | 'city'>;
  lines: OrderLineDto[];
  deliveredAt: string | null;
  cancelledAt: string | null;
  canRequestCancel: boolean;
  /** A cancellation request is waiting for a decision. */
  cancelPending: boolean;
  /** Unread messages in this order's chat. */
  unreadMessages: number;
}

export interface OrderHistoryDto {
  items: OrderHistoryItemDto[];
  page: number;
  pageSize: number;
  total: number;
  /** Tab counts (with the search, branch and timeframe filters applied). */
  counts: Record<OrderGroup, number>;
  /** Branches the salon has ordered to, for the branch filter. */
  branches: { id: string; label: string }[];
}

/** Buy again: the whole order, or only the chosen order lines. */
export interface ReorderBody {
  itemIds?: string[];
}

export interface ReorderResultDto {
  added: number;
  skipped: { name: string; reason: string }[];
}
