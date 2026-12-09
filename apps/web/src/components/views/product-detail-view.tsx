'use client';
/* eslint-disable @next/next/no-img-element */
import {
  discountPercent,
  formatLkr,
  lineTotal,
  primaryVariant,
  quantityProblem,
  sortedTiers,
  unitPriceFor,
  type ProductDto,
} from '@bossone/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useT } from '@/i18n/provider';
import type { TKey } from '@/i18n/translate';
import { SUPPORT, telHref } from '@/lib/support';
import { isPack, minimumOrderLabel, moqLabel, priceBasisLabel, stockLabel, tierFromLabel, qtyRules, canOrderNow, stepLabel } from '@/lib/wholesale';
import { useShop } from '../shop-context';
import { NotifyButton, QtyStepper, WishlistButton } from '../shop-widgets';
import { Portal, useOverlay } from '../overlay';
import { Icon } from '../ui';
import { Breadcrumbs } from './page-states';
import { CompareButton } from '../compare';

type Tab = 'about' | 'pricing' | 'specs' | 'delivery';
const TABS: { value: Tab; key: TKey }[] = [
  { value: 'about', key: 'product.tabAbout' },
  { value: 'pricing', key: 'product.volumePricing' },
  { value: 'specs', key: 'product.specifications' },
  { value: 'delivery', key: 'product.tabDelivery' },
];

/**
 * H02 - Product details. Guests can see everything; adding to cart or saving sends them to sign in
 * and back here. The quantity starts at the MOQ, never goes below it or above the stock, and the
 * price always matches the volume tier for that quantity.
 */
