import { firstTier, formatLkr, maxOrderable, minimumQuantity, orderStep, primaryVariant, type ProductDto, type ProductVariantDto } from '@bossone/shared';
import type { TFunction } from '@/i18n/translate';

/**
 * Wholesale wording helpers shared by cards, product details and the cart.
 * A variant is sold either per unit or per pack (unitsPerPack set): prices, MOQ, stock and
 * quantities then all count packs, so unit and pack prices are never mixed.
 */
export function isPack(v: Pick<ProductVariantDto, 'unitsPerPack'>): boolean {
  return (v.unitsPerPack ?? 0) > 1;
}

type QtyVariant = Pick<ProductVariantDto, 'moq' | 'available'> & { orderIncrement?: number };

/** Stepper limits for a variant: start at the MOQ (or one step when there is no MOQ), go up in order steps, stop at stock. */
export function qtyRules(v: QtyVariant): { min: number; step: number; max: number } {
  const min = minimumQuantity(v.moq, v.orderIncrement);
  return { min, step: orderStep(v.orderIncrement), max: Math.max(min, maxOrderable(v.available, v.moq, v.orderIncrement)) };
}

/** Enough stock for at least the smallest allowed order. MOQ 0 never means out of stock. */
export function canOrderNow(v: QtyVariant & { inStock: boolean }): boolean {
  return v.inStock && maxOrderable(v.available, v.moq, v.orderIncrement) > 0;
}

/** "Order in steps of 6", or null when any quantity is allowed. */
export function stepLabel(t: TFunction, v: { orderIncrement?: number; unitsPerPack?: number | null }): string | null {
  const step = orderStep(v.orderIncrement);
  if (step <= 1) return null;
  return (v.unitsPerPack ?? 0) > 1 ? t('product.stepPacks', { count: step }) : t('product.stepUnits', { count: step });
}

export function moqLabel(t: TFunction, v: Pick<ProductVariantDto, 'moq' | 'unitsPerPack'>): string {
  if (v.moq <= 0) return t('product.noMinimum');
  if (isPack(v)) return v.moq === 1 ? t('product.moqOnePack') : t('product.moqPacks', { count: v.moq });
  return v.moq === 1 ? t('product.moqOne') : t('product.moq', { count: v.moq });
}

export function minimumOrderLabel(t: TFunction, v: Pick<ProductVariantDto, 'moq' | 'unitsPerPack'>): string {
  if (v.moq <= 0) return t('product.noMinimum');
  return isPack(v) ? t('product.minimumOrderPacks', { count: v.moq }) : t('product.minimumOrder', { count: v.moq });
}

export function priceBasisLabel(t: TFunction, v: Pick<ProductVariantDto, 'unitsPerPack'>): string {
  return isPack(v) ? t('product.perPack') : t('product.perUnit');
}

export function stockLabel(t: TFunction, v: Pick<ProductVariantDto, 'available' | 'inStock' | 'unitsPerPack'>): string {
  if (!v.inStock || v.available <= 0) return t('product.outOfStock');
  if (v.available <= 10) return isPack(v) ? t('product.lowStockPacks', { count: v.available }) : t('product.lowStock', { count: v.available });
  return isPack(v) ? t('product.availablePacks', { count: v.available }) : t('product.available', { count: v.available });
}

export function tierFromLabel(t: TFunction, v: Pick<ProductVariantDto, 'unitsPerPack'>, min: number): string {
  return isPack(v) ? t('product.tierFromPacks', { min }) : t('product.tierFrom', { min });
}

/** Card summary for a product: its sellable variant, price text and best tier. */
export function cardPricing(product: ProductDto) {
  const v = primaryVariant(product);
  if (!v || !v.price) return null;
  const tier = firstTier(v);
  return { variant: v, price: formatLkr(v.price, 'Rs.'), tier, tierPrice: tier ? formatLkr(tier.unitPrice, 'Rs.') : null };
}
