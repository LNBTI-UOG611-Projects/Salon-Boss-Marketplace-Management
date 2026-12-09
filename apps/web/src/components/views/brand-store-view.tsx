'use client';

import type { BrandDetailDto, Paginated, ProductDto } from '@bossone/shared';
import { Suspense } from 'react';
import { BrandTile } from '../catalog/brand-cards';
import { ProductGrid, StoreFilterBar } from '../catalog/listing-controls';
import { useT } from '@/i18n/provider';
import { Icon } from '../ui';
import { Breadcrumbs } from './page-states';

const HIGHLIGHT_ICONS = ['public', 'bolt', 'layers', 'verified', 'local_shipping'];

/** Brand store page, used for every brand. */
export function BrandStoreView({ brand, products, query }: { brand: BrandDetailDto; products: Paginated<ProductDto>; query: string }) {
  const { t } = useT();
  const caption = brand.name.split(' ').slice(-1)[0];
  return (
    <div>
      <div className="border-b border-outline-variant/40 bg-surface-container-lowest/80 backdrop-blur">
        <div className="mx-auto max-w-[1280px] px-4 py-2 md:px-8">
          <Breadcrumbs items={[{ label: t('nav.brands'), href: '/brands' }, { label: brand.name }]} />
        </div>
      </div>

      {/* Brand header */}
      <section className="bg-surface-container-low/80">
        <div className="mx-auto grid max-w-[1280px] gap-6 px-4 py-8 md:px-8 lg:grid-cols-[1fr_320px] lg:items-start">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
            <BrandTile brand={{ ...brand, tileStyle: 'DARK' }} size={80} caption={caption.length <= 10 ? caption : undefined} />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-headline-lg-mobile text-primary md:text-headline-lg">{brand.name}</h1>
                {brand.partnerBadges.map((b, i) => (
                  <span key={b} className={`inline-flex items-center gap-1 rounded-sm px-2 py-0.5 text-[12px] font-semibold ${i === 0 ? 'bg-secondary-fixed text-on-secondary-fixed-variant' : 'bg-surface-container-highest text-on-surface'}`}>
                    {i === 0 && <Icon name="verified" className="!text-[15px]" />} {b}
                  </span>
                ))}
              </div>
              <p className="mt-2 max-w-[520px] text-[15px] leading-[23px] text-on-surface-variant">{brand.description}</p>
              {brand.highlights.length > 0 && (
                <div className="mt-3 flex max-w-[520px] flex-wrap gap-2">
                  {brand.highlights.map((h, i) => (
                    <span key={h} className="inline-flex items-center gap-1 rounded-sm bg-surface-container px-2 py-1 text-[13px] font-semibold text-on-surface">
                      <Icon name={HIGHLIGHT_ICONS[i % HIGHLIGHT_ICONS.length]} className="!text-[15px]" /> {h}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <aside className="rounded-lg bg-surface-container-lowest p-4 shadow-card">
            <h2 className="flex items-center gap-2 text-[14px] font-bold text-on-surface">
              <Icon name="fact_check" className="!text-[18px] text-secondary" /> {t('catalog.verifyTitle')}
            </h2>
            <p className="mt-2 text-[13px] leading-[17px] text-on-surface-variant">
              {t('catalog.verifyBody')}
            </p>
            <div className="mt-3 flex justify-between text-[12px] font-semibold">
              <span className="text-on-surface-variant">{t('catalog.svatApplicable')}</span>
              <span className="text-on-surface">{t('catalog.islandwide')}</span>
            </div>
          </aside>
        </div>
      </section>

      {/* Filters */}
      <div className="border-y border-outline-variant/40 bg-surface-container-lowest/90 backdrop-blur">
        <div className="mx-auto max-w-[1280px] px-4 py-3 md:px-8">
          <Suspense>
            <StoreFilterBar brandName={brand.name} total={products.total} />
          </Suspense>
        </div>
      </div>

      <div className="mx-auto max-w-[1280px] px-4 pt-6 md:px-8">
        <Suspense>
          <ProductGrid key={`${query}|${products.page}`} initial={products} query={query} variant="store" />
        </Suspense>

        {brand.specSheetUrl && (
          <section className="mt-10 flex flex-col gap-4 rounded-lg bg-surface-container-low p-4 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-navy-deep text-secondary-container">
                <Icon name="picture_as_pdf" />
              </span>
              <div>
                <p className="text-[13px] font-bold text-on-surface">Download {brand.name} Commercial Spec Sheet</p>
                {brand.specSheetNote && <p className="text-[13px] text-on-surface-variant">{brand.specSheetNote}</p>}
              </div>
            </div>
            <a href={brand.specSheetUrl} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 rounded bg-navy-deep px-4 py-2.5 text-label-md text-on-navy">
              <Icon name="download" className="!text-[16px]" /> Download Technical Specs
            </a>
          </section>
        )}
      </div>
    </div>
  );
}
