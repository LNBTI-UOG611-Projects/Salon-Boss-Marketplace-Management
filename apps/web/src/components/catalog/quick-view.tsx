'use client';

/* eslint-disable @next/next/no-img-element */
import { baseRangeLabel, formatLkr, primaryVariant, sortedTiers, type ProductDto } from '@bossone/shared';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AddToCart, NotifyButton, WishlistButton } from '../shop-widgets';
import { Icon } from '../ui';

/** Eye button on product cards: opens a quick view with all volume tiers. */
export function QuickViewButton({ product }: { product: ProductDto }) {
  const [open, setOpen] = useState(false);
  const v = primaryVariant(product);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Quick view: ${product.name}`}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-sm bg-surface-container-low text-on-surface hover:bg-surface-container"
      >
        <Icon name="visibility" className="!text-[19px]" />
      </button>
      {open && v && v.price && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <button aria-label="Close" className="absolute inset-0 bg-navy-deep/50" onClick={() => setOpen(false)} />
          <div role="dialog" aria-modal aria-label={product.name} className="relative grid w-full max-w-3xl overflow-hidden rounded-lg bg-surface-container-lowest shadow-raised md:grid-cols-2">
            <div className="bg-surface-container-low">
              {product.imageUrls[0] && <img src={product.imageUrls[0]} alt={product.name} className="h-full max-h-[420px] w-full object-cover" />}
            </div>
            <div className="flex flex-col p-6">
              <div className="flex items-start justify-between gap-3">
                <p className="text-label-sm uppercase text-secondary">{product.brand?.name}</p>
                <button onClick={() => setOpen(false)} aria-label="Close" className="-mr-2 -mt-2 flex h-9 w-9 items-center justify-center rounded-full hover:bg-surface-container">
                  <Icon name="close" />
                </button>
              </div>
              <h2 className="text-headline-sm text-primary">{product.name}</h2>
              <p className="mt-2 text-body-md text-on-surface-variant">{product.summary}</p>
              <dl className="mt-4 space-y-1 rounded bg-surface-container-low p-3 text-body-md">
                <div className="flex justify-between">
                  <dt className="text-on-surface-variant">{baseRangeLabel(v.moq, sortedTiers(v.tiers)[0] ?? null)}</dt>
                  <dd className="font-semibold tabular">{formatLkr(v.price)}</dd>
                </div>
                {sortedTiers(v.tiers).map((t) => (
                  <div key={t.minQty} className="flex justify-between font-semibold text-secondary">
                    <dt>{t.minQty}+ units{t.label ? ` (${t.label})` : ''}</dt>
                    <dd className="tabular">{formatLkr(t.unitPrice)}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-body-sm text-on-surface-variant">
                MOQ {v.moq} · {v.inStock ? `${v.available} in stock` : v.restockNote ?? 'Out of stock'}
                {v.packLabel ? ` · ${v.packLabel}` : ''}
              </p>
              <div className="mt-auto flex items-center gap-2 pt-6">
                <div className="flex-1">
                  {v.inStock ? <AddToCart variant={v} productName={product.name} /> : <NotifyButton productId={product.id} productName={product.name} label="Notify When Restocked" />}
                </div>
                <WishlistButton productId={product.id} productName={product.name} className="h-9 w-9 bg-surface-container-low" />
              </div>
              {product.brand && (
                <Link href={`/brands/${product.brand.slug}`} className="mt-4 text-label-md text-primary hover:underline">
                  More from {product.brand.name} →
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
