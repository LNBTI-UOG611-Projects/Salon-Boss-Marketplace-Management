'use client';

import type { CategorySummaryDto, HomeDto, Paginated, ProductDto } from '@bossone/shared';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '@/i18n/provider';
import { apiFetch } from '@/lib/api';
import { WholesaleProductCard } from '../catalog/wholesale-card';
import { Icon } from '../ui';

const PAGE_SIZE = 100;
const HAIR_WORDS = ['hair', 'shampoo', 'condition', 'treatment', 'colour', 'color', 'styling'];
const NON_HAIR_WORDS = [
  'electrical',
  'equipment',
  'furniture',
  'chair',
  'scissor',
  'razor',
  'disposable',
  'nail',
  'skin-care',
  'skincare',
  'barber',
];
const HAIR_SLUGS = new Set([
  'hair-care',
  'hair-colour',
  'hair-color',
  'hair-color-technical',
  'shampoo',
  'shampoos',
  'conditioner',
  'conditioners',
  'treatments',
  'hair-treatments',
  'hair-styling',
  'styling',
  'colour',
  'developers',
  'bleach',
  'perm-straightening',
  'serums',
  'hair-oil',
  'hair-oils',
  'hair-mask',
]);

const isHairCategory = (category: Pick<CategorySummaryDto, 'slug' | 'name'>) => {
  const text = `${category.slug} ${category.name}`.toLowerCase();
  return (
    !NON_HAIR_WORDS.some((word) => text.includes(word)) &&
    (HAIR_SLUGS.has(category.slug) || HAIR_WORDS.some((word) => text.includes(word)))
  );
};

export const isGuestHairProduct = (product: ProductDto) =>
  !!product.category && isHairCategory(product.category);

const cache = new Map<string, { expiresAt: number; products: ProductDto[] }>();
const requests = new Map<string, Promise<ProductDto[]>>();

async function fetchGuestHairProducts(
  categories: CategorySummaryDto[],
  signal: AbortSignal,
): Promise<ProductDto[]> {
  const eligible = categories.filter(isHairCategory);
  const cacheKey = eligible
    .map((category) => category.slug)
    .sort()
    .join('|');
  const saved = cache.get(cacheKey);
  if (saved && saved.expiresAt > Date.now()) return saved.products;
  let request = requests.get(cacheKey);
  if (!request) {
    request = (async () => {
      const pages = await Promise.all(
        eligible.map(async (category) => {
          const collected: ProductDto[] = [];
          let page = 1;
          let total = 0;
          do {
            const result = await apiFetch<Paginated<ProductDto>>(
              `/products?category=${encodeURIComponent(category.slug)}&page=${page}&pageSize=${PAGE_SIZE}&sort=featured`,
            );
            collected.push(...result.items);
            total = result.total;
            page += 1;
          } while (collected.length < total);
          return collected;
        }),
      );
      const unique = new Map<string, ProductDto>();
      for (const product of pages.flat()) {
        // Public catalogue queries enforce approved/priced/visible status; this
        // client-side check narrows those results to the requested hair scope.
        if (isGuestHairProduct(product)) unique.set(product.id, product);
      }
      const products = [...unique.values()];
      cache.set(cacheKey, { expiresAt: Date.now() + 5 * 60_000, products });
      return products;
    })().finally(() => requests.delete(cacheKey));
    requests.set(cacheKey, request);
  }
  const products = await request;
  return signal.aborted ? [] : products;
}

function useColumns() {
  const [columns, setColumns] = useState(2);
  useEffect(() => {
    const update = () => {
      const width = window.innerWidth;
      setColumns(width >= 1280 ? 5 : width >= 1024 ? 4 : width >= 768 ? 3 : 2);
    };
    update();
    window.addEventListener('resize', update, { passive: true });
    return () => window.removeEventListener('resize', update);
  }, []);
  return columns;
}

