'use client';

import { PRICE_BRACKETS, PRODUCT_SORTS, type Paginated, type ProductDto } from '@bossone/shared';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import { API_URL } from '@/lib/api';
import { appendUniqueById } from '@/lib/append-unique-by-id';
import { useT } from '@/i18n/provider';
import type { TFunction } from '@/i18n/translate';
import { CompactSearch } from '../compact-search';
import { Icon } from '../ui';
import { WholesaleProductCard } from './wholesale-card';

const sortLabel = (t: TFunction, value: string) => t(`catalog.sorts.${value}` as never);
const priceLabel = (t: TFunction, value: string) => t(`catalog.prices.${value}` as never);

/** Reads and writes listing filters in the URL (?q=&brand=&price=&inStock=&sort=&page=). */
export function useListingParams() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  function update(changes: Record<string, string | null>) {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v === null || v === '') next.delete(k);
      else next.set(k, v);
    }
    if (!('page' in changes)) next.delete('page'); // any filter change goes back to page 1
    const qs = next.toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  }

  return {
    params,
    update,
    pending,
    reset: () => startTransition(() => router.replace(pathname, { scroll: false })),
  };
}

const selectClass =
  'h-9 appearance-none rounded border border-outline-variant/70 bg-surface-container-lowest pl-3 pr-8 text-[13px] font-medium text-on-surface focus:border-primary-container focus:outline-none';

