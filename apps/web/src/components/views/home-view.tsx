'use client';
/* eslint-disable @next/next/no-img-element */
import type {
  BrandSummaryDto,
  CategorySummaryDto,
  HomeDto,
  Paginated,
  ProductDto,
  PublicBannerDto,
} from '@bossone/shared';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useT } from '@/i18n/provider';
import type { TKey } from '@/i18n/translate';
import { apiFetch } from '@/lib/api';
import { WholesaleProductCard } from '../catalog/wholesale-card';
import { Icon } from '../ui';
import { MobileEntryHero } from './mobile-entry';
import { GuestProductCarousel, isGuestHairProduct } from './guest-product-carousel';
import { MobilePicks } from './mobile-picks';

const SLIDES = [
  '/storefront/hero-salon-1.jpg',
  '/storefront/hero-salon-2.jpg',
  '/storefront/hero-backbar.jpg',
];
const SLIDE_MS = 7000;

/** "Guest Homepage" (G01) design — desktop + tablet. Phones get the M-E01/M-M01 screens. */
export function HomeView({
  data,
  showHero = true,
  guestBanners = [],
}: {
  data: HomeDto;
  showHero?: boolean;
  guestBanners?: PublicBannerDto[];
}) {
  if (!showHero) return <GuestHome data={data} banners={guestBanners} />;
  return (
    <>
      {/* Staff retain the existing shared catalogue landing view. */}
      <div className="md:hidden">
        <MobileEntryHero />
        <MobilePicks data={data} />
      </div>

      {/* Tablet and up: the existing shared home view is unchanged for staff. */}
      <div className="hidden md:block">
        <Hero stats={data.stats} />
        <BrandStrip brands={data.featuredBrands} />
        <div
          className={`mx-auto max-w-[1280px] space-y-20 px-4 md:px-6 ${showHero ? 'pt-16' : 'pt-8'}`}
        >
          <ProductsByBrand
            brands={data.featuredBrands.filter((b) => b.productCount > 0)}
            initial={data.featuredProducts}
          />
          <Departments categories={data.categories} />
          {data.newArrivals.length > 0 && <NewArrivals products={data.newArrivals} />}
          <HowItWorks />
        </div>
      </div>
    </>
  );
}

function GuestHome({ data, banners }: { data: HomeDto; banners: PublicBannerDto[] }) {
  const newArrivals = data.newArrivals.filter(isGuestHairProduct).slice(0, 4);
  const guestData = { ...data, newArrivals };
  const newArrivalIds = new Set(newArrivals.map((product) => product.id));
  return (
    <>
      <div className="hidden md:block">
        <Hero stats={data.stats} banners={banners} guest />
      </div>
      <div className="md:hidden">
        <MobileEntryHero />
        <MobilePicks data={guestData} guestMode />
      </div>
      <div className="hidden md:block">
        <BrandStrip brands={data.featuredBrands} />
        <div className="mx-auto max-w-[1280px] space-y-14 px-4 pb-16 pt-10 md:px-6 md:pb-24 md:pt-14">
          <GuestProductCarousel data={data} excludedIds={newArrivalIds} />
          {newArrivals.length > 0 && <NewArrivals products={newArrivals} />}
          <HowItWorks />
        </div>
      </div>
    </>
  );
}

/* ================= Hero ================= */