export function GuestProductCarousel({
  data,
  excludedIds = new Set<string>(),
}: {
  data: HomeDto;
  excludedIds?: ReadonlySet<string>;
}) {
  const { t } = useT();
  const columns = useColumns();
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [page, setPage] = useState(0);
  const [interacting, setInteracting] = useState(false);
  const [hovered, setHovered] = useState(false);
  const mobileRailRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(false);
    fetchGuestHairProducts(data.categories, controller.signal)
      .then(setProducts)
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [data.categories, retry]);

  const available = useMemo(
    () => products.filter((product) => !excludedIds.has(product.id)),
    [products, excludedIds],
  );
  const groupCount = Math.ceil(available.length / columns);
  useEffect(
    () => setPage((current) => (groupCount === 0 ? 0 : current % groupCount)),
    [groupCount],
  );

  const move = useCallback(
    (direction: -1 | 1) => {
      if (groupCount < 2) return;
      setPage((current) => (current + direction + groupCount) % groupCount);
      setInteracting(true);
      window.setTimeout(() => setInteracting(false), 10_000);
    },
    [groupCount],
  );

  useEffect(() => {
    if (
      interacting ||
      hovered ||
      groupCount < 2 ||
      window.innerWidth < 768 ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;
    const timer = window.setInterval(
      () => setPage((current) => (current + 1) % groupCount),
      10_000,
    );
    return () => window.clearInterval(timer);
  }, [groupCount, hovered, interacting]);

  useEffect(() => {
    if (
      available.length < 2 ||
      window.innerWidth >= 768 ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;
    const timer = window.setInterval(() => {
      const rail = mobileRailRef.current;
      if (!rail) return;
      const next = rail.scrollLeft + rail.clientWidth * 0.82;
      rail.scrollTo({
        left: next >= rail.scrollWidth - rail.clientWidth - 8 ? 0 : next,
        behavior: 'smooth',
      });
    }, 8000);
    return () => window.clearInterval(timer);
  }, [available.length, interacting]);

  const shown = available.slice(page * columns, page * columns + columns);
  return (
    <section
      role="region"
      aria-labelledby="guest-discovery-title"
      aria-roledescription="carousel"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setHovered(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setHovered(false);
      }}
    >
      <div className="guest-product-header flex flex-wrap items-end justify-between gap-4">
        <div className="guest-product-copy">
          <p className="text-label-md uppercase tracking-[0.1em] text-brand-blue">
            {t('home.byBrandEyebrow')}
          </p>
          <h2
            id="guest-discovery-title"
            className="mt-2 font-display text-[28px] font-bold leading-tight text-on-surface md:text-[38px]"
          >
            {t('home.discoveryTitle')}
          </h2>
          <p className="mt-2 text-body-md text-on-surface-variant">{t('home.byBrandNote')}</p>
        </div>
        <div className="guest-product-actions flex shrink-0 items-center gap-2">
          <Link
            href="/products"
            aria-label={t('nav.search')}
            className="neu-icon flex h-11 w-11 items-center justify-center rounded-xl text-on-surface"
          >
            <Icon name="search" />
          </Link>
          <button
            type="button"
            onClick={() => move(-1)}
            disabled={groupCount < 2}
            aria-label={t('home.scrollPrev')}
            className="neu-icon flex h-11 w-11 items-center justify-center rounded-xl text-on-surface disabled:opacity-40"
          >
            <Icon name="chevron_left" />
          </button>
          <button
            type="button"
            onClick={() => move(1)}
            disabled={groupCount < 2}
            aria-label={t('home.scrollNext')}
            className="neu-icon flex h-11 w-11 items-center justify-center rounded-xl text-on-surface disabled:opacity-40"
          >
            <Icon name="chevron_right" />
          </button>
        </div>
      </div>

      {error ? (
        <div
          className="mt-7 rounded-2xl border border-border bg-surface-container-lowest p-8 text-center"
          role="alert"
        >
          <p className="text-body-md text-on-surface-variant">{t('common.networkError')}</p>
          <button
            type="button"
            onClick={() => setRetry((value) => value + 1)}
            className="mt-3 min-h-10 text-label-lg text-brand-blue hover:underline"
          >
            {t('common.retry')}
          </button>
        </div>
      ) : loading ? (
        <div
          className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 md:gap-5"
          aria-label={t('common.loading')}
        >
          {Array.from({ length: columns }, (_, index) => (
            <div
              key={index}
              className="aspect-[0.68] animate-pulse rounded-2xl border border-border bg-surface-container"
            />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <p className="mt-7 rounded-2xl border border-border bg-surface-container-lowest p-8 text-center text-body-md text-on-surface-variant">
          {t('home.noProducts')}
        </p>
      ) : (
        <>
          <div
            key={page}
            role="group"
            aria-roledescription="slide"
            aria-label={`${page + 1} of ${groupCount}`}
            className="guest-product-carousel-in mt-7 hidden grid-cols-2 items-stretch gap-3 sm:grid-cols-3 lg:grid xl:grid-cols-5 md:gap-5"
          >
            {shown.map((product, index) => (
              <div
                key={product.id}
                className="min-w-0"
                style={{ animationDelay: `${index * 45}ms` }}
              >
                <WholesaleProductCard product={product} className="h-full" />
              </div>
            ))}
          </div>
          <div
            ref={mobileRailRef}
            className="m-guest-product-rail mt-7 md:hidden"
            role="group"
            aria-label={t('home.discoveryTitle')}
            onPointerDown={() => setInteracting(true)}
            onPointerUp={() => window.setTimeout(() => setInteracting(false), 2500)}
          >
            <div className="m-guest-product-track">
              {available.map((product) => (
                <div key={product.id} className="m-guest-product-item">
                  <WholesaleProductCard product={product} className="h-full" />
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {groupCount > 1 && !loading && !error && (
        <div className="guest-product-progress mt-6 hidden items-center gap-3 md:flex">
          <div
            className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-container"
            role="progressbar"
            aria-label={t('home.carouselProgress')}
            aria-valuemin={0}
            aria-valuemax={groupCount}
            aria-valuenow={page + 1}
          >
            <div
              className="h-full rounded-full bg-brand-blue transition-[width] duration-300"
              style={{ width: `${((page + 1) / groupCount) * 100}%` }}
            />
          </div>
          <span className="min-w-[4.5rem] text-right text-label-md tabular text-on-surface-variant">
            {t('home.carouselPage', { current: page + 1, total: groupCount })}
          </span>
        </div>
      )}
      <div className="sr-only" aria-live="polite">
        {groupCount > 0 ? t('home.carouselPage', { current: page + 1, total: groupCount }) : ''}
      </div>
    </section>
  );
}