export function ProductDetailView({ product, related }: { product: ProductDto; related: ProductDto[] }) {
  const { t } = useT();
  const router = useRouter();
  const { addToCart, isCustomer } = useShop();
  const sellable = product.variants.filter((v) => v.price !== null);
  const [variantId, setVariantId] = useState(primaryVariant(product)?.id ?? null);
  const v = sellable.find((x) => x.id === variantId) ?? sellable[0] ?? null;
  const [qty, setQty] = useState(v ? qtyRules(v).min : 1);
  const [photo, setPhoto] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cartAdded, setCartAdded] = useState(false);
  const [tab, setTab] = useState<Tab>('about');

  if (!v || !v.price) {
    return <p className="mx-auto max-w-[1280px] px-4 py-16 text-center text-body-lg text-on-surface-variant">{t('product.notFound')}</p>;
  }

  const tiers = sortedTiers(v.tiers);
  const unit = unitPriceFor(v.price, tiers, qty);
  const total = lineTotal(v.price, tiers, qty);
  const problem = quantityProblem(qty, v.moq, v.available, v.orderIncrement)
    ? qty > v.available
      ? stockLabel(t, v)
      : qty < v.moq
        ? minimumOrderLabel(t, v)
        : (stepLabel(t, v) ?? minimumOrderLabel(t, v))
    : null;
  const pack = isPack(v);
  const images = product.imageUrls.length ? product.imageUrls : [null];
  const bestTier = tiers[0] ?? null;
  const nextTier = tiers.find((tier) => tier.minQty > qty) ?? null;
  const canBuy = canOrderNow(v);

  const chooseVariant = (id: string) => {
    const next = sellable.find((x) => x.id === id);
    setVariantId(id);
    if (next) setQty(qtyRules(next).min);
  };

  return (
    <div className="mx-auto max-w-[1280px] px-4 pb-6 pt-6 md:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Breadcrumbs
          separator=">"
          items={[
            isCustomer ? { label: t('nav.myPicks'), href: '/' } : { label: t('product.breadcrumbProducts'), href: '/products' },
            ...(product.category ? [{ label: product.category.name, href: `/categories/${product.category.slug}` }] : []),
            { label: product.name },
          ]}
        />
        <button
          type="button"
          onClick={() => (window.history.length > 1 ? router.back() : router.push(isCustomer ? '/' : '/products'))}
          className="inline-flex items-center gap-1.5 rounded-xl bg-brand-blue-soft px-3 py-1.5 text-label-lg text-brand-blue hover:brightness-95"
        >
          <Icon name="arrow_back" className="!text-[18px]" /> {t('common.back')}
        </button>
      </div>

      {/* Phones: gallery, buy box, then delivery perks. Desktop: gallery and perks left, buy box right. */}
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 sm:mt-6 sm:gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-8">
        {/* Gallery */}
        <section aria-label={t('product.gallery')} className="lg:col-start-1 lg:row-start-1">
          <div className="glass-card relative overflow-hidden rounded-[24px] p-3 sm:rounded-[28px] sm:p-4">
            <div className="flex flex-wrap items-center gap-2">
              {product.typeLabel && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-blue-soft px-3 py-1 text-label-md text-brand-blue">
                  <Icon name="verified_user" className="!text-[15px]" /> {product.typeLabel}
                </span>
              )}
              {v.packLabel && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-gold/20 px-3 py-1 text-label-md text-on-surface">
                  <span className="h-2 w-2 rounded-full bg-gold" /> {v.packLabel}
                </span>
              )}
              <button
                type="button"
                onClick={() => setZoom(true)}
                className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-container-lowest px-3 py-1 text-label-md text-on-surface hover:border-brand-blue/40"
              >
                <Icon name="zoom_in" className="!text-[16px]" /> {t('product.zoom')}
              </button>
            </div>
            <div className="group relative mt-4 aspect-[4/3] overflow-hidden rounded-2xl bg-brand-blue-soft/50">
              {images[photo] ? (
                <img src={images[photo]!} alt={product.name} className="h-full w-full object-contain transition-transform duration-700 group-hover:scale-[1.04]" />
              ) : (
                <span className="flex h-full items-center justify-center text-outline"><Icon name="image" className="!text-[64px]" /></span>
              )}
              <span className="absolute bottom-3 left-3 rounded-lg bg-surface-container-lowest/95 px-2.5 py-1 text-label-md text-brand-blue">{moqLabel(t, v)}</span>
              <WishlistButton productId={product.id} productName={product.name} className="absolute right-3 top-3 h-11 w-11 bg-surface-container-lowest/95 shadow-card" />
              <CompareButton item={{ id: product.id, name: product.name, image: images[0] ?? null }} className="absolute right-3 top-16 h-11 w-11 bg-surface-container-lowest/95 shadow-card" />
              {images.length > 1 && (
                <>
                  <button type="button" aria-label={t('common.previous')} onClick={() => setPhoto((current) => (current - 1 + images.length) % images.length)} className="btn-press absolute left-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-border/70 bg-surface-container-lowest/95 text-on-surface shadow-card transition-transform hover:scale-105">
                    <Icon name="arrow_back" />
                  </button>
                  <button type="button" aria-label={t('common.next')} onClick={() => setPhoto((current) => (current + 1) % images.length)} className="btn-press absolute right-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-border/70 bg-surface-container-lowest/95 text-on-surface shadow-card transition-transform hover:scale-105">
                    <Icon name="arrow_forward" />
                  </button>
                  <span className="absolute bottom-3 right-3 rounded-full bg-surface-container-lowest/90 px-2.5 py-1 text-label-sm text-on-surface" aria-live="polite">{photo + 1} / {images.length}</span>
                </>
              )}
            </div>
            <p className="mt-3 flex items-center gap-1.5 text-label-md text-on-surface-variant">
              <Icon name="qr_code_2" className="!text-[16px]" /> {t('product.sku')}: <span className="font-semibold text-on-surface">{v.sku}</span>
            </p>
          </div>
          {images.length > 1 && (
            <ul className="mt-3 grid grid-cols-4 gap-3">
              {images.map((src, i) => (
                <li key={src ?? i}>
                  <button
                    onClick={() => setPhoto(i)}
                    aria-label={t('product.photo', { n: i + 1 })}
                    aria-current={i === photo}
                    className={`aspect-[4/3] w-full overflow-hidden rounded-xl border-2 bg-surface-container-lowest transition ${i === photo ? 'border-brand-blue' : 'border-transparent opacity-70 hover:opacity-100'}`}
                  >
                    {src && <img src={src} alt="" className="h-full w-full object-cover" />}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Buy box */}
        <section className="glass-card h-fit rounded-[24px] p-4 sm:rounded-[28px] sm:p-5 md:p-6 lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {product.brand ? (
              <Link href={`/brands/${product.brand.slug}`} className="inline-flex items-center gap-1.5 text-label-md uppercase tracking-[0.08em] text-brand-blue hover:underline">
                {product.brand.name} <Icon name="verified" filled className="!text-[16px]" />
              </Link>
            ) : (
              <span className="text-label-md uppercase tracking-[0.08em] text-on-surface-variant">{product.typeLabel}</span>
            )}
            <span className="rounded-full bg-surface-container px-2.5 py-0.5 text-label-sm text-on-surface-variant">{t('product.sku')}: {v.sku}</span>
          </div>
          <h1 className="mt-2 font-display text-[24px] font-bold leading-tight text-on-surface sm:mt-3 sm:text-[28px] md:text-[34px]">{product.name}</h1>
          {product.category && (
            <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-brand-blue-soft px-3 py-1 text-label-md text-brand-blue">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-blue" /> {product.category.name}
              {product.typeLabel && ` · ${product.typeLabel}`}
            </span>
          )}
          {product.summary && <p className="mt-3 text-body-lg text-on-surface-variant">{product.summary}</p>}

          <div className="mt-5 rounded-2xl bg-brand-blue-soft/70 p-4 dark:bg-surface-container">
            <p className="flex flex-wrap items-baseline gap-2">
              <span className="font-display text-[28px] font-bold leading-none text-brand-blue tabular sm:text-[34px]">{formatLkr(unit)}</span>
              <span className="text-label-md uppercase text-on-surface-variant">{priceBasisLabel(t, v)} · {t('product.wholesaleOnly')}</span>
            </p>
            {bestTier && (
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-gold/25 px-2.5 py-1 text-label-md text-on-surface">
                <Icon name="sell" className="!text-[15px]" />
                {t('product.tierHint', { pct: discountPercent(v.price, bestTier.unitPrice), qty: bestTier.minQty })}
              </p>
            )}
            <p className={`mt-2 flex items-center gap-1.5 text-label-md ${v.inStock ? 'text-success' : 'text-error'}`}>
              <span className={`h-2 w-2 rounded-full ${v.inStock ? 'bg-success' : 'bg-error'}`} /> {stockLabel(t, v)}
            </p>
          </div>

          {sellable.length > 1 && (
            <div className="mt-5">
              <div className="flex items-center justify-between">
                <p className="text-label-lg text-on-surface">{t('product.chooseSize')}</p>
                <span className="text-label-sm text-on-surface-variant">{t('product.formats', { count: sellable.length })}</span>
              </div>
              <div role="radiogroup" aria-label={t('product.size')} className="mt-2 space-y-2">
                {sellable.map((x) => {
                  const on = x.id === v.id;
                  return (
                    <button
                      key={x.id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => chooseVariant(x.id)}
                      className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition ${on ? 'border-brand-blue bg-brand-blue-soft' : 'border-border hover:border-brand-blue/40'}`}
                    >
                      <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${on ? 'border-brand-blue bg-brand-blue text-on-brand-blue' : 'border-outline'}`}>
                        {on && <Icon name="check" className="!text-[13px]" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-label-lg text-on-surface">{x.packLabel ?? x.name}</span>
                        <span className="block text-body-sm text-on-surface-variant">{stockLabel(t, x)}</span>
                      </span>
                      <span className="text-right">
                        <span className="block text-label-lg text-brand-blue tabular">{formatLkr(x.price)}</span>
                        <span className="block text-label-sm text-on-surface-variant">{moqLabel(t, x)}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {canBuy ? (
            <div className="mt-5 rounded-2xl border border-border p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-label-lg text-on-surface">{t('product.quantityTitle')}</p>
                  <p className="text-body-sm text-on-surface-variant">{[minimumOrderLabel(t, v), stepLabel(t, v)].filter(Boolean).join(' · ')}</p>
                </div>
                <QtyStepper value={qty} onChange={setQty} {...qtyRules(v)} size="lg" />
              </div>
              {nextTier && (
                <p className="mt-3 flex items-start gap-2 rounded-xl bg-gold/15 px-3 py-2 text-body-sm text-on-surface">
                  <Icon name="star" filled className="mt-0.5 !text-[16px] text-gold" />
                  {t('product.nextTier', { qty: nextTier.minQty, price: formatLkr(nextTier.unitPrice) })}
                </p>
              )}
              <div className="mt-3 flex items-center justify-between">
                <span className="text-body-md text-on-surface-variant">{pack ? t('product.lineTotalPacks', { qty }) : t('product.lineTotal', { qty })}</span>
                <span className="font-display text-[24px] font-bold text-brand-blue tabular">{formatLkr(total)}</span>
              </div>
              {problem && <p className="mt-2 text-body-sm text-error">{problem}</p>}
            </div>
          ) : (
            <div className="mt-5">
              {v.restockNote && <p className="mb-2 text-body-md text-on-surface-variant">{t('product.restock')}: {v.restockNote}</p>}
              <NotifyButton productId={product.id} productName={product.name} />
            </div>
          )}

          {canBuy && (
            <button
              disabled={busy || !!problem}
              onClick={async () => {
                setBusy(true);
                try {
                  const added = await addToCart(v.id, qty, product.name);
                  if (added) {
                    setCartAdded(true);
                    window.setTimeout(() => setCartAdded(false), 1300);
                  }
                } finally {
                  setBusy(false);
                }
              }}
              className="btn-press mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-brand-blue text-title-md text-on-brand-blue shadow-[0_14px_28px_-14px_rgb(23_86_169/0.95)] hover:brightness-110 disabled:opacity-60"
            >
              <Icon name={busy ? 'progress_activity' : cartAdded ? 'check_circle' : 'add_shopping_cart'} className={busy ? 'animate-spin' : cartAdded ? 'scale-110' : ''} />
              {cartAdded ? t('shop.added', { qty, name: product.name }) : t('product.addToCartTotal', { total: formatLkr(total) })}
            </button>
          )}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <SaveButton productId={product.id} productName={product.name} />
            <ShareButton name={product.name} />
          </div>
        </section>

        {/* Delivery perks */}
        <ul className="grid [&>*]:min-w-0 grid-cols-3 gap-2 sm:gap-3 lg:col-start-1 lg:row-start-2 lg:self-start">
          {(
            [
              ['local_shipping', 'product.perkDeliveryTitle', 'product.perkDeliveryText'],
              ['receipt_long', 'product.perkInvoiceTitle', 'product.perkInvoiceText'],
              ['verified', 'product.perkGenuineTitle', 'product.perkGenuineText'],
            ] as [string, TKey, TKey][]
          ).map(([icon, title, text]) => (
            <li key={icon} className="glass-card flex flex-col items-center gap-1.5 rounded-2xl p-2.5 text-center sm:flex-row sm:items-start sm:gap-3 sm:p-3.5 sm:text-left">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-blue-soft text-brand-blue">
                <Icon name={icon} className="!text-[18px]" />
              </span>
              <span>
                <span className="block text-[12px] font-semibold leading-tight text-on-surface sm:text-label-lg">{t(title)}</span>
                <span className="hidden text-body-sm text-on-surface-variant sm:block">{t(text)}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>

      {/* Tabs */}
      <section className="glass-card mt-6 rounded-[24px] p-4 sm:mt-10 sm:rounded-[28px] sm:p-5 md:p-8">
        <div role="tablist" aria-label={t('product.details')} className="flex flex-wrap gap-2">
          {TABS.map((item) => (
            <button
              key={item.value}
              role="tab"
              aria-selected={tab === item.value}
              onClick={() => setTab(item.value)}
              className={`rounded-xl px-4 py-2.5 text-label-lg transition ${tab === item.value ? 'bg-brand-blue text-on-brand-blue' : 'bg-surface-container text-on-surface hover:bg-surface-container-high'}`}
            >
              {t(item.key)}
            </button>
          ))}
        </div>
        <div role="tabpanel" className="tab-fade mt-6" key={tab}>
          {tab === 'about' && (
            <div className="max-w-3xl">
              <h2 className="font-display text-headline-sm text-on-surface">{product.name}</h2>
              <p className="mt-3 whitespace-pre-line text-body-lg text-on-surface-variant">{product.description ?? product.summary ?? t('product.noDescription')}</p>
            </div>
          )}
          {tab === 'pricing' && (
            <div className="max-w-2xl">
              <p className="text-body-md text-on-surface-variant">{pack ? t('product.basisPack', { pack: v.packLabel ?? '' }) : t('product.basisUnit')}</p>
              <table className="mt-4 w-full text-body-md">
                <tbody>
                  <tr className={`border-b border-border ${unit === Number(v.price) ? 'font-semibold text-brand-blue' : 'text-on-surface'}`}>
                    <td className="py-2.5">{tierFromLabel(t, v, qtyRules(v).min)}</td>
                    <td className="py-2.5 text-right tabular">{formatLkr(v.price)}</td>
                    <td />
                  </tr>
                  {tiers.map((tier) => {
                    const active = qty >= tier.minQty && unit === Number(tier.unitPrice);
                    return (
                      <tr key={tier.minQty} className={`border-b border-border last:border-0 ${active ? 'font-semibold text-brand-blue' : 'text-on-surface'}`}>
                        <td className="py-2.5">
                          {tierFromLabel(t, v, tier.minQty)}
                          {tier.label && <span className="ml-2 text-body-sm text-on-surface-variant">{tier.label}</span>}
                        </td>
                        <td className="py-2.5 text-right tabular">{formatLkr(tier.unitPrice)}</td>
                        <td className="py-2.5 pl-3 text-right text-body-sm text-success">{t('product.tierOff', { pct: discountPercent(v.price!, tier.unitPrice) })}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {tab === 'specs' && (
            <dl className="grid max-w-3xl gap-x-8 sm:grid-cols-2">
              {(
                [
                  [t('product.brand'), product.brand?.name],
                  [t('product.category'), product.category?.name],
                  [t('product.sku'), v.sku],
                  [pack ? t('product.packSize') : t('product.size'), v.packLabel],
                  [t('product.moqLabel'), minimumOrderLabel(t, v)],
                  [t('product.stepLabel'), stepLabel(t, v)],
                  [t('product.dispatch'), product.dispatchNote],
                  ...Object.entries(v.attributes ?? {}),
                ] as [string, string | null | undefined][]
              )
                .filter(([, value]) => !!value)
                .map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-4 border-b border-border py-3">
                    <dt className="text-on-surface-variant">{label}</dt>
                    <dd className="text-right font-medium text-on-surface">{value}</dd>
                  </div>
                ))}
            </dl>
          )}
          {tab === 'delivery' && (
            <ul className="max-w-3xl space-y-3 text-body-lg text-on-surface-variant">
              {(['product.deliveryInfo1', 'product.deliveryInfo2', 'product.deliveryInfo3'] as TKey[]).map((key) => (
                <li key={key} className="flex gap-3">
                  <Icon name="check_circle" className="mt-1 shrink-0 text-brand-blue" /> {t(key)}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {related.length > 0 && (
        <section className="mt-8 sm:mt-12">
          <p className="text-label-md uppercase tracking-[0.1em] text-brand-blue">{t('product.relatedEyebrow')}</p>
          <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
            <h2 className="font-display text-[24px] font-bold text-on-surface sm:text-[30px]">{t('product.related')}</h2>
            {product.category && (
              <Link href={`/categories/${product.category.slug}`} className="inline-flex items-center gap-1 text-label-lg text-brand-blue hover:underline">
                {t('product.browseCategory', { name: product.category.name })} <Icon name="arrow_forward" className="!text-[18px]" />
              </Link>
            )}
          </div>
          {/* Phones: a swipeable row instead of four full-height cards. */}
          <div className="snap-row no-scrollbar -mx-4 mt-4 flex gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:mt-6 sm:grid sm:grid-cols-2 sm:gap-5 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4">
            {related.slice(0, 4).map((p) => (
              <div key={p.id} className="w-[64%] shrink-0 sm:w-auto">
                <QuickAddCard product={p} />
              </div>
            ))}
          </div>
        </section>
      )}

      <HelpStrip />

      {zoom && images[photo] && <ImageViewer src={images[photo]!} alt={product.name} onClose={() => setZoom(false)} />}
    </div>
  );
}

function SaveButton({ productId, productName }: { productId: string; productName: string }) {
  const { t } = useT();
  const { wishlistIds, toggleWishlist } = useShop();
  const saved = wishlistIds.has(productId);
  return (
    <button
      type="button"
      onClick={() => toggleWishlist(productId, productName)}
      aria-pressed={saved}
      className="flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-blue-soft text-label-lg text-brand-blue hover:brightness-95 dark:bg-surface-container"
    >
      <Icon name="favorite" filled={saved} className={`!text-[18px] ${saved ? 'text-error' : ''}`} />
      {saved ? t('product.saved') : t('product.saveForLater')}
    </button>
  );
}

function ShareButton({ name }: { name: string }) {
  const { t } = useT();
  const { toast } = useShop();
  return (
    <button
      type="button"
      onClick={async () => {
        const url = window.location.href;
        try {
          if (navigator.share) await navigator.share({ title: name, url });
          else {
            await navigator.clipboard.writeText(url);
            toast(t('product.linkCopied'), 'info');
          }
        } catch {
          // share sheet closed
        }
      }}
      className="flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-blue-soft text-label-lg text-brand-blue hover:brightness-95 dark:bg-surface-container"
    >
      <Icon name="share" className="!text-[18px]" /> {t('product.share')}
    </button>
  );
}

/** "More products you may need" card with one-tap add at the minimum order. */
export function QuickAddCard({ product }: { product: ProductDto }) {
  const { t } = useT();
  const { addToCart } = useShop();
  const [busy, setBusy] = useState(false);
  const v = primaryVariant(product);
  return (
    <article className="glass-card flex h-full flex-col rounded-[22px] p-3">
      <Link href={`/products/${product.id}`} className="relative block aspect-[4/3] overflow-hidden rounded-2xl bg-brand-blue-soft/50">
        {product.imageUrls[0] && <img src={product.imageUrls[0]} alt="" loading="lazy" className="h-full w-full object-cover" />}
        <span className="absolute left-2 top-2 rounded-full bg-surface-container-lowest/95 px-2.5 py-0.5 text-label-sm text-brand-blue">
          {product.brand?.name ?? product.typeLabel}
        </span>
      </Link>
      <p className="mt-3 text-label-sm text-on-surface-variant">{product.typeLabel}</p>
      <Link href={`/products/${product.id}`} className="line-clamp-2 text-title-sm text-on-surface hover:text-brand-blue">
        {product.name}
      </Link>
      <div className="mt-auto flex items-end justify-between gap-2 pt-3">
        <div>
          <p className="font-display text-title-lg font-bold text-brand-blue tabular">{v?.price ? formatLkr(v.price) : '-'}</p>
          {v && <p className="text-label-sm text-on-surface-variant">{v.inStock ? moqLabel(t, v) : t('product.outOfStock')}</p>}
        </div>
        {v && canOrderNow(v) && (
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await addToCart(v.id, qtyRules(v).min, product.name);
              setBusy(false);
            }}
            className="btn-press rounded-xl bg-brand-blue-soft px-3 py-2 text-label-md text-brand-blue hover:bg-brand-blue hover:text-on-brand-blue disabled:opacity-60 dark:bg-surface-container"
          >
            {busy ? '…' : t('product.quickAdd')}
          </button>
        )}
      </div>
    </article>
  );
}

/** "Need help?" strip with call / email buttons from the support settings. */
export function HelpStrip() {
  const { t } = useT();
  return (
    <section className="glass-card mt-12 flex flex-col gap-4 rounded-[24px] p-5 md:flex-row md:items-center md:justify-between md:p-6">
      <div className="flex items-start gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-blue text-on-brand-blue">
          <Icon name="support_agent" />
        </span>
        <div>
          <p className="text-title-md text-on-surface">{t('help.stripTitle')}</p>
          <p className="text-body-md text-on-surface-variant">
            {SUPPORT.email || SUPPORT.phone ? t('help.stripText') : t('help.stripTextDesk')}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {SUPPORT.phone && (
          <a href={telHref(SUPPORT.phone)} className="inline-flex h-11 items-center gap-2 rounded-xl border border-border bg-surface-container-lowest px-4 text-label-lg text-on-surface">
            <Icon name="call" className="!text-[18px]" /> {t('help.call')}
          </a>
        )}
        {SUPPORT.email ? (
          <a href={`mailto:${SUPPORT.email}`} className="btn-press inline-flex h-11 items-center gap-2 rounded-xl bg-brand-blue px-4 text-label-lg text-on-brand-blue">
            <Icon name="mail" className="!text-[18px]" /> {t('help.email')}
          </a>
        ) : (
          <Link href="/help-desk" className="btn-press inline-flex h-11 items-center gap-2 rounded-xl bg-brand-blue px-4 text-label-lg text-on-brand-blue">
            <Icon name="support_agent" className="!text-[18px]" /> {t('nav.customerHelp')}
          </Link>
        )}
      </div>
    </section>
  );
}

/** Full-screen photo. Closes with the X button, Escape or a click anywhere. */
function ImageViewer({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  const { t } = useT();
  useOverlay(true, onClose);
  return (
    <Portal>
      <div role="dialog" aria-modal="true" aria-label={alt} className="overlay-in fixed inset-0 z-[90] flex items-center justify-center bg-[#0b1a33]/85 p-4" onClick={onClose}>
        <img src={src} alt={alt} className="modal-in max-h-[90vh] max-w-full rounded-2xl bg-white object-contain shadow-raised" />
        <button
          type="button"
          onClick={onClose}
          aria-label={t('common.close')}
          className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#0b1a33] shadow-lg transition hover:scale-105"
        >
          <Icon name="close" />
        </button>
      </div>
    </Portal>
  );
}
