import { maxOrderable, roundUpToStep } from './catalogue';
import type { ProductDto } from './products';
import type { RestockFrequency } from './customers';

/* ---------- My Shopping Preferences (H12) ---------- */

/** PUT /account/shopping-preferences. Regular products are managed on their own page (H13). */
export interface ShoppingPreferencesBody {
  interests: string[];
  brands: string[];
  restockFrequency: RestockFrequency | null;
}

/* ---------- My Regular Products (H13) ---------- */

export const MAX_REGULAR_PRODUCTS = 100;

export interface RegularItemDto {
  product: ProductDto;
  /** The quantity the salon usually orders (in sale units); null = use the minimum order. */
  quantity: number | null;
  addedAt: string;
  /** Can be ordered now (approved, priced and enough stock for the minimum order). */
  available: boolean;
}

export interface RegularListDto {
  items: RegularItemDto[];
  counts: { all: number; available: number; unavailable: number };
}

/* ---------- Buy Again (H14) ---------- */

export const BUY_AGAIN_GROUPS = ['all', 'recent', 'frequent'] as const;
export type BuyAgainGroup = (typeof BUY_AGAIN_GROUPS)[number];
/** "Recently purchased" = bought in the last this many days. */
export const BUY_AGAIN_RECENT_DAYS = 30;
/** "Frequently purchased" = in at least this many delivered orders. */
export const BUY_AGAIN_FREQUENT_ORDERS = 3;

export const BUY_AGAIN_SORTS = ['recent', 'frequent', 'name', 'price_asc', 'price_desc'] as const;
export type BuyAgainSort = (typeof BUY_AGAIN_SORTS)[number];

export interface BuyAgainItemDto {
  product: ProductDto;
  lastPurchasedAt: string;
  /** Quantity on the most recent order (sale units) and the pack it was bought in. */
  lastQuantity: number;
  lastPackLabel: string | null;
  orderCount: number;
  available: boolean;
}

export interface PastOrderDto {
  id: string;
  number: string;
  deliveredAt: string;
  itemCount: number;
  unitCount: number;
  total: string;
  /** Products of this order that can be ordered again now. */
  availableCount: number;
}

export interface BuyAgainDto {
  items: BuyAgainItemDto[];
  counts: Record<BuyAgainGroup, number>;
  recentOrders: PastOrderDto[];
}

/** Choosing the quantity to suggest: what the salon usually orders, never below the minimum order. */
export function suggestedQuantity(preferred: number | null | undefined, moq: number, available?: number, increment = 1): number {
  const base = roundUpToStep(Math.max(moq, preferred ?? 0), moq, increment);
  if (available === undefined) return base;
  const most = maxOrderable(available, moq, increment);
  return most > 0 ? Math.min(base, most) : base;
}

/** The variant a one-tap "Add" uses: the first priced variant that is in stock, else the first priced one. */
export function orderVariant<V extends { price: string | null; inStock: boolean; available: number; moq: number; orderIncrement?: number }>(
  product: { variants: V[] },
): V | null {
  const priced = product.variants.filter((v) => v.price !== null);
  return priced.find((v) => v.inStock && maxOrderable(v.available, v.moq, v.orderIncrement) > 0) ?? priced[0] ?? null;
}

/** Can be ordered right now: approved, priced and with enough stock for the minimum order. */
export function isOrderable(product: Pick<ProductDto, 'status' | 'variants'>): boolean {
  if (product.status !== 'ACTIVE') return false;
  const v = orderVariant(product);
  return !!v && v.inStock && maxOrderable(v.available, v.moq, v.orderIncrement) > 0;
}

/** Query for GET /account/buy-again. */
export interface BuyAgainQuery {
  q?: string;
  group?: BuyAgainGroup;
  category?: string;
  brand?: string;
  range?: '30d' | '90d' | '365d' | 'all';
  sort?: BuyAgainSort;
}
