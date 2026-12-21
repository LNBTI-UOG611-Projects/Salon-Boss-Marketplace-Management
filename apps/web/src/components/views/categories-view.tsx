'use client';

import type { CategorySummaryDto } from '@bossone/shared';
import { useMemo, useState } from 'react';
import { useT } from '@/i18n/provider';
import { CategoryCard } from '../catalog/category-cards';
import { Icon } from '../ui';
import { TenderBanner } from './banners';
import { Breadcrumbs } from './page-states';

/** "Product Categories Desktop" design. Filtering runs in the browser (there are only a few categories). */
export function CategoriesView({ categories }: { categories: CategorySummaryDto[] }) {
  const { t } = useT();
  const [text, setText] = useState('');
  const [group, setGroup] = useState<string>('ALL');
  const groups = useMemo(() => [...new Set(categories.map((c) => c.groupName).filter((g): g is string => !!g))], [categories]);

  const shown = categories.filter((c) => {
    if (group !== 'ALL' && c.groupName !== group) return false;
    const q = text.trim().toLowerCase();
    return !q || [c.name, c.description, c.shortDescription, c.badge, ...c.topBrands].some((t) => t?.toLowerCase().includes(q));
  });

  return (
    <div className="mx-auto max-w-[1280px] px-4 pt-6 md:px-8">
      <Breadcrumbs items={[{ label: t('nav.categories') }]} separator=">" />

      <div className="mt-3 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-1 rounded-sm bg-navy-deep px-2 py-0.5 text-[12px] font-bold uppercase text-secondary-container">
              <Icon name="grid_view" className="!text-[14px]" /> {t('catalog.categoryCount', { count: categories.length })}
            </span>
            <span className="rounded-sm bg-secondary-fixed px-2 py-0.5 text-[12px] font-bold uppercase text-on-secondary-fixed-variant">{t('catalog.directImporter')}</span>
          </div>
          <h1 className="mt-2 text-headline-lg-mobile text-primary md:text-headline-lg">{t('catalog.categoriesTitle')}</h1>
          <p className="mt-1 max-w-[640px] text-[15px] leading-[22px] text-on-surface-variant">
            {t('catalog.categoriesSubtitle')}
          </p>
        </div>

        <div className="w-full lg:w-[384px]">
          <label className="flex h-10 items-center gap-2 rounded bg-surface-container-lowest px-4 shadow-card">
            <Icon name="filter_list" className="!text-[18px] text-on-surface-variant" />
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t('catalog.filterCategories')} aria-label={t('catalog.filterCategoriesLabel')} className="min-w-0 flex-1 bg-transparent text-body-md placeholder:text-outline focus:outline-none" />
          </label>
          <div className="mt-2 flex flex-wrap gap-2">
            {[{ value: 'ALL', label: t('catalog.allCount', { count: categories.length }) }, ...groups.map((g) => ({ value: g, label: g }))].map((g) => (
              <button
                key={g.value}
                onClick={() => setGroup(g.value)}
                className={`rounded-sm px-2.5 py-1 text-[12px] font-semibold transition ${group === g.value ? 'bg-navy-deep text-on-navy' : 'bg-surface-container-highest text-on-surface hover:bg-surface-container-high'}`}
              >
                {g.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {shown.length ? (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:mt-6 sm:gap-6 xl:grid-cols-3">
          {shown.map((c) => (
            <CategoryCard key={c.id} category={c} />
          ))}
        </div>
      ) : (
        <div className="mt-6 flex flex-col items-center rounded-lg bg-surface-container-lowest p-12 text-center shadow-card">
          <Icon name="search_off" className="!text-[40px] text-outline" />
          <h2 className="mt-3 text-headline-sm text-primary">{t('catalog.noCategoriesTitle')}</h2>
          <p className="mt-1 max-w-md text-body-md text-on-surface-variant">{t('catalog.noCategoriesText')}</p>
          <button onClick={() => { setText(''); setGroup('ALL'); }} className="mt-4 rounded bg-secondary-container px-4 py-2 text-label-lg text-on-secondary-container">{t('catalog.resetFilter')}</button>
        </div>
      )}

      <TenderBanner />
    </div>
  );
}
