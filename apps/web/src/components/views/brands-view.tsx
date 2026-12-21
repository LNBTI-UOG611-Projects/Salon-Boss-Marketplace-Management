'use client';
/* eslint-disable @next/next/no-img-element */
import type { BrandListDto, BrandSummaryDto } from '@bossone/shared';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useT } from '@/i18n/provider';
import { Icon } from '../ui';
import { Breadcrumbs } from './page-states';

const PAGE_SIZE = 12;

/** "Explore Professional Brands" (G02) design. All brands load once; search, filters and pages run in the browser. */
export function BrandsView({ data }: { data: BrandListDto }) {
  const { t } = useT();
  const [text, setText] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  const shown = useMemo(() => {
    const q = text.trim().toLowerCase();
    const catName = data.categories.find((c) => c.slug === category)?.name;
    return data.items.filter((b) => {
      if (catName && !b.categories.includes(catName)) return false;
      return !q || [b.name, b.specialty, b.description, ...b.featureTags].some((v) => v?.toLowerCase().includes(q));
    });
  }, [data, text, category]);

  useEffect(() => setPage(1), [text, category]);

  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const slice = shown.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const from = shown.length === 0 ? 0 : (current - 1) * PAGE_SIZE + 1;
  const to = Math.min(current * PAGE_SIZE, shown.length);

  return (
    <div>
      <div className="border-b border-border bg-surface-container-lowest/70 backdrop-blur">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-6">
          <Breadcrumbs items={[{ label: t('brands.breadcrumb') }]} separator=">" />
          <span className="inline-flex items-center gap-2 rounded-full bg-brand-blue-soft px-3 py-1 text-label-md text-brand-blue">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-blue" /> {t('brands.verifiedOnly')}
          </span>
        </div>
      </div>

      <div className="mx-auto max-w-[1280px] px-4 md:px-6">
        {/* Hero card */}
        <section className="relative mt-4 overflow-hidden rounded-3xl border border-brand-blue/15 bg-gradient-to-br from-brand-blue-soft via-surface-container-lowest to-brand-blue-soft p-5 shadow-[0_24px_48px_-28px_rgb(23_86_169/0.45)] sm:mt-8 sm:p-6 md:p-10">
          <div className="relative z-10 max-w-[680px]">
            <p className="flex flex-wrap items-center gap-2">
              <span className="glass-panel inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-label-lg text-on-surface">
                <Icon name="verified" className="!text-[18px] text-gold" /> {t('brands.count', { count: data.total })}
              </span>
              <span className="rounded-full bg-[#0f2042] px-3 py-1 text-label-sm uppercase tracking-[0.06em] text-white">{t('brands.verifiedOnly')}</span>
            </p>
            <h1 className="mt-3 font-display text-[26px] font-bold leading-tight text-on-surface sm:mt-4 sm:text-[30px] md:text-[40px]">{t('brands.title')}</h1>
            <p className="mt-2 text-body-md text-on-surface-variant sm:mt-3 sm:text-body-lg">{t('brands.intro')}</p>
            <ul className="mt-4 hidden sm:mt-5 sm:flex flex-wrap gap-x-6 gap-y-2 text-body-md text-on-surface">
              <li className="flex items-center gap-2"><Icon name="shield" className="text-brand-blue" /> {t('brands.provenance')}</li>
              <li className="flex items-center gap-2"><Icon name="local_shipping" className="text-brand-blue" /> {t('brands.delivery')}</li>
            </ul>
          </div>
          {/* Clay product illustration */}
          <div aria-hidden className="absolute right-10 top-1/2 hidden -translate-y-1/2 items-end gap-5 lg:flex">
            <span className="float-y clay flex h-28 w-14 items-start justify-center pt-2"><span className="h-3 w-6 rounded-sm bg-brand-blue" /></span>
            <span className="float-y clay flex h-20 w-20 items-center justify-center !bg-gradient-to-b !from-[#ffe9a8] !to-[#fff7dc] dark:!from-[#3a2e0a] dark:!to-[#172943]"><Icon name="spa" className="!text-[28px] text-[#b07d00]" /></span>
            <span className="float-y clay flex h-24 w-12 items-start justify-center pt-2"><span className="h-3 w-5 rounded-sm bg-[#334155]" /></span>
          </div>
        </section>

        {/* Search + filters */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 sm:mt-8 sm:gap-4">
          <label className="flex h-12 w-full max-w-[560px] items-center gap-3 rounded-xl border border-border bg-surface-container-lowest pl-4 pr-2 focus-within:border-brand-blue focus-within:ring-4 focus-within:ring-brand-blue/15">
            <Icon name="search" className="text-on-surface-variant" />
            <span className="sr-only">{t('brands.searchLabel')}</span>
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={t('brands.search')}
              className="min-w-0 flex-1 bg-transparent text-body-md text-on-surface placeholder:text-text-muted focus:outline-none"
            />
            <span className="rounded-md bg-brand-blue-soft px-2 py-1 text-label-sm text-brand-blue">{t('brands.count', { count: data.total })}</span>
          </label>
          <Link href="/help-desk" className="neu-icon btn-press hidden h-12 items-center sm:inline-flex gap-2 rounded-xl px-4 text-label-lg text-brand-blue">
            <Icon name="support_agent" /> {t('brands.issue')}
          </Link>
        </div>

        <div role="radiogroup" aria-label={t('brands.filterLabel')} className="snap-row no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:mt-4 sm:flex-wrap sm:overflow-visible sm:px-0">
          <FilterChip active={category === null} onClick={() => setCategory(null)} icon="grid_view" label={t('brands.allBrands')} count={data.total} />
          {data.categories.map((c) => (
            <FilterChip key={c.slug} active={category === c.slug} onClick={() => setCategory(c.slug)} icon={c.icon ?? 'category'} label={c.name} count={c.brandCount} />
          ))}
        </div>

        {/* Catalogue */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3 sm:mt-10 sm:gap-3 sm:pb-4">
          <h2 className="flex items-center gap-3 font-display text-title-lg text-on-surface">
            {t('brands.catalog')}
            <span className="rounded-full bg-brand-blue-soft px-3 py-1 text-label-lg text-brand-blue">
              {data.categories.find((c) => c.slug === category)?.name ?? t('categories.allCategories')}
            </span>
          </h2>
          <p className="text-body-md text-on-surface-variant" aria-live="polite">
            {t('brands.showing', { shown: shown.length, total: data.total })}
          </p>
        </div>

        {slice.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-border bg-surface-container-lowest p-10 text-center">
            <span className="clay mx-auto flex h-20 w-20 items-center justify-center"><Icon name="search_off" className="!text-[32px] text-brand-blue" /></span>
            <p className="mt-4 text-title-md text-on-surface">{t('brands.empty')}</p>
            <button
              onClick={() => {
                setText('');
                setCategory(null);
              }}
              className="mt-3 text-label-lg text-brand-blue hover:underline"
            >
              {t('brands.clear')}
            </button>
          </div>
        ) : (
          <ul className="mt-4 grid grid-cols-2 gap-3 sm:mt-6 sm:gap-5 lg:grid-cols-4">
            {slice.map((b) => (
              <li key={b.id}>
                <BrandCard brand={b} />
              </li>
            ))}
          </ul>
        )}

        {/* Pagination */}
        <nav aria-label={t('brands.pagination')} className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6">
          <p className="text-body-md text-on-surface-variant">{t('brands.showingRange', { from, to, total: shown.length })}</p>
          <div className="flex items-center gap-2">
            <button
              disabled={current <= 1}
              onClick={() => setPage(current - 1)}
              className="neu-icon flex h-10 items-center gap-1 rounded-xl px-3 text-label-lg text-on-surface disabled:opacity-40"
            >
              <Icon name="chevron_left" className="!text-[18px]" /> {t('common.previous')}
            </button>
            {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                onClick={() => setPage(n)}
                aria-current={n === current ? 'page' : undefined}
                aria-label={t('common.page', { page: n })}
                className={`h-10 w-10 rounded-xl text-label-lg transition ${n === current ? 'bg-[#0f2042] text-white dark:bg-brand-blue' : 'neu-icon text-on-surface'}`}
              >
                {n}
              </button>
            ))}
            <button
              disabled={current >= pages}
              onClick={() => setPage(current + 1)}
              className="neu-icon flex h-10 items-center gap-1 rounded-xl px-3 text-label-lg text-on-surface disabled:opacity-40"
            >
              {t('common.next')} <Icon name="chevron_right" className="!text-[18px]" />
            </button>
          </div>
        </nav>
      </div>
    </div>
  );
}