function Hero({
  stats,
  banners = [],
  guest = false,
}: {
  stats?: HomeDto['stats'];
  banners?: PublicBannerDto[];
  guest?: boolean;
}) {
  const { t } = useT();
  const [active, setActive] = useState(0);
  const [hovered, setHovered] = useState(false);
  const slides = banners
    .filter((banner) => banner.imageUrl || banner.mobileImageUrl)
    .map((banner) => ({
      id: banner.id,
      image: banner.imageUrl ?? banner.mobileImageUrl ?? '',
      mobileImage: banner.mobileImageUrl,
      heading: banner.heading,
      description: banner.description,
      href: banner.linkUrl,
    }));
  const fallbackSlides = SLIDES.map((image, index) => ({
    id: image,
    image,
    mobileImage: null,
    heading: '',
    description: '',
    href: '',
    fallbackIndex: index,
  }));
  const items = slides.length ? slides : fallbackSlides;

  useEffect(() => {
    if (
      hovered ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      items.length < 2
    )
      return;
    const timer = window.setInterval(
      () => setActive((i) => (i + 1) % items.length),
      guest ? 5000 : SLIDE_MS,
    );
    return () => window.clearInterval(timer);
  }, [guest, items.length, hovered]);

  useEffect(() => setActive((i) => i % items.length), [items.length]);
  const go = (i: number) => setActive((i + items.length) % items.length);

  return (
    <section
      className={`${guest ? 'guest-home-hero ' : ''}relative overflow-x-clip`}
      aria-labelledby="home-hero-title"
    >
      <div
        className={
          guest
            ? 'mx-auto grid max-w-[1280px] grid-cols-[minmax(0,1fr)] items-center gap-7 px-4 pb-10 pt-7 md:gap-10 md:px-6 md:pb-14 md:pt-12 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:gap-14 lg:pb-20 lg:pt-16'
            : 'mx-auto grid max-w-[1280px] grid-cols-[minmax(0,1fr)] items-center gap-12 px-4 pb-14 pt-8 md:px-6 md:pt-12 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:gap-12 lg:pb-20 lg:pt-16'
        }
      >
        <div className="hero-copy">
          <p className="hero-eyebrow inline-flex items-center gap-2 rounded-full py-1.5 pl-1.5 pr-3.5 text-[12.5px] font-semibold uppercase tracking-[0.12em]">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gold text-[#3d2c00]">
              <Icon name="verified" filled className="!text-[14px]" />
            </span>
            {t('home.heroEyebrow')}
          </p>
          <h1
            id="home-hero-title"
            className={
              guest
                ? 'hero-title mt-5 font-display text-[34px] font-extrabold leading-[1.04] tracking-[-0.038em] sm:text-[38px] lg:text-[46px] xl:text-[52px]'
                : 'hero-title mt-6 font-display text-[42px] font-extrabold leading-[1.02] tracking-[-0.038em] md:text-[58px] xl:text-[62px]'
            }
          >
            <span className="block">{t('home.heroLine1')}</span>
            <span className="block">{t('home.heroLine2')}</span>
            <span className="hero-grad block pb-1">{t('home.heroLine3')}</span>
          </h1>
          <p className="mt-6 max-w-[520px] text-[17px] leading-7 text-on-surface-variant md:text-[18px] md:leading-8">
            {t('home.heroBody')}
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/products"
              className="hero-primary group inline-flex h-[52px] items-center gap-3 rounded-2xl pl-6 pr-2 text-[16px] font-semibold"
            >
              {t('home.exploreProducts')}
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 transition-transform duration-300 group-hover:translate-x-0.5">
                <Icon name="arrow_forward" className="!text-[18px]" />
              </span>
            </Link>
            <Link
              href={guest ? '/register' : '/brands'}
              className="hero-secondary inline-flex h-[52px] items-center gap-2 rounded-2xl px-6 text-[16px] font-semibold"
            >
              {guest ? t('home.createAccount') : t('home.exploreBrands')}
            </Link>
          </div>
          {!guest && stats && stats.products > 0 && (
            <dl className="mt-10 flex flex-wrap gap-x-8 gap-y-4">
              <div className="hero-stat">
                <dt className="text-label-md text-on-surface-variant">{t('home.statProducts')}</dt>
                <dd className="font-display text-[28px] font-bold tracking-[-0.03em] text-on-surface">
                  {stats.products.toLocaleString('en-LK')}+
                </dd>
              </div>
              <div className="hero-stat">
                <dt className="text-label-md text-on-surface-variant">{t('home.statBrands')}</dt>
                <dd className="font-display text-[28px] font-bold tracking-[-0.03em] text-on-surface">
                  {stats.brands}
                </dd>
              </div>
              <div className="hero-stat">
                <dt className="text-label-md text-on-surface-variant">{t('home.statDelivery')}</dt>
                <dd className="flex items-center gap-1.5 font-display text-[28px] font-bold tracking-[-0.03em] text-on-surface">
                  <Icon name="local_shipping" className="!text-[26px] text-brand-blue" />{' '}
                  {t('home.statDeliveryValue')}
                </dd>
              </div>
            </dl>
          )}
        </div>

        <div
          className="hero-visual relative mx-auto w-full max-w-[600px] lg:mx-0"
          role="region"
          aria-label={t('home.heroEyebrow')}
          aria-roledescription="carousel"
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          onFocusCapture={() => setHovered(true)}
          onBlurCapture={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null))
              setHovered(false);
          }}
        >
          <span aria-hidden className="hero-accent" />
          <span aria-hidden className="hero-dots" />
          <div
            className={`hero-frame relative aspect-[5/4] overflow-hidden ${guest ? 'rounded-[22px] md:rounded-[28px]' : 'rounded-[28px]'}`}
          >
            {items.map((slide, i) => (
              <picture
                key={slide.id}
                className="hero-slide absolute inset-0 h-full w-full"
                style={{ opacity: i === active ? 1 : 0 }}
                aria-hidden={i !== active}
              >
                {slide.mobileImage && (
                  <source media="(max-width: 767px)" srcSet={slide.mobileImage} />
                )}
                <img
                  src={slide.image}
                  alt=""
                  className="h-full w-full object-cover"
                  fetchPriority={i === 0 ? 'high' : 'low'}
                  decoding="async"
                />
              </picture>
            ))}
            <div
              aria-hidden
              className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/45 to-transparent"
            />
            <div className="absolute inset-x-4 bottom-4 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                {items.map((slide, i) => (
                  <button
                    key={slide.id}
                    onClick={() => go(i)}
                    aria-label={t('home.goToSlide', { n: i + 1 })}
                    aria-current={i === active}
                    className={`h-1.5 rounded-full transition-all duration-500 ${i === active ? 'w-8 bg-white' : 'w-3 bg-white/55 hover:bg-white/80'}`}
                  />
                ))}
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => go(active - 1)}
                  className="hero-nav flex h-10 w-10 items-center justify-center rounded-xl"
                  aria-label={t('home.prevSlide')}
                >
                  <Icon name="chevron_left" />
                </button>
                <button
                  onClick={() => go(active + 1)}
                  className="hero-nav flex h-10 w-10 items-center justify-center rounded-xl"
                  aria-label={t('home.nextSlide')}
                >
                  <Icon name="chevron_right" />
                </button>
              </div>
            </div>
          </div>

          {items[active]?.heading && (
            <div key={items[active].id} className="rise-in mt-4 min-h-[5.5rem] px-1">
              {items[active].href ? (
                <Link
                  href={items[active].href}
                  className="font-display text-title-lg font-semibold text-on-surface hover:text-brand-blue"
                >
                  {items[active].heading}
                </Link>
              ) : (
                <p className="font-display text-title-lg font-semibold text-on-surface">
                  {items[active].heading}
                </p>
              )}
              {items[active].description && (
                <p className="mt-1 line-clamp-2 text-body-md leading-6 text-on-surface-variant">
                  {items[active].description}
                </p>
              )}
            </div>
          )}
          {!guest && (
            <div className="hero-chip hero-chip-a absolute -left-3 top-8 hidden items-center gap-3 rounded-2xl py-2.5 pl-2.5 pr-4 sm:flex md:-left-8">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#e8f7ee] text-[#16794a] dark:bg-[#16794a]/25 dark:text-[#7fe0a9]">
                <Icon name="verified" filled className="!text-[20px]" />
              </span>
              <span className="leading-tight">
                <span className="block text-[14px] font-semibold text-on-surface">
                  {t('home.chipGenuine')}
                </span>
                <span className="block text-[12px] text-on-surface-variant">
                  {t('home.chipGenuineSub')}
                </span>
              </span>
            </div>
          )}
          {!guest && (
            <div className="hero-chip hero-chip-b absolute -right-2 bottom-20 hidden items-center gap-3 rounded-2xl py-2.5 pl-2.5 pr-4 sm:flex md:-right-6">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold/25 text-[#8a6100] dark:text-gold">
                <Icon name="sell" className="!text-[20px]" />
              </span>
              <span className="leading-tight">
                <span className="block text-[14px] font-semibold text-on-surface">
                  {t('home.chipTiers')}
                </span>
                <span className="block text-[12px] text-on-surface-variant">
                  {t('home.chipTiersSub')}
                </span>
              </span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

/* ================= Brand strip ================= */

function BrandWordmark({ brand }: { brand: BrandSummaryDto }) {
  return brand.logoUrl ? (
    <img
      src={brand.logoUrl}
      alt={brand.name}
      className="h-8 w-auto object-contain opacity-80 grayscale transition hover:opacity-100 hover:grayscale-0"
    />
  ) : (
    <span className="brand-word whitespace-nowrap font-display text-[21px] font-bold tracking-[-0.02em]">
      {brand.wordmark}
    </span>
  );
}

function BrandStrip({ brands }: { brands: BrandSummaryDto[] }) {
  const { t } = useT();
  if (brands.length === 0) return null;
  const loop = [...brands, ...brands];
  return (
    <section className="brand-strip border-y" aria-label={t('home.brandStrip')}>
      <div className="mx-auto flex max-w-[1280px] items-center gap-6 px-4 py-5 md:px-6">
        <p className="hidden shrink-0 items-center gap-2 text-[12.5px] font-semibold uppercase tracking-[0.12em] text-on-surface-variant md:flex">
          <Icon name="verified" filled className="!text-[16px] text-brand-blue" />{' '}
          {t('home.brandStrip')}
        </p>
        <div className="marquee min-w-0 flex-1 overflow-hidden">
          <ul className="marquee-track items-center gap-14 pr-14">
            {loop.map((b, i) => (
              <li key={`${b.id}-${i}`} aria-hidden={i >= brands.length}>
                <Link
                  href={`/brands/${b.slug}`}
                  tabIndex={i >= brands.length ? -1 : undefined}
                  aria-label={b.name}
                >
                  <BrandWordmark brand={b} />
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <Link
          href="/brands"
          className="hdr-ghost hidden shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-label-lg text-on-surface sm:inline-flex"
        >
          {t('home.exploreAllBrands')} <Icon name="arrow_forward" className="!text-[16px]" />
        </Link>
      </div>
    </section>
  );
}

/* ================= Products by brand ================= */

function SectionHeading({
  id,
  eyebrow,
  note,
  title,
  children,
}: {
  id: string;
  eyebrow: string;
  note?: string;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="flex flex-wrap items-center gap-3 text-label-md uppercase tracking-[0.1em] text-brand-blue">
          {eyebrow}
          {note && (
            <span className="border-l border-border pl-3 normal-case tracking-normal text-on-surface-variant">
              {note}
            </span>
          )}
        </p>
        <h2
          id={id}
          className="mt-2 font-display text-[30px] font-bold leading-tight text-on-surface md:text-[38px]"
        >
          {title}
        </h2>
      </div>
      {children}
    </div>
  );
}

function ProductsByBrand({
  brands,
  initial,
}: {
  brands: BrandSummaryDto[];
  initial: ProductDto[];
}) {
  const { t } = useT();
  const [brand, setBrand] = useState<string | null>(null);
  const [products, setProducts] = useState<ProductDto[]>(initial);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const rail = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);

  const load = useCallback(
    async (slug: string | null) => {
      setBrand(slug);
      setError(false);
      if (!slug) {
        setProducts(initial);
        return;
      }
      setLoading(true);
      try {
        const page = await apiFetch<Paginated<ProductDto>>(
          `/products?brand=${encodeURIComponent(slug)}&pageSize=12`,
        );
        setProducts(page.items);
      } catch {
        setError(true);
      } finally {
        setLoading(false);
      }
    },
    [initial],
  );

  useEffect(() => {
    rail.current?.scrollTo({ left: 0 });
    setProgress(0);
  }, [products]);

  const scroll = (dir: 1 | -1) =>
    rail.current?.scrollBy({ left: dir * rail.current.clientWidth * 0.8, behavior: 'smooth' });
  const onScroll = () => {
    const el = rail.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setProgress(max > 0 ? el.scrollLeft / max : 1);
  };
  const current = brands.find((b) => b.slug === brand);

  return (
    <section aria-labelledby="by-brand">
      <SectionHeading
        id="by-brand"
        eyebrow={t('home.byBrandEyebrow')}
        note={t('home.byBrandNote')}
        title={t('home.byBrandTitle')}
      >
        <div
          role="tablist"
          aria-label={t('home.byBrandTitle')}
          className="neu-group no-scrollbar flex max-w-full gap-1 overflow-x-auto rounded-xl p-1"
        >
          {[
            { slug: null, name: t('home.allBrands') },
            ...brands.map((b) => ({ slug: b.slug, name: b.name })),
          ].map((b) => (
            <button
              key={b.slug ?? 'all'}
              role="tab"
              aria-selected={brand === b.slug}
              onClick={() => load(b.slug)}
              className={`shrink-0 rounded-lg px-4 py-2 text-label-lg transition ${brand === b.slug ? 'bg-brand-blue text-on-brand-blue shadow-[0_6px_14px_-8px_rgb(23_86_169/0.9)]' : 'text-on-surface-variant hover:text-on-surface'}`}
            >
              {b.name}
            </button>
          ))}
        </div>
      </SectionHeading>

      <div className="mt-6 flex items-center justify-between gap-4">
        <p className="text-body-md text-on-surface-variant" aria-live="polite">
          {loading
            ? t('common.loading')
            : current
              ? t('home.showingFor', { count: products.length, brand: current.name })
              : t('home.showingAll', { count: products.length })}
        </p>
        <div className="flex gap-2">
          <button
            onClick={() => scroll(-1)}
            className="neu-icon flex h-10 w-10 items-center justify-center rounded-xl text-on-surface"
            aria-label={t('home.scrollPrev')}
          >
            <Icon name="chevron_left" />
          </button>
          <button
            onClick={() => scroll(1)}
            className="neu-icon flex h-10 w-10 items-center justify-center rounded-xl text-on-surface"
            aria-label={t('home.scrollNext')}
          >
            <Icon name="chevron_right" />
          </button>
        </div>
      </div>

      {error ? (
        <div className="mt-6 rounded-2xl border border-border bg-surface-container-lowest p-8 text-center">
          <p className="text-body-md text-on-surface-variant">{t('common.networkError')}</p>
          <button
            onClick={() => load(brand)}
            className="mt-3 text-label-lg text-brand-blue hover:underline"
          >
            {t('common.retry')}
          </button>
        </div>
      ) : products.length === 0 && !loading ? (
        <p className="mt-6 rounded-2xl border border-border bg-surface-container-lowest p-8 text-center text-body-md text-on-surface-variant">
          {t('home.noProducts')}
        </p>
      ) : (
        <div
          ref={rail}
          onScroll={onScroll}
          className={`rail mt-6 flex gap-5 overflow-x-auto pb-2 transition-opacity ${loading ? 'opacity-50' : ''}`}
        >
          {products.map((p) => (
            <div key={p.id} className="w-[min(300px,82vw)] shrink-0">
              <WholesaleProductCard product={p} />
            </div>
          ))}
        </div>
      )}
      <div
        className="mt-6 h-1.5 w-48 overflow-hidden rounded-full bg-surface-container"
        aria-hidden
      >
        <div
          className="h-full rounded-full bg-brand-blue transition-[width] duration-300"
          style={{ width: `${Math.max(12, progress * 100)}%` }}
        />
      </div>
    </section>
  );
}

/* ================= Departments ================= */

const DEPT_STYLES = [
  {
    tile: 'bg-gold text-on-gold',
    card: 'from-[#fff7dd] to-[#fffaf0] dark:from-[#2a2410] dark:to-[#111d32]',
  },
  {
    tile: 'bg-brand-blue text-on-brand-blue',
    card: 'from-[#e7efff] to-[#f5f8ff] dark:from-[#14284a] dark:to-[#111d32]',
  },
  {
    tile: 'bg-[#0f2042] text-white',
    card: 'from-[#eef1f7] to-[#f8f9fc] dark:from-[#172943] dark:to-[#111d32]',
  },
  {
    tile: 'bg-[#f59e0b] text-white',
    card: 'from-[#fff1e3] to-[#fff9f2] dark:from-[#2b1f12] dark:to-[#111d32]',
  },
  {
    tile: 'bg-[#334155] text-white',
    card: 'from-[#eef1f4] to-[#f8f9fb] dark:from-[#1b2536] dark:to-[#111d32]',
  },
  {
    tile: 'bg-[#9333ea] text-white',
    card: 'from-[#f3e8ff] to-[#faf5ff] dark:from-[#241a3a] dark:to-[#111d32]',
  },
];

function Departments({ categories }: { categories: CategorySummaryDto[] }) {
  const { t } = useT();
  return (
    <section aria-labelledby="departments">
      <SectionHeading id="departments" eyebrow={t('home.deptEyebrow')} title={t('home.deptTitle')}>
        <Link
          href="/categories"
          className="inline-flex items-center gap-1 text-label-lg text-brand-blue hover:underline"
        >
          {t('home.exploreAllCategories')} <Icon name="arrow_forward" className="!text-[16px]" />
        </Link>
      </SectionHeading>
      <ul className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-[repeat(auto-fit,minmax(150px,1fr))]">
        {categories.map((c, i) => {
          const style = DEPT_STYLES[i % DEPT_STYLES.length];
          return (
            <li key={c.id}>
              <Link
                href={`/categories/${c.slug}`}
                className={`dept-tile group flex h-full flex-col rounded-2xl border border-border bg-gradient-to-b p-5 transition hover:-translate-y-1 ${style.card}`}
              >
                <span
                  className={`dept-icon clay-tile flex h-12 w-12 items-center justify-center ${style.tile}`}
                >
                  <Icon name={c.icon ?? 'category'} className="!text-[24px]" />
                </span>
                <span className="mt-4 font-display text-title-lg text-on-surface">{c.name}</span>
                <span className="mt-1 text-body-sm text-on-surface-variant">
                  {c.shortDescription}
                </span>
                <span className="mt-auto inline-flex items-center gap-1 pt-4 text-label-md uppercase tracking-[0.06em] text-on-surface">
                  {t('home.browse')} <Icon name="arrow_forward" className="!text-[14px]" />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ================= New arrivals & how it works ================= */

function NewArrivals({ products }: { products: ProductDto[] }) {
  const { t } = useT();
  return (
    <section aria-labelledby="new-arrivals">
      <SectionHeading id="new-arrivals" eyebrow={t('home.newEyebrow')} title={t('home.newTitle')}>
        <Link
          href="/products?sort=newest"
          className="inline-flex items-center gap-1 text-label-lg text-brand-blue hover:underline"
        >
          {t('home.viewAllProducts')} <Icon name="arrow_forward" className="!text-[16px]" />
        </Link>
      </SectionHeading>
      <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {products.slice(0, 4).map((p) => (
          <WholesaleProductCard key={p.id} product={p} />
        ))}
      </div>
    </section>
  );
}

const HOW: { icon: string; title: TKey; body: TKey }[] = [
  { icon: 'inventory_2', title: 'home.how1Title', body: 'home.how1Body' },
  { icon: 'sell', title: 'home.how2Title', body: 'home.how2Body' },
  { icon: 'layers', title: 'home.how3Title', body: 'home.how3Body' },
  { icon: 'local_shipping', title: 'home.how4Title', body: 'home.how4Body' },
];

function HowItWorks() {
  const { t } = useT();
  return (
    <section
      aria-labelledby="how-it-works"
      className="rounded-3xl border border-border bg-surface-container-lowest p-6 md:p-10"
    >
      <h2 id="how-it-works" className="font-display text-headline-md text-on-surface">
        {t('home.howTitle')}
      </h2>
      <ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {HOW.map((item) => (
          <li key={item.icon} className="flex gap-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-blue-soft text-brand-blue">
              <Icon name={item.icon} />
            </span>
            <span>
              <span className="block text-title-md text-on-surface">{t(item.title)}</span>
              <span className="mt-1 block text-body-md text-on-surface-variant">
                {t(item.body)}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
