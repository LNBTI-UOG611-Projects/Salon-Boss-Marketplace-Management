'use client';

/* eslint-disable @next/next/no-img-element */
import type { CategorySummaryDto } from '@bossone/shared';
import Link from 'next/link';
import { useT } from '@/i18n/provider';
import type { TFunction } from '@/i18n/translate';
import { Icon } from '../ui';

/** "12 SKUs" style count of products customers can buy. */
function skuLabel(t: TFunction, count: number): string {
  if (count === 0) return t('catalog.comingSoon');
  return count === 1 ? t('catalog.skuOne') : t('catalog.skus', { count });
}

/** Large image card from the "Product Categories" design. Compact two-up tile on phones. */
export function CategoryCard({ category }: { category: CategorySummaryDto }) {
  const { t } = useT();
  const href = `/categories/${category.slug}`;
  return (
    <article className="flex flex-col overflow-hidden rounded-lg bg-surface-container-lowest shadow-card">
      <Link href={href} className="relative block aspect-[389/208] overflow-hidden bg-surface-container-low" tabIndex={-1} aria-hidden>
        {category.imageUrl && <img src={category.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover transition duration-500 hover:scale-[1.03]" />}
        <span className="absolute right-1.5 top-1.5 inline-flex items-center gap-1 rounded-sm bg-navy-deep px-1.5 py-0.5 text-[11px] font-bold text-on-navy sm:right-2 sm:top-2 sm:px-2 sm:py-1 sm:text-[12px]">
          <Icon name={category.icon ?? 'inventory_2'} className="!text-[15px] text-secondary-container" /> {skuLabel(t, category.productCount)}
        </span>
        {category.badge && (
          <span className="absolute bottom-1.5 left-1.5 rounded-sm bg-surface-container-lowest px-2 py-0.5 text-[10px] sm:bottom-2 sm:left-2 sm:px-2.5 sm:py-1 sm:text-[11px] font-semibold uppercase tracking-[0.03em] text-on-surface">{category.badge}</span>
        )}
      </Link>
      <div className="flex flex-1 flex-col p-3 sm:p-6">
        <Link href={href} className="flex items-center justify-between gap-3">
          <h2 className="text-[15px] font-semibold leading-tight text-primary sm:text-headline-sm">{category.name}</h2>
          <Icon name="arrow_forward" className="hidden text-secondary-container sm:inline" />
        </Link>
        <p className="mt-2 line-clamp-2 hidden text-[15px] sm:block leading-[22px] text-on-surface-variant">{category.description}</p>
        <div className="mt-auto flex items-end justify-between gap-3 pt-3 sm:pt-6">
          <p className="hidden text-[11px] sm:block font-semibold uppercase leading-4 tracking-[0.04em] text-on-surface-variant">
            {category.topBrands.length ? category.topBrands.join(' • ') : t('catalog.newLines')}
          </p>
          <Link href={href} className="w-full shrink-0 rounded-sm bg-secondary-container px-3 py-2 text-center text-[12px] sm:w-auto font-bold text-on-secondary-container hover:brightness-95">
            {t('catalog.exploreCategory')} →
          </Link>
        </div>
      </div>
    </article>
  );
}