function SelectBox({
  value,
  onChange,
  children,
  label,
  className = '',
}: {
  value: string;
  onChange: (v: string) => void;
  children: React.ReactNode;
  label: string;
  className?: string;
}) {
  return (
    <span className={`relative inline-flex ${className}`}>
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${selectClass} w-full`}
      >
        {children}
      </select>
      <Icon
        name="expand_more"
        className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 !text-[18px] text-on-surface-variant"
      />
    </span>
  );
}

/** Search box that updates the URL after the user stops typing. */
function SearchBox({ placeholder, className = '' }: { placeholder: string; className?: string }) {
  const { t } = useT();
  const { params, update } = useListingParams();
  const [text, setText] = useState(params.get('q') ?? '');
  useEffect(() => setText(params.get('q') ?? ''), [params]);
  useEffect(() => {
    const current = params.get('q') ?? '';
    if (text === current) return;
    const t = setTimeout(() => update({ q: text.trim() || null }), 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  return (
    <CompactSearch
      value={text}
      onChange={setText}
      label={placeholder}
      placeholder={placeholder}
      closeLabel={t('common.close')}
      clearLabel={t('common.clear')}
      className={className}
    />
  );
}

/* ================= Category / search listing (Product Listing Desktop) ================= */

export function ListingFilterBar({
  scopeName,
  brands,
  total,
  shown,
}: {
  scopeName: string;
  brands: { name: string; slug: string }[];
  total: number;
  shown: number;
}) {
  const { t } = useT();
  const { params, update, reset, pending } = useListingParams();
  const inStock = params.get('inStock') === 'true';
  const brand = params.get('brand') ?? '';
  const price = params.get('price') ?? '';
  const sort = params.get('sort') ?? 'featured';

  return (
    <div
      className={`m-listing-controls rounded-2xl border border-border bg-surface-container-lowest p-3 transition-opacity ${pending ? 'opacity-70' : ''}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <SearchBox placeholder={t('catalog.searchWithin', { scope: scopeName })} />
          <div className="hidden flex-wrap items-center gap-2 xl:flex">
            {brands.length > 0 && (
              <SelectBox
                label={t('catalog.brandLabel')}
                value={brand}
                onChange={(v) => update({ brand: v || null })}
                className="w-[208px]"
              >
                <option value="">{t('catalog.allBrands')}</option>
                {brands.map((b) => (
                  <option key={b.slug} value={b.slug}>
                    {b.name}
                  </option>
                ))}
              </SelectBox>
            )}
            <SelectBox
              label={t('catalog.priceLabel')}
              value={price}
              onChange={(v) => update({ price: v || null })}
              className="w-[172px]"
            >
              <option value="">{t('catalog.allPrices')}</option>
              {PRICE_BRACKETS.map((b) => (
                <option key={b.value} value={b.value}>
                  {priceLabel(t, b.value)}
                </option>
              ))}
            </SelectBox>
          </div>
          <details className="m-filter-details relative xl:hidden">
            <summary className="hdr-btn flex h-10 cursor-pointer list-none items-center gap-1.5 rounded-xl border border-border px-3 text-label-sm text-on-surface">
              <Icon name="filter_list" />
              {t('catalog.filters')}
            </summary>
            <div className="m-filter-menu absolute left-0 top-12 z-30 grid w-[min(88vw,320px)] gap-3 rounded-2xl border border-border bg-surface-container-lowest p-3 shadow-card">
              {brands.length > 0 && (
                <SelectBox
                  label={t('catalog.brandLabel')}
                  value={brand}
                  onChange={(v) => update({ brand: v || null })}
                  className="w-full"
                >
                  <option value="">{t('catalog.allBrands')}</option>
                  {brands.map((b) => (
                    <option key={b.slug} value={b.slug}>
                      {b.name}
                    </option>
                  ))}
                </SelectBox>
              )}
              <SelectBox
                label={t('catalog.priceLabel')}
                value={price}
                onChange={(v) => update({ price: v || null })}
                className="w-full"
              >
                <option value="">{t('catalog.allPrices')}</option>
                {PRICE_BRACKETS.map((b) => (
                  <option key={b.value} value={b.value}>
                    {priceLabel(t, b.value)}
                  </option>
                ))}
              </SelectBox>
              <label className="flex min-h-10 items-center gap-2 text-label-sm text-on-surface">
                <input
                  type="checkbox"
                  checked={inStock}
                  onChange={(e) => update({ inStock: e.target.checked ? 'true' : null })}
                  className="h-4 w-4 accent-[var(--c-navy-deep)]"
                />
                {t('catalog.inStockOnly')}
              </label>
              <button
                type="button"
                onClick={reset}
                className="flex min-h-10 items-center gap-2 text-left text-label-sm text-brand-blue"
              >
                <Icon name="filter_alt_off" />
                {t('catalog.reset')}
              </button>
            </div>
          </details>
        </div>
        <div className="flex items-center gap-2">
          <p className="hidden whitespace-nowrap text-[13px] text-on-surface-variant xl:block">
            {t('catalog.showingOf', { shown, total })}
          </p>
          <span className="hidden text-[12px] font-semibold uppercase text-on-surface-variant xl:block">
            {t('catalog.sortColon')}
          </span>
          <SelectBox
            label={t('catalog.sortLabel')}
            value={sort}
            onChange={(v) => update({ sort: v === 'featured' ? null : v })}
            className="w-[150px] xl:w-[210px]"
          >
            {PRODUCT_SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {sortLabel(t, s.value)}
              </option>
            ))}
          </SelectBox>
        </div>
      </div>
      <div className="mt-2 hidden items-center gap-4 xl:flex">
        <label className="flex cursor-pointer items-center gap-2 text-[13px] font-semibold text-on-surface">
          <input
            type="checkbox"
            checked={inStock}
            onChange={(e) => update({ inStock: e.target.checked ? 'true' : null })}
            className="h-4 w-4 accent-[var(--c-navy-deep)]"
          />
          {t('catalog.inStockOnly')}
        </label>
        <button
          onClick={reset}
          className="flex items-center gap-1 text-[12px] font-semibold text-on-surface-variant hover:text-primary"
        >
          <Icon name="filter_alt_off" className="!text-[16px]" /> {t('catalog.reset')}
        </button>
      </div>
    </div>
  );
}

/** "ACTIVE FILTERS:" chips. Each chip removes its filter. */
export function ActiveFilters({
  brands,
  extra = [],
}: {
  brands: { name: string; slug: string }[];
  extra?: { label: string; tone?: 'gold' }[];
}) {
  const { t } = useT();
  const { params, update } = useListingParams();
  const chips: { label: string; key: string; tone?: 'gold' }[] = [];
  if (params.get('inStock') === 'true')
    chips.push({ label: t('catalog.inStockOnly'), key: 'inStock' });
  const brand = brands.find((b) => b.slug === params.get('brand'));
  if (brand) chips.push({ label: t('catalog.brandChip', { name: brand.name }), key: 'brand' });
  const price = PRICE_BRACKETS.find((b) => b.value === params.get('price'));
  if (price) chips.push({ label: priceLabel(t, price.value), key: 'price', tone: 'gold' });
  if (params.get('q')) chips.push({ label: `“${params.get('q')}”`, key: 'q' });
  if (!chips.length && !extra.length) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-[12px] font-semibold uppercase tracking-[0.04em] text-on-surface-variant">
        {t('catalog.active')}
      </span>
      {extra.map((c) => (
        <span
          key={c.label}
          className={`rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${c.tone === 'gold' ? 'bg-secondary-fixed text-on-secondary-fixed-variant' : 'bg-surface-container-highest text-on-surface'}`}
        >
          {c.label}
        </span>
      ))}
      {chips.map((c) => (
        <button
          key={c.key}
          onClick={() => update({ [c.key]: null })}
          className={`flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${c.tone === 'gold' ? 'bg-secondary-fixed text-on-secondary-fixed-variant' : 'bg-surface-container-highest text-on-surface'}`}
        >
          {c.label} <Icon name="close" className="!text-[14px]" />
        </button>
      ))}
    </div>
  );
}

