'use client';

import type { CategoryDetailDto, Paginated, ProductDto } from '@bossone/shared';
import Link from 'next/link';
import { Suspense } from 'react';
import { ActiveFilters, ListingFilterBar, ProductGrid } from '../catalog/listing-controls';
import { useT } from '@/i18n/provider';
import { Icon } from '../ui';
import { PalletBanner } from './banners';
import { Breadcrumbs } from './page-states';

/**
 * "Product Listing Desktop" design. Used for a category (/categories/[slug]) and for
 * search across all products (/products?q=).
 */
export function ListingView({
  category,
  products,
  query,
  title,
  description,
}: {
  category: CategoryDetailDto | null;
  products: Paginated<ProductDto>;
  /** Current filters as a query string, without page. */
  query: string;
  title: string;
  description: string;
}) {
  const { t } = useT();
  const scopeName = category?.name ?? t('catalog.scopeAll');
  const crumbs = category
    ? [
        { label: t('nav.categories'), href: '/categories' },
        ...(category.parent ? [{ label: category.parent.name, href: `/categories/${category.parent.slug}` }] : []),
        { label: category.name },
      ]
    : [{ label: t('nav.categories'), href: '/categories' }, { label: t('catalog.allProducts') }];
  const chipsSource = category?.parent ? null : category; // subcategory pages link back to siblings via breadcrumb
  const allCount = category?.productCount ?? products.total;
  const brands = category?.brands ?? [];

  return (
    <div>
      {/* Hero band */}
      <section className="relative overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute left-[15%] top-[-120px] h-[380px] w-[900px] rounded-full bg-[radial-gradient(closest-side,var(--c-primary-fixed),transparent)] opacity-60" />
        <div className="relative mx-auto max-w-[1280px] px-4 pb-6 pt-6 md:px-8">
          <div className="flex justify-end">
            <Breadcrumbs items={crumbs} separator=">" />
          </div>
          <div className="mt-2 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <div className="flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1 rounded-sm bg-navy-deep px-2 py-0.5 text-[12px] font-bold uppercase text-secondary-container">
                  <Icon name="verified" filled className="!text-[14px]" /> {t('catalog.verifiedPricing')}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-sm bg-surface-container px-2 py-0.5 text-[12px] font-semibold text-on-surface">
                  <span className="h-1.5 w-1.5 rounded-full bg-success-dot" /> {t('catalog.liveStock')}
                </span>
                <span className="rounded-sm bg-surface-container-highest px-2 py-0.5 text-[12px] font-semibold text-on-surface">{t('catalog.svatApproved')}</span>
              </div>
              <h1 className="mt-2 text-headline-lg-mobile text-primary md:text-headline-lg">{title}</h1>
              <p className="mt-1 max-w-[760px] text-[15px] leading-[22px] text-on-surface-variant">{description}</p>
            </div>
            <div className="flex gap-4">
              <Stat icon="inventory_2" value={String(allCount)} label={t('catalog.activeSkus')} />
              <Stat icon="local_shipping" value="24h" label={t('catalog.metroDispatch')} />
            </div>
          </div>

          {chipsSource && chipsSource.subcategories.length > 0 && (
            <nav className="no-scrollbar mt-6 flex gap-2 overflow-x-auto pb-1" aria-label={t('catalog.subcategories')}>
              <Link href={`/categories/${chipsSource.slug}`} className="flex shrink-0 items-center gap-1.5 rounded-full bg-navy-deep px-4 py-1.5 text-[13px] font-semibold text-on-navy">
                <Icon name="apps" className="!text-[16px]" /> {t('catalog.allIn', { name: chipsSource.name, count: allCount })}
              </Link>
              {chipsSource.subcategories.map((s) => (
                <Link key={s.slug} href={`/categories/${s.slug}`} className="flex shrink-0 items-center gap-1.5 rounded-full border border-outline-variant/40 bg-surface-container-lowest px-4 py-1.5 text-[13px] font-semibold text-on-surface hover:bg-surface-container-low">
                  <Icon name={s.icon ?? 'label'} className="!text-[16px]" /> {s.name} ({s.productCount})
                </Link>
              ))}
            </nav>
          )}
        </div>
      </section>

      <div className="mx-auto max-w-[1280px] px-4 md:px-8">
        <Suspense>
          <ListingFilterBar scopeName={scopeName} brands={brands} total={products.total} shown={Math.min(products.pageSize, products.items.length)} />
          <div className="mt-6 mb-5">
            <ActiveFilters brands={brands} />
          </div>
          <ProductGrid key={`${query}|${products.page}`} initial={products} query={query} variant="listing" />
        </Suspense>
        <PalletBanner />
      </div>
    </div>
  );
}

function Stat({ icon, value, label }: { icon: string; value: string; label: string }) {
  return (
    <div className="flex items-center gap-3 rounded-lg bg-surface-container-lowest px-4 py-3 shadow-card">
      <span className="flex h-9 w-9 items-center justify-center rounded bg-surface-container text-primary">
        <Icon name={icon} />
      </span>
      <span>
        <span className="block text-[20px] font-bold leading-6 text-primary [font-family:var(--font-display)]">{value}</span>
        <span className="block text-[12px] font-semibold text-on-surface-variant">{label}</span>
      </span>
    </div>
  );
}
