'use client';
/* eslint-disable @next/next/no-img-element */
import type { BrandSummaryDto, HomeDto, ProductDto } from '@bossone/shared';
import Link from 'next/link';
import { useT } from '@/i18n/provider';
import { cardPricing } from '@/lib/wholesale';
import { Icon } from '@/components/ui';
import { GuestProductCarousel } from './guest-product-carousel';

/**
 * M-M01 — Phone-only main browsing screen for guests. Shown under MobileEntryHero at `/`.
 *
 * Wires to the same endpoints as the desktop HomeView so there is one source of truth:
 *   • `/catalogue/home` → categories, featured brands, featured products, new arrivals
 *   • `/products` for the full catalogue search and filters
 *
 * The desktop HomeView is kept untouched; the two views live side by side using
 * Tailwind breakpoints (`md:hidden` on this one, `hidden md:block` on the desktop one).
 */
export function MobilePicks({ data, guestMode = false }: { data: HomeDto; guestMode?: boolean }) {
  const { t } = useT();
  const newArrivalIds = new Set(data.newArrivals.slice(0, 6).map((product) => product.id));
  return (
    <section className="m-picks md:hidden">
      <BrandMarquee brands={data.featuredBrands} />
      {guestMode ? (
        <GuestProductCarousel data={data} excludedIds={newArrivalIds} />
      ) : (
        <FeaturedGrid products={data.featuredProducts.slice(0, 6)} />
      )}
      {data.newArrivals.length > 0 && <NewArrivals products={data.newArrivals.slice(0, 6)} />}
      <HowItWorks />
      <div className="m-picks-foot" aria-hidden>
        <span className="m-picks-foot-line" />
        <span className="m-picks-foot-mark">Bossඕනේ LK</span>
        <span className="m-picks-foot-line" />
      </div>
    </section>
  );
}

/* ---------------------------- brand rail ---------------------------- */

function BrandMarquee({ brands }: { brands: BrandSummaryDto[] }) {
  const { t } = useT();
  const live = brands.filter((b) => b.productCount > 0).slice(0, 6);
  if (!live.length) return null;
  return (
    <div className="m-section">
      <SectionHead eyebrow={t('home.brandStrip')} title={t('home.exploreAllBrands')} />
      <div className="m-brand-scroll" aria-label={t('home.brandStrip')}>
        <ul className="m-brand-scroll-track">
          {live.map((b) => (
            <li key={b.id}>
              <Link href={`/brands/${b.slug}`} className="m-brand-tile">
                <span className="m-brand-tile-name">{b.name}</span>
                <span className="m-brand-tile-count">
                  {t('mEntry.productsCount', { n: b.productCount })}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/* ---------------------------- featured grid ---------------------------- */

function FeaturedGrid({ products }: { products: ProductDto[] }) {
  const { t } = useT();
  if (!products.length) return null;
  return (
    <div className="m-section">
      <SectionHead
        eyebrow={t('home.byBrandEyebrow')}
        title={t('mEntry.featuredTitle')}
        href="/products"
      />
      <div className="m-grid">
        {products.map((p, i) => (
          <MobileProductCard key={p.id} product={p} index={i} />
        ))}
      </div>
    </div>
  );
}

function NewArrivals({ products }: { products: ProductDto[] }) {
  const { t } = useT();
  return (
    <div className="m-section">
      <SectionHead
        eyebrow={t('home.newEyebrow')}
        title={t('home.newTitle')}
        href="/products?sort=new"
      />
      <div className="m-grid">
        {products.map((p, i) => (
          <MobileProductCard key={p.id} product={p} index={i} />
        ))}
      </div>
    </div>
  );
}

function MobileProductCard({ product, index }: { product: ProductDto; index: number }) {
  const { t } = useT();
  const price = cardPricing(product);
  const v = price?.variant ?? null;
  return (
    <Link
      href={`/products/${product.id}`}
      className="m-prod-card"
      style={{ animationDelay: `${index * 50}ms` }}
    >
      <span className="m-prod-img">
        <img
          src={product.imageUrls[0] ?? '/storefront/products/placeholder-care.svg'}
          alt=""
          loading="lazy"
        />
        {!product.inStock && <span className="m-prod-oos">{t('product.outOfStock')}</span>}
      </span>
      <span className="m-prod-meta">
        <span className="m-prod-brand">{product.brand?.name ?? t('mEntry.unbranded')}</span>
        <span className="m-prod-name">{product.name}</span>
        {price && (
          <span className="m-prod-price">
            <span>{price.price}</span>
            {v && v.moq > 1 && <span className="m-prod-moq">{t('mEntry.moq', { n: v.moq })}</span>}
          </span>
        )}
      </span>
    </Link>
  );
}

/* ------------------------------ how it works ----------------------------- */

function HowItWorks() {
  const { t } = useT();
  const steps = [
    { icon: 'inventory_2', title: t('home.how1Title'), body: t('home.how1Body') },
    { icon: 'savings', title: t('home.how2Title'), body: t('home.how2Body') },
    { icon: 'all_inclusive', title: t('home.how3Title'), body: t('home.how3Body') },
    { icon: 'local_shipping', title: t('home.how4Title'), body: t('home.how4Body') },
  ];
  return (
    <div className="m-section">
      <SectionHead eyebrow={t('mEntry.howEyebrow')} title={t('home.howTitle')} />
      <ul className="m-how">
        {steps.map((s, i) => (
          <li key={s.icon} className="m-how-row" style={{ animationDelay: `${i * 60}ms` }}>
            <span className="m-how-ic">
              <Icon name={s.icon} filled className="!text-[20px]" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-label-lg text-on-surface">{s.title}</span>
              <span className="block text-body-sm leading-5 text-on-surface-variant">{s.body}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------ section head ----------------------------- */

function SectionHead({ eyebrow, title, href }: { eyebrow: string; title: string; href?: string }) {
  const { t } = useT();
  return (
    <div className="m-section-head">
      <p className="m-section-eyebrow">{eyebrow}</p>
      <div className="flex items-center justify-between gap-3">
        <h2 className="m-section-title">{title}</h2>
        {href && (
          <Link href={href} className="m-section-more">
            {t('home.viewAllProducts')}
            <Icon name="arrow_forward" className="!text-[16px]" />
          </Link>
        )}
      </div>
    </div>
  );
}