/* ================= Product grid with "Load more" and page numbers ================= */

/**
 * Shows the server-rendered page of products, lets the customer append the next page ("Load more"),
 * and links to numbered pages. Re-keyed by the query string so filters reset it.
 */
export function ProductGrid({
  initial,
  query,
  variant,
}: {
  initial: Paginated<ProductDto>;
  query: string;
  variant: 'listing' | 'store';
}) {
  const { t } = useT();
  const { update } = useListingParams();
  const [items, setItems] = useState(initial.items);
  const [page, setPage] = useState(initial.page);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadingRef = useRef(false);
  const requestRef = useRef<AbortController | null>(null);
  const pages = Math.max(1, Math.ceil(initial.total / initial.pageSize));
  const remaining = initial.total - (initial.page - 1) * initial.pageSize - items.length;

  useEffect(() => {
    setItems(initial.items);
    setPage(initial.page);
    setError(null);
    loadingRef.current = false;
    requestRef.current?.abort();
    return () => requestRef.current?.abort();
  }, [initial, query]);

  async function loadMore() {
    if (loadingRef.current || remaining <= 0) return;
    loadingRef.current = true;
    const controller = new AbortController();
    requestRef.current = controller;
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams(query);
      qs.set('page', String(page + 1));
      qs.set('pageSize', String(initial.pageSize));
      const res = await fetch(`${API_URL}/products?${qs.toString()}`, {
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(t('catalog.loadMoreError'));
      const next = (await res.json()) as Paginated<ProductDto>;
      setItems((current) => appendUniqueById(current, next.items));
      setPage(next.page);
    } catch (cause) {
      if (!(cause instanceof DOMException && cause.name === 'AbortError'))
        setError(t('catalog.loadMoreError'));
    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null;
        loadingRef.current = false;
        setLoading(false);
      }
    }
  }

  if (!items.length) {
    return (
      <div className="flex flex-col items-center rounded-lg bg-surface-container-lowest p-12 text-center shadow-card">
        <Icon name="search_off" className="!text-[40px] text-outline" />
        <p className="mt-3 text-headline-sm text-primary">{t('catalog.noMatchTitle')}</p>
        <p className="mt-1 text-body-md text-on-surface-variant">{t('catalog.noMatchText')}</p>
      </div>
    );
  }

  const pageNumbers = pageList(initial.page, pages);

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:gap-6 xl:grid-cols-4">
        {items.map((p) => (
          <WholesaleProductCard key={p.id} product={p} />
        ))}
      </div>
      {error && (
        <div
          role="alert"
          className="mt-4 flex flex-wrap items-center justify-center gap-3 rounded-xl border border-error/20 bg-error-container/50 px-4 py-3 text-center text-body-md text-on-error-container"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={loadMore}
            disabled={loading}
            className="font-semibold underline underline-offset-2 disabled:opacity-60"
          >
            {t('common.retry')}
          </button>
        </div>
      )}
      {variant === 'listing' && (
        <div className="mt-6 flex flex-col items-center gap-3 rounded-lg bg-surface-container-lowest px-4 py-3 shadow-card md:flex-row md:justify-between">
          <p className="text-[15px] text-on-surface-variant">
            {t('catalog.showingOf', {
              shown: (initial.page - 1) * initial.pageSize + items.length,
              total: initial.total,
            })}
          </p>
          {remaining > 0 && (
            <button
              type="button"
              onClick={loadMore}
              disabled={loading}
              aria-busy={loading}
              className="flex min-h-10 items-center gap-1 rounded-xl bg-surface-container px-5 py-1.5 text-[13px] font-semibold text-on-surface transition-colors hover:bg-surface-container-high disabled:cursor-wait disabled:opacity-60"
            >
              <Icon
                name={loading ? 'progress_activity' : 'expand_more'}
                className={`!text-[18px] ${loading ? 'animate-spin' : ''}`}
              />{' '}
              {t('catalog.loadMore', { count: remaining })}
            </button>
          )}
          {pages > 1 && (
            <nav className="flex items-center gap-1" aria-label={t('catalog.pages')}>
              <PageButton
                disabled={initial.page <= 1}
                onClick={() => update({ page: String(initial.page - 1) })}
                label={t('catalog.prevPage')}
              >
                <Icon name="chevron_left" className="!text-[18px]" />
              </PageButton>
              {pageNumbers.map((n, i) =>
                n === null ? (
                  <span key={`gap${i}`} className="px-1 text-on-surface-variant">
                    …
                  </span>
                ) : (
                  <PageButton
                    key={n}
                    active={n === initial.page}
                    onClick={() => update({ page: n === 1 ? null : String(n) })}
                    label={t('catalog.pageN', { n })}
                  >
                    {n}
                  </PageButton>
                ),
              )}
              <PageButton
                disabled={initial.page >= pages}
                onClick={() => update({ page: String(initial.page + 1) })}
                label={t('catalog.nextPage')}
              >
                <Icon name="chevron_right" className="!text-[18px]" />
              </PageButton>
            </nav>
          )}
        </div>
      )}
    </>
  );
}

