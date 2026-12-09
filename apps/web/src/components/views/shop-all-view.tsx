'use client';
/* eslint-disable @next/next/no-img-element */
import {
  formatLkr,
  LOW_STOCK_QTY,
  PRODUCT_SORTS,
  type Paginated,
  type ProductDto,
  type ProductFacetsDto,
  type StockFilter,
} from '@bossone/shared';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '@/i18n/provider';
import type { TFunction } from '@/i18n/translate';
import { API_URL } from '@/lib/api';
import { PER_PAGE, shopApiQuery } from '@/lib/shop-query';
import {
  cardPricing,
  isPack,
  minimumOrderLabel,
  priceBasisLabel,
  qtyRules,
  canOrderNow,
} from '@/lib/wholesale';
import { Portal, useOutsidePress, useOverlay } from '../overlay';
import { Pager } from '../pager';
import { useShop } from '../shop-context';
import { NotifyButton, QtyStepper, WishlistButton } from '../shop-widgets';
import { Icon } from '../ui';
import { FilterChip } from './orders-view';
import { CompareButton } from '../compare';
import { CompactSearch } from '../compact-search';

const STOCK_OPTIONS: {
  value: StockFilter | 'all';
  key: 'shopAll.stockAllShort' | 'shopAll.stockIn' | 'shopAll.stockLow' | 'shopAll.stockOut';
}[] = [
  { value: 'all', key: 'shopAll.stockAllShort' },
  { value: 'in', key: 'shopAll.stockIn' },
  { value: 'low', key: 'shopAll.stockLow' },
  { value: 'out', key: 'shopAll.stockOut' },
];
/** Quick price ranges offered in the Price menu (LKR). */
const PRICE_RANGES: [number | null, number | null][] = [
  [null, 1000],
  [1000, 5000],
  [5000, 20000],
  [20000, null],
];

const sortLabel = (t: TFunction, value: string) => t(`catalog.sorts.${value}` as never);
const list = (v: string | null) => (v ? v.split(',').filter(Boolean) : []);

/**
 * Shop All Products (design H15). Every filter sits in one bar above the products:
 * category, brand and price menus, a one-tap stock switch and sorting, with removable chips
 * for what is applied. Filters live in the address bar, so Back and shared links keep them.
 */
