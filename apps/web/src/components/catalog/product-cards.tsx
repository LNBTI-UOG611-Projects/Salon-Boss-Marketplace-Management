/* eslint-disable @next/next/no-img-element */
import {
  baseRangeLabel,
  discountPercent,
  firstTier,
  formatLkr,
  primaryVariant,
  type ProductDto,
} from '@bossone/shared';
import { AddToCart, NotifyButton, WishlistButton } from '../shop-widgets';
import { Icon } from '../ui';
import { AddMoqButton } from './add-moq-button';
import { QuickViewButton } from './quick-view';

const units = (n: number) => `${n} Unit${n === 1 ? '' : 's'}`;

/** MOQ badge: navy pill, white uppercase text. */
function MoqBadge({ moq, uppercase = true }: { moq: number; uppercase?: boolean }) {
  return (
    <span className={`inline-flex h-[19px] items-center rounded-sm bg-navy-deep px-2 text-[11px] font-bold leading-none text-on-navy ${uppercase ? 'uppercase tracking-[0.03em]' : ''}`}>
      MOQ: {uppercase ? units(moq).toUpperCase() : units(moq)}
    </span>
  );
}

function ProductImage({ product, className }: { product: ProductDto; className: string }) {
  const src = product.imageUrls[0];
  return src ? (
    <img src={src} alt={product.name} loading="lazy" decoding="async" className={className} />
  ) : (
    <div className={`${className} flex items-center justify-center bg-surface-container text-outline`}>
      <Icon name="image" className="!text-[36px]" />
    </div>
  );
}

/* ================= Home: Featured Products ================= */

/** "Featured Products" card from the Customer Home design. */
export function FeaturedProductCard({ product }: { product: ProductDto }) {
  const v = primaryVariant(product);
  if (!v || !v.price) return null;
  const tier = firstTier(v);
  return (
    <article className="flex flex-col rounded bg-surface-container-lowest p-4 shadow-card">
      <div className="relative aspect-[260/144] overflow-hidden rounded-sm bg-surface-container-low">
        <ProductImage product={product} className="h-full w-full object-cover" />
        <span className="absolute left-2 top-2"><MoqBadge moq={v.moq} /></span>
        <span className="absolute bottom-2 left-2 inline-flex items-center gap-1.5 rounded-sm bg-surface-container-lowest/95 px-2 py-0.5 text-[11px] font-bold text-on-surface">
          <span className={`h-1.5 w-1.5 rounded-full ${v.inStock ? 'bg-secondary' : 'bg-error'}`} />
          {v.inStock ? `In Stock: ${units(v.available)}` : 'Out of Stock'}
        </span>
      </div>
      <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.03em] text-secondary">{product.brand?.name}</p>
      <h3 className="mt-1 truncate text-[17px] font-semibold leading-6 text-on-surface">{product.name}</h3>
      <p className="truncate text-body-md text-on-surface-variant">{product.summary}</p>
      <div className="mt-2 space-y-0.5 rounded-sm bg-surface-container-low px-1 py-1 text-[12px] leading-[18px]">
        <div className="flex justify-between px-0.5 text-on-surface-variant">
          <span>{baseRangeLabel(v.moq, tier)}:</span>
          <span className="font-bold text-on-surface tabular">{formatLkr(v.price, 'Rs.')}</span>
        </div>
        {tier && (
          <div className="flex justify-between px-0.5 font-bold text-secondary">
            <span>
              {tier.minQty}+ units{tier.label ? ` (${tier.label})` : ''}:
            </span>
            <span className="tabular">{formatLkr(tier.unitPrice, 'Rs.')}</span>
          </div>
        )}
      </div>
      <div className="mt-5 flex items-center gap-2">
        <div className="flex-1">
          {v.inStock ? (
            // Home cards add the MOQ in one tap; the quantity can be changed in the cart.
            <AddMoqButton variant={v} name={product.name} />
          ) : (
            <NotifyButton productId={product.id} productName={product.name} label="Notify When Restocked" />
          )}
        </div>
        <QuickViewButton product={product} />
      </div>
    </article>
  );
}

/* ================= Product listing (category / search) ================= */