function PageButton({
  children,
  onClick,
  active,
  disabled,
  label,
}: {
  children: React.ReactNode;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      disabled={disabled}
      onClick={onClick}
      className={`flex h-8 min-w-8 items-center justify-center rounded px-2 text-[13px] font-semibold transition disabled:opacity-40 ${active ? 'bg-navy-deep text-on-navy' : 'bg-surface-container-low text-on-surface hover:bg-surface-container'}`}
    >
      {children}
    </button>
  );
}

/** [1, 2, 3, null, 18] style page list. */
function pageList(current: number, total: number): (number | null)[] {
  if (total <= 5) return Array.from({ length: total }, (_, i) => i + 1);
  const set = new Set(
    [1, 2, 3, current - 1, current, current + 1, total].filter((n) => n >= 1 && n <= total),
  );
  const sorted = [...set].sort((a, b) => a - b);
  const out: (number | null)[] = [];
  sorted.forEach((n, i) => {
    if (i > 0 && n - sorted[i - 1] > 1) out.push(null);
    out.push(n);
  });
  return out;
}

/* ================= Brand store filters (brand store page) ================= */

export function StoreFilterBar({ brandName, total }: { brandName: string; total: number }) {
  const { t } = useT();
  const { params, update, reset, pending } = useListingParams();
  return (
    <div className={`transition-opacity ${pending ? 'opacity-70' : ''}`}>
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
        <SearchBox
          placeholder={t('catalog.searchWithin', { scope: brandName })}
          className="h-10 flex-1"
        />
        <div className="flex flex-wrap items-center gap-2">
          <SelectBox
            label={t('catalog.priceLabel')}
            value={params.get('price') ?? ''}
            onChange={(v) => update({ price: v || null })}
            className="w-[172px]"
          >
            <option value="">{t('catalog.allPrices')}</option>
            {PRICE_BRACKETS.map((b) => (
              <option key={b.value} value={b.value}>
                {priceLabel(t, b.value)}
              </option>
            ))}
          </SelectBox>
          <SelectBox
            label={t('catalog.stockLabel')}
            value={params.get('inStock') === 'true' ? 'true' : ''}
            onChange={(v) => update({ inStock: v || null })}
            className="w-[190px]"
          >
            <option value="">{t('catalog.allItems')}</option>
            <option value="true">{t('catalog.inStockOnly')}</option>
          </SelectBox>
          <SelectBox
            label={t('catalog.sortLabel')}
            value={params.get('sort') ?? 'featured'}
            onChange={(v) => update({ sort: v === 'featured' ? null : v })}
            className="w-[210px]"
          >
            {PRODUCT_SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {sortLabel(t, s.value)}
              </option>
            ))}
          </SelectBox>
          <button
            onClick={reset}
            className="flex items-center gap-1 px-1 text-[13px] font-semibold text-on-surface-variant hover:text-primary"
          >
            <Icon name="refresh" className="!text-[16px]" /> {t('catalog.reset')}
          </button>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <ActiveFilters
          brands={[]}
          extra={[{ label: t('catalog.brandChip', { name: brandName }) }]}
        />
        <p className="text-[12px] font-semibold text-on-surface-variant">
          {t('catalog.showingCount', { count: total })}
        </p>
      </div>
    </div>
  );
}
