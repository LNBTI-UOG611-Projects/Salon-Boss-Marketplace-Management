'use client';
/* eslint-disable @next/next/no-img-element */
import type { ProductDto } from '@bossone/shared';
import Link from 'next/link';
import { useT } from '@/i18n/provider';
import { cardPricing, isPack, minimumOrderLabel, moqLabel, priceBasisLabel, tierFromLabel, canOrderNow } from '@/lib/wholesale';
import { NotifyButton, WishlistButton } from '../shop-widgets';
import { Icon } from '../ui';
import { AddMoqButton } from './add-moq-button';
import { CompareButton } from '../compare';

/**
 * Product card for the guest storefront (G01 design + blueprint wholesale rules):
 * image, brand, name, size/pack, wholesale price with its basis (per unit or per pack),
 * MOQ, availability and a View Product action. MOQ is never hidden.
 */
export function WholesaleProductCard({ product, className = '' }: { product: ProductDto; className?: string }) {
  const { t } = useT();
  const pricing = cardPricing(product);
  if (!pricing) return null;
  const { variant: v, price, tier, tierPrice } = pricing;
  const href = `/products/${product.id}`;
  const image = product.imageUrls[0];

  return (
    <article className={`group flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-surface-container-lowest ${className}`}>
      <div className="relative">
        <Link href={href} className="block aspect-square overflow-hidden sm:aspect-[4/3] bg-surface-container-low" tabIndex={-1} aria-hidden>
          {image ? (
            <img src={image} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
          ) : (
            <span className="flex h-full items-center justify-center text-outline">
              <Icon name="image" className="!text-[40px]" />
            </span>
          )}
        </Link>
        <span className="absolute bottom-2 left-2 rounded-md border border-brand-blue/30 bg-surface-container-lowest/95 px-1.5 py-0.5 text-[10.5px] font-bold text-brand-blue sm:bottom-auto sm:left-3 sm:top-3 sm:px-2 sm:py-1 sm:text-[11px]">
          {moqLabel(t, v)}
        </span>
        <span
          className={`absolute left-2 top-2 rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold sm:left-auto sm:right-12 sm:top-3 sm:px-2 sm:py-1 sm:text-[11px] ${
            v.inStock ? 'bg-success-container text-success' : 'bg-error-container text-on-error-container'
          }`}
        >
          {v.inStock ? t('product.inStockWholesale') : t('product.outOfStock')}
        </span>
        <WishlistButton productId={product.id} productName={product.name} className="absolute right-2 top-2 bg-surface-container-lowest/95 shadow-card" />
        <CompareButton item={{ id: product.id, name: product.name, image: image ?? null }} className="compare-fab absolute right-2 top-11 bg-surface-container-lowest/95 shadow-card" />
      </div>

      <div className="flex flex-1 flex-col p-2.5 sm:p-4">
        <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-on-surface-variant">{product.brand?.name ?? product.typeLabel}</p>
        <h3 className="mt-1 line-clamp-2 min-h-10 text-[14.5px] font-semibold leading-5 text-on-surface sm:min-h-12 sm:text-title-md">
          <Link href={href} className="hover:text-brand-blue">{product.name}</Link>
        </h3>
        {v.packLabel && (
          <p className="mt-1 line-clamp-1 text-[10.5px] leading-4 text-on-surface-variant sm:text-body-sm">
            {t('product.size')}: <span className="text-on-surface">{v.packLabel}</span>
            {isPack(v) && <> · {t('product.packOf', { count: v.unitsPerPack ?? 0 })}</>}
          </p>
        )}

        <div className="mt-2 rounded-xl bg-input px-2.5 py-2 sm:mt-3 sm:px-3 sm:py-2.5">
          <p className="flex flex-wrap items-baseline gap-x-1.5">
            <span className="font-display text-[18px] font-bold text-on-surface tabular sm:text-headline-sm sm:font-normal">{price}</span>
            <span className="text-body-sm text-on-surface-variant">{priceBasisLabel(t, v)}</span>
          </p>
          <p className="mt-0.5 text-[11.5px] font-semibold text-brand-blue sm:text-label-md">{minimumOrderLabel(t, v)}</p>
          {tier && tierPrice && (
            <p className="mt-0.5 line-clamp-1 text-[10.5px] leading-4 text-secondary sm:text-body-sm">
              {tierFromLabel(t, v, tier.minQty)}: <span className="font-semibold tabular">{tierPrice}</span>
            </p>
          )}
        </div>

        <div className="mt-auto grid gap-1.5 pt-3 sm:gap-2 sm:pt-4">
          {canOrderNow(v) ? <AddMoqButton variant={v} name={product.name} /> : <NotifyButton productId={product.id} productName={product.name} />}
          <Link href={href} className="hidden h-9 items-center justify-center gap-1 rounded-xl text-label-lg text-brand-blue hover:bg-brand-blue-soft sm:inline-flex">
            {t('product.select')} <Icon name="arrow_forward" className="!text-[16px]" />
          </Link>
        </div>
      </div>
    </article>
  );
}