/** Card from the "Product Listing Desktop" design. */
export function ListingProductCard({ product }: { product: ProductDto }) {
  const v = primaryVariant(product);
  if (!v || !v.price) return null;
  const tier = firstTier(v);
  const out = !v.inStock;
  return (
    <article className="flex flex-col rounded-lg bg-surface-container-lowest p-4 shadow-card">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-h-[19px] flex-wrap gap-1.5">
          {out ? (
            <span className="inline-flex h-[19px] items-center rounded-sm bg-outline px-2 text-[11px] font-bold uppercase tracking-[0.03em] text-on-navy">Out of Stock</span>
          ) : (
            <MoqBadge moq={v.moq} />
          )}
          {v.packLabel && (
            <span className={`inline-flex h-[19px] items-center rounded-sm px-2 text-[12px] font-semibold ${out ? 'bg-surface-container text-on-surface-variant' : 'bg-secondary-fixed text-on-secondary-fixed-variant'}`}>
              {v.packLabel}
            </span>
          )}
        </div>
        <WishlistButton productId={product.id} productName={product.name} className="-mr-1 -mt-1 bg-surface-container-low" />
      </div>

      <div className="relative mt-3 flex aspect-[254/190] items-center justify-center overflow-hidden rounded bg-surface-container-low p-3">
        <ProductImage product={product} className={`h-full w-full rounded-sm object-cover ${out ? 'opacity-90' : ''}`} />
        <span className={`absolute bottom-2 left-2 inline-flex items-center gap-1.5 rounded-sm px-2 py-0.5 text-[12px] font-semibold ${out ? 'bg-navy-deep text-on-navy' : 'bg-surface-container-lowest text-success'}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${out ? 'bg-error' : 'bg-success-dot'}`} />
          {out ? v.restockNote ?? 'Restock date to be confirmed' : 'In Stock • Ready'}
        </span>
      </div>

      <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.03em] text-secondary">{product.brand?.name}</p>
      <h3 className="mt-1 line-clamp-2 min-h-[48px] text-[17px] font-semibold leading-6 text-on-surface">{product.name}</h3>
      <p className="mt-1 truncate text-body-md text-on-surface-variant">{product.summary}</p>

      <div className="mt-2 flex items-center justify-between rounded bg-surface-container-low px-2 py-1.5 text-[12px] leading-4">
        <span className="text-on-surface-variant">
          {tier ? 'Unit:' : 'Standard:'} <b className="font-semibold text-on-surface tabular">{formatLkr(v.price)}</b>
        </span>
        {tier ? (
          <span className="font-semibold text-secondary">
            {tier.label ?? `Tier 1: ${tier.minQty}+`} ({discountPercent(v.price, tier.unitPrice)}% Off)
          </span>
        ) : (
          out && <span className="italic text-on-surface-variant">Import in Transit</span>
        )}
      </div>

      <div className="mt-auto pt-5">
        <div className="flex items-end justify-between">
          <span className="text-[12px] font-semibold text-on-surface-variant">Salon Price (Ex-VAT)</span>
          {out ? (
            <span className="text-[12px] font-semibold text-error">Zero Available</span>
          ) : (
            product.dispatchNote && (
              <span className="flex items-center gap-1 text-[12px] font-semibold text-on-surface-variant">
                <Icon name="bolt" className="!text-[15px]" /> {product.dispatchNote}
              </span>
            )
          )}
        </div>
        <p className={`text-[24px] font-bold leading-8 tabular [font-family:var(--font-display)] ${out ? 'text-outline' : 'text-primary'}`}>{formatLkr(v.price)}</p>
        <div className="mt-2">
          {out ? <NotifyButton productId={product.id} productName={product.name} label="Notify When Restocked" /> : <AddToCart variant={v} productName={product.name} />}
        </div>
      </div>
    </article>
  );
}

/* ================= Brand store ================= */

/** Card from the "Veloce Milano Brand Store" design. */
export function StoreProductCard({ product }: { product: ProductDto }) {
  const v = primaryVariant(product);
  if (!v || !v.price) return null;
  const tier = firstTier(v);
  const out = !v.inStock;
  const isPack = tier?.label?.toLowerCase().includes('pack');
  return (
    <article className="flex flex-col overflow-hidden rounded-lg bg-surface-container-lowest shadow-card">
      <div className="relative aspect-square overflow-hidden bg-surface-container-low">
        <ProductImage product={product} className={`h-full w-full object-cover ${out ? 'grayscale' : ''}`} />
        <div className="absolute left-2 top-2 flex flex-col items-start gap-1">
          {out ? (
            <>
              <span className="inline-flex items-center gap-1 rounded-sm bg-error px-2 py-0.5 text-[10px] font-bold uppercase text-on-error"><Icon name="block" className="!text-[12px]" /> Out of Stock</span>
              {v.restockNote && <span className="rounded-sm bg-surface-container-lowest/95 px-2 py-0.5 text-[10px] font-medium text-on-surface-variant">{v.restockNote}</span>}
            </>
          ) : (
            <>
              <span className="inline-flex items-center gap-1 rounded-sm bg-surface-container-lowest px-2 py-0.5 text-[10px] font-bold uppercase text-on-surface"><span className="h-1.5 w-1.5 rounded-full bg-success-dot" /> In Stock</span>
              <MoqBadge moq={v.moq} uppercase={false} />
            </>
          )}
        </div>
        <WishlistButton productId={product.id} productName={product.name} className="absolute right-2 top-2 bg-surface-container-lowest/95 shadow-card" />
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-[0.03em] text-secondary">{product.brand?.name}</span>
          {product.typeLabel && <span className="rounded-sm bg-surface-container px-1.5 py-0.5 text-[11px] text-on-surface-variant">{product.typeLabel}</span>}
        </div>
        <h3 className={`mt-1 line-clamp-2 min-h-[44px] text-[17px] font-semibold leading-[22px] ${out ? 'text-on-surface-variant' : 'text-on-surface'}`}>{product.name}</h3>

        <div className="mt-2 rounded bg-surface-container-low p-2">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-[12px] font-semibold text-on-surface-variant">{out ? 'Sample Tier:' : isPack ? 'Wholesale:' : 'Sample:'}</span>
            <span className={`text-[20px] font-bold leading-7 tabular [font-family:var(--font-display)] ${out ? 'text-outline line-through' : 'text-primary'}`}>{formatLkr(v.price)}</span>
          </div>
          {out ? (
            <div className="mt-1 flex justify-between rounded-sm bg-error-container/60 px-1.5 py-1 text-[11px]">
              <span className="text-on-error-container">Current Inventory</span>
              <span className="font-bold text-on-error-container">0 Units in Transit</span>
            </div>
          ) : (
            tier && (
              <div className="mt-1 flex justify-between rounded-sm bg-navy-deep px-1.5 py-1 text-[11px]">
                <span className="text-secondary-fixed-dim">
                  {tier.label ?? 'Volume Tier'} ({tier.minQty}+ Units)
                </span>
                <span className="font-bold text-secondary-container tabular">{formatLkr(tier.unitPrice)} / unit</span>
              </div>
            )
          )}
        </div>

        <div className="mt-auto pt-6">
          {out ? <NotifyButton productId={product.id} productName={product.name} label="Notify When Available" /> : <AddToCart variant={v} productName={product.name} compact />}
        </div>
      </div>
    </article>
  );
}
