'use client';
import {
  BUY_AGAIN_SORTS,
  formatLkr,
  lineTotal,
  ORDER_RANGES,
  orderVariant,
  suggestedQuantity,
  type BuyAgainDto,
  type BuyAgainGroup,
  type BuyAgainItemDto,
  type BuyAgainSort,
  type OrderRange,
  type PastOrderDto,
  type ReorderResultDto,
} from '@bossone/shared';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '@/i18n/provider';
import type { TKey } from '@/i18n/translate';
import { apiFetch } from '@/lib/api';
import { Breadcrumbs, minOrderLines, ProductThumb, QtyStepper, ShoppingTabs, StockPill, unitKey } from '../account/shopping-bits';
import { PageSkeleton } from '../customer-gate';
import { formatDateTime } from '../orders/order-bits';
import { useDebounced } from '../pager';
import { useShop } from '../shop-context';
import { Icon } from '../ui';
import { CompactSearch } from '../compact-search';
import { ResponsiveFilterSheet } from '../responsive-filter-sheet';
import { FilterChip, LoadFailed, SelectWell } from './orders-view';
import { qtyRules } from '@/lib/wholesale';

const TABS: { value: BuyAgainGroup; key: TKey }[] = [
  { value: 'all', key: 'buyAgain.tabAll' },
  { value: 'recent', key: 'buyAgain.tabRecent' },
  { value: 'frequent', key: 'buyAgain.tabFrequent' },
];

const SORT_KEY: Record<BuyAgainSort, TKey> = {
  recent: 'buyAgain.sortRecent',
  frequent: 'buyAgain.sortFrequent',
  name: 'buyAgain.sortName',
  price_asc: 'buyAgain.sortPriceAsc',
  price_desc: 'buyAgain.sortPriceDesc',
};

const RANGE_KEY: Record<OrderRange, TKey> = {
  '30d': 'history.range30',
  '90d': 'history.range90',
  '365d': 'history.range365',
  all: 'buyAgain.anyTime',
};

type Option = { slug: string; name: string };

/**
 * Buy Again (design H14): every product from delivered orders with when it was last bought, how much
 * and how often. Quantities start from the last order. Below, the latest delivered orders can be
 * reordered in one go.
 */