function FilterChip({ active, onClick, icon, label, count }: { active: boolean; onClick: () => void; icon: string; label: string; count: number }) {
  return (
    <button
      role="radio"
      aria-checked={active}
      onClick={onClick}
      className={`inline-flex h-10 shrink-0 items-center whitespace-nowrap gap-2 rounded-xl border px-4 text-label-lg transition ${
        active
          ? 'border-[#0f2042] bg-[#0f2042] text-white dark:border-brand-blue dark:bg-brand-blue'
          : 'border-border bg-surface-container-lowest text-on-surface hover:border-brand-blue/40'
      }`}
    >
      <Icon name={icon} className="!text-[16px]" /> {label}
      <span className={`rounded-full px-1.5 text-[11px] ${active ? 'bg-white/20' : 'bg-surface-container text-on-surface-variant'}`}>{count}</span>
    </button>
  );
}

const BADGE_STYLES: Record<string, string> = {
  'Official Partner': 'bg-gold/20 text-[#7a5800] dark:text-gold',
  'Clinical Partner': 'bg-gold/20 text-[#7a5800] dark:text-gold',
};

/** Brand card from the G02 design. */
export function BrandCard({ brand }: { brand: BrandSummaryDto }) {
  const { t } = useT();
  const href = `/brands/${brand.slug}`;
  return (
    <article className="group flex h-full flex-col rounded-2xl border border-border bg-surface-container-lowest p-3 sm:p-5">
      {/* Phones show a compact tile: wordmark, count and the explore link. */}
      <div className="hidden items-start justify-between gap-2 sm:flex">
        {brand.partnerBadge ? (
          <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${BADGE_STYLES[brand.partnerBadge] ?? 'bg-brand-blue-soft text-brand-blue'}`}>{brand.partnerBadge}</span>
        ) : (
          <span />
        )}
        <span className="flex items-center gap-1.5 text-body-sm text-on-surface-variant">
          {brand.productCount > 0 ? (
            <>
              <span className="h-1.5 w-1.5 rounded-full bg-success-dot" />
              {brand.productCount === 1 ? t('common.productsOne') : t('common.products', { count: brand.productCount })}
            </>
          ) : (
            t('brands.comingSoon')
          )}
        </span>
      </div>

      <Link href={href} className="flex h-16 flex-col sm:mt-4 sm:h-20 items-center justify-center rounded-xl bg-brand-blue-soft/70 px-3 text-center transition group-hover:bg-brand-blue-soft">
        {brand.logoUrl ? (
          <img src={brand.logoUrl} alt={brand.name} className="max-h-12 w-auto object-contain" />
        ) : (
          <>
            <span className="font-display text-[15px] font-bold tracking-[0.06em] text-on-surface sm:text-[19px] sm:tracking-[0.08em]">{brand.wordmark}</span>
            <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-on-surface-variant">{brand.wordmarkSub}</span>
          </>
        )}
      </Link>

      <p className="mt-2 text-center text-[12px] text-on-surface-variant sm:hidden">
        {brand.productCount > 0 ? (brand.productCount === 1 ? t('common.productsOne') : t('common.products', { count: brand.productCount })) : t('brands.comingSoon')}
      </p>
      <p className="mt-4 line-clamp-2 hidden text-body-md text-on-surface sm:block">{brand.description}</p>
      {brand.categories.length > 0 && (
        <ul className="mt-3 hidden sm:flex flex-wrap gap-1.5">
          {brand.categories.slice(0, 3).map((c) => (
            <li key={c} className="rounded-md bg-surface-container px-2 py-0.5 text-[11px] text-on-surface-variant">{c}</li>
          ))}
        </ul>
      )}

      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-2 sm:border-t sm:border-border sm:pt-4">
        <span className="hidden text-body-sm text-on-surface-variant sm:inline">{t('brands.verifiedImporter')}</span>
        <Link href={href} className="btn-press inline-flex w-full shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-brand-blue-soft px-3 py-2 text-[13px] font-semibold sm:w-auto sm:text-label-lg text-brand-blue transition hover:bg-brand-blue hover:text-on-brand-blue">
          {t('brands.exploreCollection')} <Icon name="arrow_forward" className="!text-[16px]" />
        </Link>
      </div>
      <span className="sr-only">{brand.name}</span>
    </article>
  );
}