export function ShopAllView({
  initialProducts,
  initialFacets,
}: {
  initialProducts: Paginated<ProductDto>;
  initialFacets: ProductFacetsDto;
}) {
  const { t } = useT();
  const pathname = usePathname();
  const params = useSearchParams();
  const [products, setProducts] = useState(initialProducts);
  const [facets, setFacets] = useState(initialFacets);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const request = useRef(0);
  const first = useRef(true);

  const cats = list(params.get('cat'));
  const brands = list(params.get('brand'));
  const stock = (params.get('stock') as StockFilter | null) ?? null;
  const q = params.get('q') ?? '';
  const [searchText, setSearchText] = useState(q);
  const sort = params.get('sort') ?? 'featured';
  const per = Number(params.get('per')) || 12;
  const minP = params.get('min');
  const maxP = params.get('max');

  /** Changes the address without a server round trip (useSearchParams follows it). */
  const setParams = useCallback(
    (next: Record<string, string | null>, keepPage = false) => {
      const p = new URLSearchParams(window.location.search);
      for (const [k, v] of Object.entries(next)) {
        if (v === null || v === '') p.delete(k);
        else p.set(k, v);
      }
      if (!keepPage) p.delete('page');
      const qs = p.toString();
      window.history.replaceState(null, '', qs ? `${pathname}?${qs}` : pathname);
    },
    [pathname],
  );

  useEffect(() => setSearchText(q), [q]);
  useEffect(() => {
    if (searchText.trim() === q) return;
    const timer = window.setTimeout(() => setParams({ q: searchText.trim() || null }), 350);
    return () => window.clearTimeout(timer);
  }, [searchText, q, setParams]);

  const toggle = (key: 'cat' | 'brand', slug: string) => {
    const current = list(new URLSearchParams(window.location.search).get(key));
    const next = current.includes(slug) ? current.filter((s) => s !== slug) : [...current, slug];
    setParams({ [key]: next.join(',') || null });
  };

  const apiQuery = useMemo(() => shopApiQuery(params), [params]);

  useEffect(() => {
    if (first.current) {
      first.current = false; // the server already sent this page
      return;
    }
    const id = ++request.current;
    setLoading(true);
    const facetQuery = new URLSearchParams(apiQuery);
    ['page', 'pageSize', 'sort'].forEach((k) => facetQuery.delete(k));
    const get = <T,>(path: string) =>
      fetch(`${API_URL}${path}`).then((r) =>
        r.ok ? (r.json() as Promise<T>) : Promise.reject(new Error(t('shopAll.loadError'))),
      );
    Promise.all([
      get<Paginated<ProductDto>>(`/products?${apiQuery}`),
      get<ProductFacetsDto>(`/products/facets?${facetQuery.toString()}`),
    ])
      .then(([p, f]) => {
        if (id !== request.current) return; // a newer request is on its way
        setProducts(p);
        setFacets(f);
        setError(null);
      })
      .catch((e: Error) => id === request.current && setError(e.message || t('shopAll.loadError')))
      .finally(() => id === request.current && setLoading(false));
  }, [apiQuery, reload, t]);

  const catName = (slug: string) => facets.categories.find((c) => c.slug === slug)?.name ?? slug;
  const brandName = (slug: string) => facets.brands.find((b) => b.slug === slug)?.name ?? slug;
  const priceText =
    minP || maxP
      ? `${minP ? formatLkr(minP) : formatLkr(0)} – ${maxP ? formatLkr(maxP) : '∞'}`
      : '';
  const chips: { key: string; label: string; remove: () => void }[] = [
    ...(q
      ? [{ key: 'q', label: t('shopAll.chipSearch', { q }), remove: () => setParams({ q: null }) }]
      : []),
    ...cats.map((c) => ({ key: `c-${c}`, label: catName(c), remove: () => toggle('cat', c) })),
    ...brands.map((b) => ({
      key: `b-${b}`,
      label: t('shopAll.chipBrand', { name: brandName(b) }),
      remove: () => toggle('brand', b),
    })),
    ...(priceText
      ? [
          {
            key: 'price',
            label: t('shopAll.chipPrice', { range: priceText }),
            remove: () => setParams({ min: null, max: null }),
          },
        ]
      : []),
    ...(stock
      ? [
          {
            key: 'stock',
            label: t(STOCK_OPTIONS.find((s) => s.value === stock)?.key ?? 'shopAll.stockAllShort'),
            remove: () => setParams({ stock: null }),
          },
        ]
      : []),
  ];
  const clearAll = () =>
    setParams({ q: null, cat: null, brand: null, min: null, max: null, stock: null });
  const appliedFilterCount = cats.length + brands.length + Number(!!priceText) + Number(!!stock);
  const pages = Math.max(1, Math.ceil(products.total / products.pageSize));
  const from = products.total ? (products.page - 1) * products.pageSize + 1 : 0;
  const to = Math.min(products.total, products.page * products.pageSize);

  return (
    <div className="mx-auto max-w-[1280px] px-4 pb-12 pt-4 sm:pt-6 md:px-6 md:pt-10">
      {/* Title */}
      <header className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="page-title">{q ? t('shopAll.resultsFor', { q }) : t('shopAll.title')}</h1>
          <p className="mt-0.5 text-[13px] font-medium text-on-surface-variant" aria-live="polite">
            {loading ? (
              <Icon
                name="progress_activity"
                className="mr-1.5 !text-[16px] animate-spin align-[-3px]"
              />
            ) : null}
            {t('shopAll.showing', { count: products.total })}
          </p>
        </div>
      </header>

      {/* Filter bar: every filter in one place, above the products */}
      <section
        className="filter-bar surface-card mt-3 rounded-2xl p-2"
        aria-label={t('shopAll.filters')}
      >
        <div className="flex min-w-0 items-center gap-2">
          <CompactSearch
            value={searchText}
            onChange={setSearchText}
            label={t('nav.search')}
            placeholder={t('nav.searchPlaceholder')}
            closeLabel={t('common.close')}
            clearLabel={t('common.clear')}
          />
          <FilterMenu
            icon="filter_list"
            label={t('shopAll.filters')}
            count={appliedFilterCount}
            onClear={clearAll}
            wide
          >
            {(close) => (
              <div className="grid gap-3 p-1">
                <section aria-label={t('shopAll.category')}>
                  <p className="px-2 py-1 text-label-sm font-semibold text-on-surface">
                    {t('shopAll.category')}
                  </p>
                  {facets.categories.map((c) => (
                    <CheckRow
                      key={c.slug}
                      label={c.name}
                      count={c.count}
                      checked={cats.includes(c.slug)}
                      onChange={() => toggle('cat', c.slug)}
                    />
                  ))}
                </section>
                <section aria-label={t('shopAll.brand')}>
                  <p className="px-2 py-1 text-label-sm font-semibold text-on-surface">
                    {t('shopAll.brand')}
                  </p>
                  <BrandPicker
                    facets={facets}
                    selected={brands}
                    onToggle={(slug) => toggle('brand', slug)}
                  />
                </section>
                <section aria-label={t('shopAll.priceShort')}>
                  <p className="px-2 py-1 text-label-sm font-semibold text-on-surface">
                    {t('shopAll.priceShort')}
                  </p>
                  <PricePicker
                    facets={facets}
                    minP={minP}
                    maxP={maxP}
                    onApply={(min, max) => {
                      setParams({ min, max });
                      close();
                    }}
                  />
                </section>
                <section aria-label={t('shopAll.stock')}>
                  <p className="px-2 py-1 text-label-sm font-semibold text-on-surface">
                    {t('shopAll.stock')}
                  </p>
                  {STOCK_OPTIONS.map((s) => (
                    <CheckRow
                      key={s.value}
                      label={t(s.key)}
                      count={facets.stock[s.value]}
                      checked={(stock ?? 'all') === s.value}
                      onChange={() => setParams({ stock: s.value === 'all' ? null : s.value })}
                    />
                  ))}
                </section>
              </div>
            )}
          </FilterMenu>
          <label className="field-well relative flex h-10 min-w-0 w-[140px] flex-1 items-center gap-1 rounded-xl pl-2 pr-7 sm:ml-auto sm:w-auto sm:flex-none sm:gap-2 sm:pl-3 sm:min-w-[150px]">
            <Icon
              name="sort"
              className="hidden !text-[17px] text-on-surface-variant sm:inline-flex"
            />
            <span className="sr-only">{t('shopAll.sortBy')}</span>
            <select
              value={sort}
              onChange={(e) =>
                setParams({ sort: e.target.value === 'featured' ? null : e.target.value })
              }
              className="h-full min-w-0 flex-1 appearance-none bg-transparent text-[14px] font-semibold text-on-surface outline-none"
            >
              {PRODUCT_SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {sortLabel(t, s.value)}
                </option>
              ))}
            </select>
            <Icon
              name="expand_more"
              className="pointer-events-none absolute right-2.5 !text-[17px] text-on-surface-variant"
            />
          </label>
        </div>

        {chips.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-border/60 px-2 pb-1 pt-2.5">
            <span className="text-[13px] font-semibold text-on-surface-variant">
              {t('shopAll.applied')}
            </span>
            {chips.map((c) => (
              <FilterChip key={c.key} label={c.label} onRemove={c.remove} />
            ))}
            <button
              onClick={clearAll}
              className="ml-auto text-[13px] font-semibold text-brand-blue underline-offset-4 hover:underline"
            >
              {t('shopAll.clearAll')}
            </button>
          </div>
        )}
      </section>

      {error && (
        <p
          role="alert"
          className="mt-4 flex items-center gap-2 rounded-xl bg-error-container px-4 py-3 text-body-md text-on-error-container"
        >
          <Icon name="error" /> {error}
          <button
            onClick={() => setReload((n) => n + 1)}
            className="ml-auto font-semibold underline"
          >
            {t('common.retry')}
          </button>
        </p>
      )}

      {/* Products */}
      <div className="mt-6">
        {products.items.length === 0 ? (
          <div className="surface-card flex flex-col items-center rounded-3xl px-6 py-16 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-blue-soft text-brand-blue">
              <Icon name="search_off" className="!text-[28px]" />
            </span>
            <p className="mt-4 text-title-lg text-on-surface">{t('catalog.noMatchTitle')}</p>
            <p className="mt-1 max-w-sm text-body-md text-on-surface-variant">
              {t('catalog.noMatchText')}
            </p>
            {chips.length > 0 && (
              <button
                onClick={clearAll}
                className="btn-press mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-brand-blue px-5 text-label-lg text-on-brand-blue"
              >
                <Icon name="filter_alt_off" className="!text-[18px]" /> {t('shopAll.clearAll')}
              </button>
            )}
          </div>
        ) : (
          <div
            className={`grid grid-cols-2 gap-3 transition-opacity duration-200 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4 ${loading ? 'opacity-55' : ''}`}
            aria-busy={loading}
          >
            {products.items.map((p, i) => (
              <ShopCard key={p.id} product={p} index={i} />
            ))}
          </div>
        )}

        {products.total > 0 && (
          <div className="surface-card mt-6 flex flex-col items-center gap-4 rounded-2xl px-5 py-4 md:flex-row md:justify-between">
            <p className="text-[14px] text-on-surface-variant">
              {t('shopAll.showingRange', { from, to, total: products.total })}
            </p>
            <Pager
              page={products.page}
              pages={pages}
              onPage={(n) => {
                setParams({ page: n === 1 ? null : String(n) }, true);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
            <label className="flex items-center gap-2 text-[13.5px] font-semibold text-on-surface-variant">
              {t('shopAll.perPage')}
              <select
                value={per}
                onChange={(e) =>
                  setParams({ per: e.target.value === '12' ? null : e.target.value })
                }
                className="field-well h-9 rounded-lg px-2 text-on-surface outline-none"
              >
                {PER_PAGE.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------------- Filter menus ---------------- */

/**
 * A filter button that opens a small panel under it (a sheet from the bottom on phones).
 * The panel is rendered at the top level of the page, so nothing can clip or cover it.
 * Closes with Done, Escape, or a click/tap outside.
 */
function FilterMenu({
  icon,
  label,
  count,
  onClear,
  wide = false,
  children,
}: {
  icon: string;
  label: string;
  count: number;
  onClear: () => void;
  wide?: boolean;
  children: React.ReactNode | ((close: () => void) => React.ReactNode);
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{
    top: number;
    left: number;
    width: number;
    phone: boolean;
  } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);

  const place = useCallback(() => {
    const r = button.current?.getBoundingClientRect();
    if (!r) return;
    const phone = window.innerWidth < 640;
    const width = Math.min(wide ? 380 : 320, window.innerWidth - 24);
    const maxHeight = Math.min(460, window.innerHeight * 0.7);
    const top = phone
      ? r.bottom + 8
      : r.bottom + maxHeight + 8 > window.innerHeight
        ? Math.max(8, r.top - maxHeight - 8)
        : r.bottom + 8;
    setPos({
      top,
      left: Math.max(12, Math.min(r.left, window.innerWidth - width - 12)),
      width,
      phone,
    });
  }, [wide]);

  useEffect(() => {
    if (!open) return;
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, place]);
  useOverlay(open && Boolean(pos), close, {
    lockScroll: !!pos?.phone,
    focus: panel,
    isolate: true,
  });
  useOutsidePress([button, panel], open, close);

  const body = typeof children === 'function' ? children(close) : children;
  const footer = (
    <div className="flex items-center justify-between gap-2 border-t border-border/60 px-3 py-2.5">
      <button
        onClick={onClear}
        disabled={count === 0}
        className="rounded-lg px-2 py-1.5 text-[13.5px] font-semibold text-brand-blue hover:bg-brand-blue-soft disabled:opacity-40"
      >
        {t('shopAll.clear')}
      </button>
      <button
        onClick={close}
        className="btn-press h-9 rounded-xl bg-brand-blue px-4 text-[13.5px] font-semibold text-on-brand-blue"
      >
        {t('shopAll.done')}
      </button>
    </div>
  );

  return (
    <>
      <button
        ref={button}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={`filter-btn flex h-10 min-w-10 shrink-0 max-w-full items-center justify-center gap-1.5 rounded-xl px-2.5 text-[14px] font-semibold sm:justify-start sm:px-3 ${count > 0 ? 'is-set' : ''}`}
      >
        <Icon name={icon} className="hidden !text-[17px] sm:inline-flex" />
        <span className="truncate">{label}</span>
        {count > 0 && (
          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-blue px-1.5 text-[11px] font-bold text-on-brand-blue">
            {count}
          </span>
        )}
        <Icon
          name="expand_more"
          className={`!text-[17px] transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && pos && (
        <Portal>
          {pos.phone ? (
            <div className="fixed inset-0 z-[90]">
              <button
                type="button"
                onClick={close}
                aria-label={t('common.close')}
                className="overlay-in scrim absolute inset-0 cursor-default"
              />
              <div
                ref={panel}
                role="dialog"
                aria-modal="true"
                aria-label={label}
                className="sheet-in absolute inset-x-0 bottom-0 flex max-h-[80vh] flex-col rounded-t-3xl bg-surface-container-lowest shadow-2xl"
              >
                <div className="flex items-center justify-between px-4 pb-2 pt-4">
                  <p className="text-title-md text-on-surface">{label}</p>
                  <button
                    onClick={close}
                    aria-label={t('common.close')}
                    className="hdr-btn flex h-10 w-10 items-center justify-center rounded-xl"
                  >
                    <Icon name="close" />
                  </button>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">{body}</div>
                {footer}
              </div>
            </div>
          ) : (
            <div
              ref={panel}
              role="dialog"
              aria-modal="true"
              aria-label={label}
              className="filter-pop menu-pop fixed z-[85] flex max-h-[min(460px,70vh)] flex-col rounded-2xl"
              style={{ top: pos.top, left: pos.left, width: pos.width }}
            >
              <div className="min-h-0 flex-1 overflow-y-auto p-2">{body}</div>
              {footer}
            </div>
          )}
        </Portal>
      )}
    </>
  );
}

function BrandPicker({
  facets,
  selected,
  onToggle,
}: {
  facets: ProductFacetsDto;
  selected: string[];
  onToggle: (slug: string) => void;
}) {
  const { t } = useT();
  const [search, setSearch] = useState('');
  const term = search.trim().toLowerCase();
  const matching = facets.brands.filter((b) => b.name.toLowerCase().includes(term));
  const ordered = [
    ...matching.filter((b) => selected.includes(b.slug)),
    ...matching.filter((b) => !selected.includes(b.slug)),
  ];
  return (
    <div>
      <label className="field-well sticky top-0 z-[1] mx-1 mb-1 flex h-10 items-center gap-2 rounded-xl px-3">
        <Icon name="search" className="!text-[17px] text-on-surface-variant" />
        <input
          autoFocus
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('shopAll.searchBrand')}
          aria-label={t('shopAll.searchBrand')}
          className="min-w-0 flex-1 bg-transparent text-[14px] text-on-surface outline-none placeholder:text-on-surface-variant"
        />
      </label>
      {ordered.map((b) => (
        <CheckRow
          key={b.slug}
          label={b.name}
          count={b.count}
          checked={selected.includes(b.slug)}
          onChange={() => onToggle(b.slug)}
        />
      ))}
      {ordered.length === 0 && (
        <p className="px-3 py-4 text-center text-[13px] text-on-surface-variant">
          {t('shopAll.noBrand')}
        </p>
      )}
    </div>
  );
}

function PricePicker({
  facets,
  minP,
  maxP,
  onApply,
}: {
  facets: ProductFacetsDto;
  minP: string | null;
  maxP: string | null;
  onApply: (min: string | null, max: string | null) => void;
}) {
  const { t } = useT();
  const [min, setMin] = useState(minP ?? '');
  const [max, setMax] = useState(maxP ?? '');
  const bad = !!min && !!max && Number(min) > Number(max);
  return (
    <div className="p-2">
      <p className="px-1 text-[12px] font-bold uppercase tracking-[0.08em] text-on-surface-variant">
        {t('shopAll.price')}
      </p>
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        {PRICE_RANGES.map(([lo, hi]) => {
          const on =
            (minP ?? '') === (lo === null ? '' : String(lo)) &&
            (maxP ?? '') === (hi === null ? '' : String(hi));
          const n = (x: number) => x.toLocaleString('en-LK');
          const label =
            lo === null
              ? t('shopAll.under', { amount: n(hi!) })
              : hi === null
                ? t('shopAll.over', { amount: n(lo) })
                : `${n(lo)} – ${n(hi)}`;
          return (
            <button
              key={label}
              onClick={() =>
                onApply(lo === null ? null : String(lo), hi === null ? null : String(hi))
              }
              className={`topic-pick rounded-xl px-2.5 py-2 text-[12.5px] font-semibold ${on ? 'is-on' : ''}`}
            >
              {label}
            </button>
          );
        })}
      </div>
      <form
        className="mt-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!bad) onApply(min || null, max || null);
        }}
      >
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <PriceBox
            label={t('shopAll.min')}
            value={min}
            placeholder={String(facets.price.min)}
            onChange={setMin}
          />
          <span className="text-on-surface-variant">–</span>
          <PriceBox
            label={t('shopAll.max')}
            value={max}
            placeholder={String(facets.price.max)}
            onChange={setMax}
          />
        </div>
        {bad && <p className="mt-1.5 px-1 text-[12.5px] text-error">{t('shopAll.priceOrder')}</p>}
        <button
          disabled={bad}
          className="btn-press mt-3 h-10 w-full rounded-xl bg-brand-blue text-[14px] font-semibold text-on-brand-blue disabled:opacity-50"
        >
          {t('shopAll.apply')}
        </button>
      </form>
    </div>
  );
}

function CheckRow({
  label,
  count,
  checked,
  onChange,
}: {
  label: string;
  count: number;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <label className="check-row flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2.5">
      <input type="checkbox" checked={checked} onChange={onChange} className="peer sr-only" />
      <span className={`check-box ${checked ? 'is-on' : ''}`} aria-hidden>
        {checked && <Icon name="check" className="!text-[14px]" />}
      </span>
      <span className="min-w-0 flex-1 truncate text-[14.5px] text-on-surface">{label}</span>
      <span className="count-badge">{count}</span>
    </label>
  );
}

function PriceBox({
  label,
  value,
  placeholder,
  onChange,
}: {
  label: string;
  value: string;
  placeholder: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="field-well flex flex-col rounded-xl px-3 py-1.5">
      <span className="text-[11px] font-semibold text-on-surface-variant">{label} (LKR)</span>
      <input
        inputMode="numeric"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 8))}
        className="w-full bg-transparent text-[15px] font-semibold text-on-surface outline-none tabular placeholder:font-normal placeholder:text-on-surface-variant/70"
      />
    </label>
  );
}

/* ---------------- Product card ---------------- */

function ShopCard({ product, index }: { product: ProductDto; index: number }) {
  const { t } = useT();
  const { addToCart } = useShop();
  const pricing = cardPricing(product);
  const v = pricing?.variant;
  const [qty, setQty] = useState(v ? qtyRules(v).min : 1);
  const [busy, setBusy] = useState(false);
  if (!pricing || !v) return null;

  const href = `/products/${product.id}`;
  const image = product.imageUrls[0];
  const canBuy = canOrderNow(v);
  const low = canBuy && v.available <= LOW_STOCK_QTY;
  const badge = !canBuy ? 'is-out' : low ? 'is-low' : 'is-ok';
  const badgeText = !canBuy
    ? t('shopAll.outOfStock')
    : low
      ? t('shopAll.lowLeft', { count: v.available })
      : t('shopAll.available');

  return (
    <article
      className="shop-card rise-in group flex h-full min-w-0 flex-col rounded-2xl p-2 sm:rounded-3xl sm:p-3"
      style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}
    >
      <div className="shop-media relative overflow-hidden rounded-2xl">
        <Link
          href={href}
          tabIndex={-1}
          aria-hidden
          className="block aspect-square sm:aspect-[4/3.4]"
        >
          {image ? (
            <img
              src={image}
              alt=""
              loading={index < 6 ? 'eager' : 'lazy'}
              decoding="async"
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
            />
          ) : (
            <span className="flex h-full items-center justify-center text-outline">
              <Icon name="image" className="!text-[40px]" />
            </span>
          )}
        </Link>
        <span className={`stock-badge ${badge}`}>
          <span className="h-1.5 w-1.5 rounded-full bg-current" /> {badgeText}
        </span>
        <WishlistButton
          productId={product.id}
          productName={product.name}
          className="absolute right-2 top-2 bg-surface-container-lowest/95 shadow-card"
        />
        <CompareButton
          item={{ id: product.id, name: product.name, image: image ?? null }}
          className="compare-fab absolute right-2 top-11 bg-surface-container-lowest/95 shadow-card"
        />
      </div>

      <div className="flex flex-1 flex-col px-1 pb-1 pt-2.5 sm:px-1.5 sm:pt-4">
        <p className="truncate text-[10.5px] font-bold uppercase tracking-[0.08em] text-on-surface-variant sm:text-[11.5px]">
          {product.brand?.name ?? product.typeLabel}
        </p>
        <h3 className="mt-0.5 line-clamp-2 min-h-[40px] font-display text-[14.5px] font-bold leading-5 tracking-[-0.01em] text-on-surface sm:mt-1 sm:min-h-[48px] sm:text-[18px] sm:leading-6">
          <Link href={href} className="hover:text-brand-blue">
            {product.name}
          </Link>
        </h3>
        <p className="mt-1 line-clamp-1 min-h-4 text-[10.5px] leading-4 text-on-surface-variant sm:text-[13px]">
          {[
            v.packLabel,
            isPack(v) ? t('product.packOf', { count: v.unitsPerPack ?? 0 }) : null,
            v.sku ? `SKU ${v.sku}` : null,
          ]
            .filter(Boolean)
            .join(' · ') || '\u00a0'}
        </p>

        <p className="mt-1.5 flex flex-wrap items-baseline gap-x-1.5 sm:mt-3">
          <span className="font-display text-[18px] sm:text-[22px] font-extrabold tracking-[-0.02em] text-brand-blue tabular">
            {pricing.price}
          </span>
          <span className="text-[11.5px] text-on-surface-variant sm:text-[12.5px]">
            {priceBasisLabel(t, v)}
          </span>
        </p>
        <p className="mt-0.5 flex items-center gap-1 text-[11.5px] text-on-surface-variant sm:text-[12.5px]">
          <Icon name="inventory_2" className="!text-[14px] text-secondary" />{' '}
          {minimumOrderLabel(t, v)}
        </p>

        <div className="mt-auto pt-3 sm:pt-4">
          {canBuy ? (
            /* Phones: stepper above a full-width Add button, so both fit a half-width card. */
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <QtyStepper value={qty} onChange={setQty} {...qtyRules(v)} size="sm" fullOnPhone />
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  await addToCart(v.id, qty, product.name);
                  setBusy(false);
                }}
                className="btn-press flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-brand-blue px-3 text-label-lg text-on-brand-blue disabled:opacity-60 sm:w-auto sm:flex-1"
              >
                <Icon
                  name={busy ? 'progress_activity' : 'add_shopping_cart'}
                  className={`!text-[18px] ${busy ? 'animate-spin' : ''}`}
                />
                {t('shopAll.add')}
              </button>
            </div>
          ) : (
            <div>
              {v.restockNote && (
                <p className="mb-2 flex items-center gap-1 text-[12.5px] font-medium text-error">
                  <Icon name="schedule" className="!text-[14px]" /> {v.restockNote}
                </p>
              )}
              <NotifyButton productId={product.id} productName={product.name} />
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