export function BuyAgainView({ initial = null }: { initial?: BuyAgainDto | null } = {}) {
  const { t, locale } = useT();
  const [group, setGroup] = useState<BuyAgainGroup>('all');
  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim(), 350);
  const [category, setCategory] = useState('');
  const [brand, setBrand] = useState('');
  const [range, setRange] = useState<OrderRange>('all');
  const [sort, setSort] = useState<BuyAgainSort>('recent');
  const [data, setData] = useState<BuyAgainDto | null>(initial);
  const [loading, setLoading] = useState(!initial);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const request = useRef(0);
  const first = useRef(!!initial);
  // Category and brand choices come from everything seen so far, so a filter never hides its own options.
  const seen = useRef({ categories: new Map<string, Option>(), brands: new Map<string, Option>() });

  const query = useMemo(() => {
    const p = new URLSearchParams({ group, range, sort });
    if (q) p.set('q', q);
    if (category) p.set('category', category);
    if (brand) p.set('brand', brand);
    return p.toString();
  }, [group, range, sort, q, category, brand]);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const id = ++request.current;
    setLoading(true);
    apiFetch<BuyAgainDto>(`/account/buy-again?${query}`)
      .then((d) => {
        if (id !== request.current) return;
        setData(d);
        setError(null);
      })
      .catch((e: Error) => id === request.current && setError(e.message))
      .finally(() => id === request.current && setLoading(false));
  }, [query, reload]);

  if (data) {
    for (const i of data.items) {
      if (i.product.category) seen.current.categories.set(i.product.category.slug, i.product.category);
      if (i.product.brand) seen.current.brands.set(i.product.brand.slug, i.product.brand);
    }
  }
  const categories = [...seen.current.categories.values()].sort((a, b) => a.name.localeCompare(b.name));
  const brands = [...seen.current.brands.values()].sort((a, b) => a.name.localeCompare(b.name));

  if (!data) {
    if (error) return <LoadFailed message={error} onRetry={() => setReload((n) => n + 1)} />;
    return <PageSkeleton rows={5} />;
  }

  const filtersOn = !!q || !!category || !!brand || range !== 'all';
  const nothingBought = data.counts.all === 0 && !filtersOn;
  const reset = () => {
    setSearch('');
    setCategory('');
    setBrand('');
    setRange('all');
  };

  return (
    <div className="pb-14">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <Breadcrumbs current={t('buyAgain.title')} />
        <ShoppingTabs />
      </div>

      <header className="mt-5 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="page-title">{t('buyAgain.title')}</h1>
            <span className="chip-in inline-flex items-center gap-1.5 rounded-full bg-brand-blue-soft px-3 py-1 text-[12.5px] font-semibold text-brand-blue">
              <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-brand-blue" />
              {t('buyAgain.summary', { count: data.counts.all })}
            </span>
          </div>
        </div>
        {data.recentOrders.length > 0 && (
          <a href="#previous-orders" className="ghost-btn btn-press inline-flex h-11 items-center gap-2 self-start rounded-xl px-4 text-label-lg lg:self-auto">
            <Icon name="history" className="!text-[19px]" /> {t('buyAgain.viewPrevious')} <Icon name="arrow_downward" className="!text-[17px]" />
          </a>
        )}
      </header>

      {!nothingBought && (
        <section className="mt-4 border-b border-border pb-3" aria-label={t('history.filters')}>
          <div className="flex flex-wrap items-center gap-2">
            <div className="seg-track no-scrollbar flex gap-1 overflow-x-auto rounded-2xl p-1" role="tablist">
              {TABS.map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={group === tab.value}
                  onClick={() => setGroup(tab.value)}
                  className={`seg-btn flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-[13.5px] font-semibold ${group === tab.value ? 'seg-on' : ''}`}
                >
                  {t(tab.key)} <span className="seg-count rounded-full px-1.5 text-[11.5px] tabular">{data.counts[tab.value]}</span>
                </button>
              ))}
            </div>
            <CompactSearch value={search} onChange={setSearch} label={t('buyAgain.search')} placeholder={t('buyAgain.search')} closeLabel={t('common.close')} clearLabel={t('common.clear')} />
            <ResponsiveFilterSheet title={t('shopAll.filters')} activeCount={Number(!!category) + Number(!!brand) + Number(range !== 'all')} reset={reset}>
              <SelectWell icon="category" label={t('regular.allCategories')} value={category} onChange={setCategory}>
                <option value="">{t('regular.allCategories')}</option>
                {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
              </SelectWell>
              <SelectWell icon="sell" label={t('regular.allBrands')} value={brand} onChange={setBrand}>
                <option value="">{t('regular.allBrands')}</option>
                {brands.map((b) => <option key={b.slug} value={b.slug}>{b.name}</option>)}
              </SelectWell>
              <SelectWell icon="calendar_month" label={t('history.rangeLabel')} value={range} onChange={(v) => setRange(v as OrderRange)}>
                {ORDER_RANGES.map((r) => <option key={r} value={r}>{t(RANGE_KEY[r])}</option>)}
              </SelectWell>
            </ResponsiveFilterSheet>
            <SelectWell icon="swap_vert" label={t('buyAgain.sortLabel')} value={sort} onChange={(v) => setSort(v as BuyAgainSort)}>
              {BUY_AGAIN_SORTS.map((s) => <option key={s} value={s}>{t(SORT_KEY[s])}</option>)}
            </SelectWell>
          </div>
          {filtersOn && (
            <div className="mt-3 flex flex-wrap items-center gap-2 px-1 text-[13px]">
              {q && <FilterChip label={t('history.chipSearch', { q })} onRemove={() => setSearch('')} />}
              {category && <FilterChip label={seen.current.categories.get(category)?.name ?? category} onRemove={() => setCategory('')} />}
              {brand && <FilterChip label={seen.current.brands.get(brand)?.name ?? brand} onRemove={() => setBrand('')} />}
              {range !== 'all' && <FilterChip label={t(RANGE_KEY[range])} onRemove={() => setRange('all')} />}
              <button type="button" onClick={reset} className="font-semibold text-brand-blue underline-offset-4 hover:underline">
                {t('regular.resetFilters')}
              </button>
            </div>
          )}
        </section>
      )}

      {error && (
        <p role="alert" className="mt-4 flex items-center gap-2 rounded-xl bg-error-container px-4 py-3 text-body-md text-on-error-container">
          <Icon name="error" /> {error}
          <button type="button" onClick={() => setReload((n) => n + 1)} className="ml-auto font-semibold underline">{t('common.retry')}</button>
        </p>
      )}

      {nothingBought ? (
        <div className="surface-card rise-in mt-6 flex flex-col items-center rounded-3xl px-6 py-14 text-center">
          <span className="float-y flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-blue-soft text-brand-blue">
            <Icon name="replay" className="!text-[32px]" />
          </span>
          <p className="mt-4 text-title-lg text-on-surface">{t('buyAgain.emptyTitle')}</p>
          <p className="mt-1 max-w-md text-body-md text-on-surface-variant">{t('buyAgain.emptyText')}</p>
          <Link href="/products" className="btn-press mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-brand-blue px-5 text-label-lg text-on-brand-blue">
            <Icon name="storefront" className="!text-[18px]" /> {t('nav.shopAll')}
          </Link>
        </div>
      ) : (
        <div className={`transition-opacity duration-200 ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
          <div className="mt-6 hidden grid-cols-[minmax(0,1.7fr)_minmax(220px,1.4fr)_0.8fr_0.9fr_auto_0.8fr_120px] gap-4 rounded-2xl bg-brand-blue-soft/70 px-5 py-3 text-[11.5px] font-bold uppercase tracking-[0.08em] text-on-surface-variant lg:grid" aria-hidden="true">
            <span>{t('buyAgain.colProduct')}</span>
            <span>{t('buyAgain.colHistory')}</span>
            <span>{t('buyAgain.colPrice')}</span>
            <span>{t('regular.colMin')}</span>
            <span className="w-[116px] text-center">{t('regular.colQty')}</span>
            <span>{t('regular.colTotal')}</span>
            <span className="text-right">{t('regular.colAction')}</span>
          </div>
          {data.items.length === 0 ? (
            <div className="surface-card mt-3 flex flex-col items-center rounded-3xl px-6 py-10 text-center">
              <Icon name="search_off" className="!text-[32px] text-outline" />
              <p className="mt-2 text-title-md text-on-surface">{t('buyAgain.noMatch')}</p>
              <button type="button" onClick={() => { reset(); setGroup('all'); }} className="mt-3 font-semibold text-brand-blue hover:underline">{t('regular.resetFilters')}</button>
            </div>
          ) : (
            <ul className="mt-3 grid gap-3">
              {data.items.map((item, i) => <BuyAgainRow key={item.product.id} item={item} index={i} locale={locale} />)}
            </ul>
          )}
        </div>
      )}

      {data.recentOrders.length > 0 && <PreviousOrders orders={data.recentOrders} locale={locale} />}
    </div>
  );
}

/* ---------------- One product ---------------- */

function BuyAgainRow({ item, index, locale }: { item: BuyAgainItemDto; index: number; locale: string }) {
  const { t } = useT();
  const { addToCart, toggleWishlist, wishlistIds } = useShop();
  const p = item.product;
  const v = orderVariant(p);
  const rules = v ? qtyRules(v) : { min: 1, step: 1, max: 1 };
  const [qty, setQty] = useState(() => suggestedQuantity(item.lastQuantity, v?.moq ?? 1, item.available && v ? v.available : undefined, v?.orderIncrement));
  const [adding, setAdding] = useState(false);
  const [min1, min2] = minOrderLines(t, v);
  const total = v?.price ? lineTotal(v.price, v.tiers, qty) : null;
  const saved = wishlistIds.has(p.id);

  async function add() {
    if (!v) return;
    setAdding(true);
    try {
      await addToCart(v.id, qty, p.name);
    } finally {
      setAdding(false);
    }
  }

  return (
    <li
      className={`list-row rise-in grid grid-cols-[64px_minmax(0,1fr)] gap-x-4 gap-y-3 rounded-2xl p-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(220px,1.4fr)_0.8fr_0.9fr_auto_0.8fr_120px] lg:items-center lg:gap-4 lg:px-5 ${item.available ? '' : 'is-off'}`}
      style={{ animationDelay: `${Math.min(index, 10) * 45}ms` }}
    >
      <div className="col-span-2 flex min-w-0 gap-4 lg:col-span-1">
        <ProductThumb product={p} />
        <div className="min-w-0">
          {p.brand && <p className="truncate text-[11.5px] font-bold uppercase tracking-[0.08em] text-on-surface-variant">{p.brand.name}</p>}
          <Link href={`/products/${p.id}`} className="line-clamp-2 text-[15px] font-semibold leading-snug text-on-surface hover:text-brand-blue">{p.name}</Link>
          <p className="mt-0.5 truncate text-[12.5px] text-on-surface-variant">{[v?.packLabel ?? v?.name, `SKU: ${v?.sku ?? p.sku}`].filter(Boolean).join(' • ')}</p>
          <div className="mt-1.5"><StockPill product={p} available={item.available} /></div>
        </div>
      </div>

      {/* Phones: the purchase history in one line instead of a three-row box. */}
      <p className="col-span-2 -mt-1 text-[12.5px] text-on-surface-variant sm:hidden">
        {t('buyAgain.lastPurchased')} <b className="font-semibold text-on-surface">{formatDateTime(item.lastPurchasedAt, locale, false)}</b> · {item.lastQuantity} {t(unitKey(v))} ·{' '}
        <span className="font-semibold text-brand-blue">{item.orderCount === 1 ? t('buyAgain.orderOne') : t('buyAgain.orders', { count: item.orderCount })}</span>
      </p>

      <dl className="history-box col-span-2 hidden gap-1 rounded-xl px-3.5 py-2.5 text-[13px] sm:grid lg:col-span-1">
        <div className="flex justify-between gap-3">
          <dt className="whitespace-nowrap text-on-surface-variant">{t('buyAgain.lastPurchased')}</dt>
          <dd className="whitespace-nowrap font-semibold text-on-surface">{formatDateTime(item.lastPurchasedAt, locale, false)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="whitespace-nowrap text-on-surface-variant">{t('buyAgain.lastQuantity')}</dt>
          <dd className="text-right font-semibold text-on-surface">
            <span className="whitespace-nowrap">{item.lastQuantity} {t(unitKey(v))}</span>
            {item.lastPackLabel ? <span className="font-normal text-on-surface-variant"> · {item.lastPackLabel}</span> : null}
          </dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="font-semibold text-brand-blue">{t('buyAgain.frequency')}</dt>
          <dd className="font-semibold text-brand-blue">{item.orderCount === 1 ? t('buyAgain.orderOne') : t('buyAgain.orders', { count: item.orderCount })}</dd>
        </div>
      </dl>

      <div className="col-span-2 grid [&>*]:min-w-0 grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3 lg:contents">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-on-surface-variant lg:hidden">{t('buyAgain.colPrice')}</p>
          <p className="font-display text-[17px] font-bold text-on-surface tabular sm:text-[19px]">{v?.price ? formatLkr(v.price, 'Rs.') : '—'}</p>
          <p className="text-[12px] text-on-surface-variant">{v?.unitsPerPack ? t('buyAgain.perPack') : t('buyAgain.perUnit')}</p>
        </div>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-on-surface-variant lg:hidden">{t('regular.colMin')}</p>
          <p className="text-[13px] font-semibold text-on-surface">{min1}</p>
          <p className="text-[12px] text-brand-blue">{min2}</p>
        </div>
        <div className="hidden flex-col items-start sm:flex lg:items-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-on-surface-variant lg:hidden">{t('regular.colQty')}</p>
          <QtyStepper
            value={qty}
            min={rules.min}
            step={rules.step}
            max={item.available && v ? rules.max : undefined}
            onChange={setQty}
            disabled={!item.available}
            label={t('regular.qtyLabel', { name: p.name })}
          />
          <span className="mt-0.5 text-[11.5px] text-on-surface-variant">{t(unitKey(v))}</span>
        </div>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-on-surface-variant lg:hidden">{t('regular.colTotal')}</p>
          {item.available && total !== null ? (
            <>
              <p className="text-[15px] font-bold text-on-surface tabular sm:text-[16px]">{formatLkr(total, 'Rs.')}</p>
              <p className="text-[12px] text-on-surface-variant">{t('regular.estTotal')}</p>
            </>
          ) : (
            <p className="text-[13px] font-semibold text-error">{t('regular.currentlyUnavailable')}</p>
          )}
        </div>
      </div>

      <div className="col-span-2 flex items-center justify-end gap-2 lg:col-span-1">
        {/* Phones: quantity and Add side by side at the bottom of the card. */}
        {item.available && (
          <div className="mr-auto sm:hidden">
            <QtyStepper value={qty} min={rules.min} step={rules.step} max={v ? rules.max : undefined} onChange={setQty} label={t('regular.qtyLabel', { name: p.name })} />
          </div>
        )}
        {item.available ? (
          <button
            type="button"
            onClick={add}
            disabled={adding}
            className="btn-press inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-blue px-4 text-[14px] font-semibold text-on-brand-blue disabled:opacity-60 sm:flex-none"
            aria-label={`${t('regular.add')}: ${p.name}`}
          >
            <Icon name={adding ? 'progress_activity' : 'add_shopping_cart'} className={`!text-[19px] ${adding ? 'animate-spin' : ''}`} /> {t('regular.add')}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => toggleWishlist(p.id, p.name)}
            aria-pressed={saved}
            className="ghost-btn btn-press inline-flex h-11 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-[13.5px] font-semibold"
          >
            <Icon name="bookmark" filled={saved} className="!text-[18px]" /> {saved ? t('regular.savedForLater') : t('regular.saveForLater')}
          </button>
        )}
      </div>
    </li>
  );
}

/* ---------------- Previous delivered orders ---------------- */

function PreviousOrders({ orders, locale }: { orders: PastOrderDto[]; locale: string }) {
  const { t } = useT();
  return (
    <section id="previous-orders" className="surface-card rise-in mt-10 scroll-mt-28 rounded-3xl p-5 md:p-7">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <h2 className="flex items-center gap-2 font-display text-[22px] font-bold tracking-[-0.02em] text-on-surface">
            <Icon name="receipt_long" className="text-brand-blue" /> {t('buyAgain.reorderTitle')}
          </h2>
          <p className="mt-1 max-w-[520px] text-[14.5px] text-on-surface-variant">{t('buyAgain.reorderText')}</p>
        </div>
        <span className="self-start rounded-full bg-brand-blue-soft px-3 py-1 text-[12px] font-semibold text-brand-blue">
          {t('buyAgain.recentManifests', { count: orders.length })}
        </span>
      </div>
      <ul className="mt-5 grid gap-3">
        {orders.map((o) => <PastOrderRow key={o.id} order={o} locale={locale} />)}
      </ul>
      <p className="mt-5 flex gap-2 rounded-2xl bg-brand-blue-soft/60 px-4 py-3 text-[13.5px] text-on-surface-variant">
        <Icon name="verified_user" className="!text-[19px] text-brand-blue" />
        <span>
          <strong className="text-on-surface">{t('buyAgain.assuranceTitle')}</strong> {t('buyAgain.assurance')}
        </span>
      </p>
    </section>
  );
}

function PastOrderRow({ order: o, locale }: { order: PastOrderDto; locale: string }) {
  const { t } = useT();
  const { reloadCart, toast, openDrawer } = useShop();
  const [busy, setBusy] = useState(false);

  async function reorder() {
    setBusy(true);
    try {
      const r = await apiFetch<ReorderResultDto>(`/orders/${o.id}/reorder`, { method: 'POST' });
      await reloadCart();
      if (r.added === 0) toast(t('history.reorderNone'), 'error');
      else if (r.skipped.length) toast(t('history.reorderPartial', { count: r.added, names: r.skipped.map((s) => s.name).join(', ') }));
      else toast(t('history.reordered', { count: r.added }), 'success');
      if (r.added > 0) openDrawer('cart');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="past-order flex flex-col gap-4 rounded-2xl p-4 md:flex-row md:items-center">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-8 gap-y-3">
        <div className="flex items-center gap-3">
          <span className="order-ic is-done flex h-11 w-11 shrink-0 items-center justify-center rounded-xl">
            <Icon name="inventory" />
          </span>
          <div>
            <p className="text-[15px] font-bold text-on-surface">{t('buyAgain.order', { number: o.number })}</p>
            <p className="text-[13px] text-on-surface-variant">{t('buyAgain.completed', { date: formatDateTime(o.deliveredAt, locale, false) })}</p>
          </div>
        </div>
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-on-surface-variant">{t('buyAgain.scope')}</p>
          <p className="text-[14px] font-semibold text-on-surface">{t('buyAgain.scopeValue', { items: o.itemCount, units: o.unitCount })}</p>
        </div>
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-on-surface-variant">{t('buyAgain.historicalTotal')}</p>
          <p className="text-[14px] font-semibold text-on-surface tabular">{formatLkr(o.total, 'Rs.')}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link href={`/orders/${o.id}`} className="ghost-btn btn-press inline-flex h-11 items-center gap-1.5 rounded-xl px-4 text-[14px] font-semibold">
          <Icon name="description" className="!text-[18px]" /> {t('buyAgain.viewManifest')}
        </Link>
        <button
          type="button"
          onClick={reorder}
          disabled={busy || o.availableCount === 0}
          className="btn-press inline-flex h-11 items-center gap-1.5 rounded-xl bg-brand-blue px-4 text-[14px] font-semibold text-on-brand-blue disabled:opacity-50"
        >
          <Icon name={busy ? 'progress_activity' : 'replay'} className={`!text-[18px] ${busy ? 'animate-spin' : ''}`} />
          {o.availableCount === 0 ? t('buyAgain.nothingToReorder') : t('buyAgain.reorderAvailable', { count: o.availableCount })}
        </button>
      </div>
    </li>
  );
}
