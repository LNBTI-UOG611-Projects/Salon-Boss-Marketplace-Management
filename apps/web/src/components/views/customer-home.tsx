'use client';
/* eslint-disable @next/next/no-img-element */
import { formatLkr, primaryVariant, type CustomerHomeDto, type ProductDto, type PublicBannerDto } from '@bossone/shared';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useT } from '@/i18n/provider';
import { apiFetch } from '@/lib/api';
import { moqLabel, priceBasisLabel, qtyRules, canOrderNow } from '@/lib/wholesale';
import { PageSkeleton } from '../customer-gate';
import { StatusPill } from '../orders/order-bits';
import { useShop } from '../shop-context';
import { NotifyButton, QtyStepper } from '../shop-widgets';
import { Icon } from '../ui';

/** Picks the greeting for the time of day in Sri Lanka. */
function greetingKey(): 'home2.morning' | 'home2.afternoon' | 'home2.evening' {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Colombo' }).format(new Date()));
  return hour < 12 ? 'home2.morning' : hour < 17 ? 'home2.afternoon' : 'home2.evening';
}

/** H01 - Personalised home for signed-in customers (interests, regular products, picks, favourite brands). */
export function CustomerHome({ initial = null }: { initial?: CustomerHomeDto | null } = {}) {
  const { t } = useT();
  const { me } = useShop();
  const [data, setData] = useState<CustomerHomeDto | null>(initial);
  const [error, setError] = useState<string | null>(null);
  const [greeting, setGreeting] = useState<ReturnType<typeof greetingKey> | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await apiFetch<CustomerHomeDto>('/account/home'));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    void load();
    setGreeting(greetingKey()); // set on the client only, so server and browser HTML match
  }, [load]);

  if (error && !data) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="glass-card rounded-2xl p-8">
          <Icon name="cloud_off" className="!text-[40px] text-outline" />
          <p className="mt-3 text-title-md text-on-surface">{error}</p>
          <button type="button" onClick={() => void load()} className="mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-brand-blue px-5 text-label-lg text-on-brand-blue">
            <Icon name="refresh" className="!text-[18px]" /> {t('errors.tryAgain')}
          </button>
        </div>
      </div>
    );
  }
  if (!data) return <PageSkeleton />;

  const name = data.greetingName || (me ? me.fullName : '') || '';

  return (
    <>
      <PhoneHome data={data} name={name} greeting={greeting} />
      <div className="mx-auto hidden max-w-[1280px] px-4 pb-6 pt-6 md:block md:px-6">
      {/* Greeting */}
      <section className="welcome-band relative overflow-hidden rounded-[28px] p-6 text-white md:p-8">
        <span aria-hidden className="welcome-grid" />
        <span aria-hidden className="welcome-gold" />
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div className="min-w-0">
            {data.city && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[12.5px] font-semibold uppercase tracking-[0.1em] text-white/85 ring-1 ring-white/15">
                <Icon name="location_on" className="!text-[15px] text-gold" /> {data.city}
              </span>
            )}
            <h1 className="mt-3 font-display text-[30px] font-extrabold leading-[1.08] tracking-[-0.03em] md:text-[40px]">
              {greeting ? t(greeting, { name }) : name}
            </h1>
            <p className="mt-2 max-w-[560px] text-[16px] leading-7 text-white/75">{t('home2.subtitle')}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/orders" className="welcome-ghost inline-flex h-11 items-center gap-2 rounded-xl px-4 text-label-lg">
              <Icon name="receipt_long" className="!text-[18px]" /> {t('nav.myOrders')}
            </Link>
            <Link href="/products" className="welcome-cta inline-flex h-11 items-center gap-2 rounded-xl px-4 text-label-lg">
              <Icon name="storefront" className="!text-[18px]" /> {t('nav.shopAll')}
            </Link>
          </div>
        </div>
        {data.lastOrder && (
          <Link
            href={`/orders/${data.lastOrder.id}`}
            className="welcome-order relative mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3.5 pr-4"
          >
            <span className="flex min-w-0 items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gold text-[#3d2c00]"><Icon name="local_shipping" /></span>
              <span className="min-w-0">
                <span className="block text-label-lg text-white">{t('home2.lastOrder', { number: data.lastOrder.number })}</span>
                <span className="block truncate text-body-sm text-white/70">{data.lastOrder.deliverTo} · {formatLkr(data.lastOrder.total)}</span>
              </span>
            </span>
            <span className="flex items-center gap-2">
              <StatusPill status={data.lastOrder.status} />
              <Icon name="chevron_right" className="text-white/80" />
            </span>
          </Link>
        )}
      </section>

      {/* Interests */}
      {data.interests.length > 0 && (
        <section className="mt-8" aria-labelledby="interests-title">
          <h2 id="interests-title" className="flex flex-wrap items-center gap-2 font-display text-[24px] font-bold tracking-[-0.02em] text-on-surface">
            {t('home2.interestsTitle')}
            <span className="rounded-full bg-brand-blue-soft px-2.5 py-0.5 text-label-sm text-brand-blue dark:bg-surface-container">{t('home2.fromProfile')}</span>
          </h2>
          <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1">
            <span className="inline-flex shrink-0 items-center gap-2 rounded-2xl bg-brand-blue px-4 py-2.5 text-label-lg text-on-brand-blue shadow-[0_10px_20px_-12px_rgb(23_86_169/0.9)]">
              <Icon name="sparkle" className="!text-[18px]" /> {t('home2.allPicks')}
              <span className="rounded-full bg-white/20 px-2 text-label-sm">{data.picks.length}</span>
            </span>
            {data.interests.map((i) => (
              <Link
                key={i.slug}
                href={`/categories/${i.slug}`}
                className="glass-card inline-flex shrink-0 items-center gap-2 rounded-2xl px-4 py-2.5 text-label-lg text-on-surface transition hover:-translate-y-0.5 hover:border-brand-blue/40"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-blue-soft text-brand-blue dark:bg-surface-container">
                  <Icon name={i.icon ?? 'category'} className="!text-[16px]" />
                </span>
                {i.name}
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Regular products */}
      {data.regularProducts.length > 0 && (
        <section className="mt-10" aria-labelledby="regular-title">
          <SectionTitle id="regular-title" title={t('home2.regularTitle')} badge={t('home2.regularBadge')} text={t('home2.regularText')} />
          <div className="mt-4 grid grid-cols-2 gap-3 sm:mt-5 sm:gap-5 lg:grid-cols-4">
            {data.regularProducts.map((p) => (
              <PickCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      {/* Picks */}
      <section className="mt-10" aria-labelledby="picks-title">
        <SectionTitle
          id="picks-title"
          title={t('home2.picksTitle')}
          badge={t('home2.picksBadge')}
          text={data.interests.length || data.favouriteBrands.length ? t('home2.picksText') : t('home2.picksTextGeneral')}
          action={
            <Link href="/products" className="inline-flex items-center gap-1 text-label-lg text-brand-blue hover:underline">
              {t('nav.shopAll')} <Icon name="arrow_forward" className="!text-[18px]" />
            </Link>
          }
        />
        {data.picks.length === 0 ? (
          <p className="glass-card mt-5 rounded-2xl p-8 text-center text-body-lg text-on-surface-variant">{t('home2.noPicks')}</p>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:mt-5 sm:gap-5 lg:grid-cols-4">
            {data.picks.map((p) => (
              <PickCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </section>

      {/* Favourite brands */}
      {data.favouriteBrands.length > 0 && (
        <section className="mt-10" aria-labelledby="brands-title">
          <SectionTitle
            id="brands-title"
            title={t('home2.brandsTitle')}
            badge={t('home2.brandsBadge', { count: data.favouriteBrands.length })}
            text={t('home2.brandsText')}
            action={
              <Link href="/brands" className="inline-flex items-center gap-1 text-label-lg text-brand-blue hover:underline">
                {t('home.exploreAllBrands')} <Icon name="chevron_right" className="!text-[18px]" />
              </Link>
            }
          />
          <div className="mt-4 grid grid-cols-2 gap-3 sm:mt-5 sm:gap-4 lg:grid-cols-4">
            {data.favouriteBrands.map((b) => (
              <Link key={b.id} href={`/brands/${b.slug}`} className="glass-card group flex flex-col rounded-2xl p-4">
                <span className="flex items-center justify-between">
                  {b.cardTag && <span className="rounded-full bg-brand-blue-soft px-2.5 py-0.5 text-label-sm text-brand-blue dark:bg-surface-container">{b.cardTag}</span>}
                  <span className="inline-flex items-center gap-1 text-label-sm text-success">
                    <Icon name="verified" className="!text-[14px]" /> {t('home2.official')}
                  </span>
                </span>
                <span className="mt-4 flex items-center gap-3">
                  <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-blue-soft font-display text-title-lg text-brand-blue dark:bg-surface-container">
                    {b.logoUrl ? <img src={b.logoUrl} alt="" className="h-9 w-9 object-contain" /> : b.monogram}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-title-sm text-on-surface">{b.name}</span>
                    <span className="block text-body-sm text-on-surface-variant">{t('home2.brandCount', { count: b.productCount })}</span>
                  </span>
                </span>
                <span className="mt-4 flex items-center justify-between text-label-md text-brand-blue">
                  {t('home2.exploreBrand')} <Icon name="arrow_forward" className="!text-[18px] transition group-hover:translate-x-1" />
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Help banner */}
      <section className="welcome-band relative mt-10 overflow-hidden rounded-[28px] p-6 text-white md:p-8">
        <span aria-hidden className="welcome-grid" />
        <span aria-hidden className="welcome-gold" />
        <div className="relative flex flex-wrap items-center justify-between gap-6">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-label-md">
              <Icon name="support_agent" className="!text-[16px]" /> {t('home2.bannerEyebrow')}
            </span>
            <h2 className="mt-3 font-display text-[26px] font-extrabold tracking-[-0.03em] md:text-[32px]">{t('home2.bannerTitle')}</h2>
            <p className="mt-2 text-body-lg text-white/85">{t('home2.bannerText')}</p>
          </div>
          <div className="flex flex-col gap-2">
            <Link href="/help-desk" className="btn-press inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-gold px-6 text-title-sm text-on-gold">
              {t('home2.bannerCta')} <Icon name="arrow_forward" className="!text-[18px]" />
            </Link>
            <Link href="/brands" className="inline-flex h-11 items-center justify-center rounded-2xl bg-white/10 px-6 text-label-lg text-white hover:bg-white/15">
              {t('nav.brands')}
            </Link>
          </div>
        </div>
      </section>
      </div>
    </>
  );
}

/**
 * Phones: the same home as the mobile app (design H01, mobile): greeting and search, the active
 * order with Track, regular products as one-line rows, a swipeable row of picks filtered by the
 * customer's interests, preferred brands and the way to the full catalogue. Every figure comes
 * from GET /account/home, the endpoint the app uses, so both show the same account.
 */
function PhoneHome({ data, name, greeting }: { data: CustomerHomeDto; name: string; greeting: ReturnType<typeof greetingKey> | null }) {
  const { t } = useT();
  const [interest, setInterest] = useState<string | null>(null);
  const [banners, setBanners] = useState<PublicBannerDto[]>([]);
  useEffect(() => {
    apiFetch<PublicBannerDto[]>('/catalogue/banners').then(setBanners).catch(() => setBanners([]));
  }, []);
  const picks = useMemo(() => (interest ? data.picks.filter((p) => p.category?.slug === interest) : data.picks), [data.picks, interest]);
  const active = data.lastOrder && data.lastOrder.status !== 'DELIVERED' && data.lastOrder.status !== 'CANCELLED' ? data.lastOrder : null;
  const banner = banners[0];

  return (
    <div className="px-4 pb-6 pt-4 md:hidden">
      <p className="text-[12.5px] font-bold uppercase tracking-[0.08em] text-[#8a6a00] dark:text-gold">{greeting ? t(greeting, { name }).replace(/!$/, '') : name}</p>
      {data.city && (
        <Link href="/account/salons" className="mt-0.5 inline-flex items-center gap-1.5 text-[15px] font-semibold text-on-surface">
          <Icon name="storefront" className="!text-[18px]" /> {data.city}
          <Icon name="expand_more" className="!text-[18px] text-on-surface-variant" />
        </Link>
      )}

      <section className="mt-4 rounded-2xl border border-border bg-surface-container-lowest p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-[24px] font-bold leading-tight tracking-[-0.02em] text-on-surface">{t('home2.yourShopping')}</h1>
            <p className="mt-1 text-[13.5px] leading-5 text-on-surface-variant">{data.city ? t('home2.tailored', { place: data.city }) : t('home2.tailoredGeneral')}</p>
          </div>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gold/25 text-[#8a6a00] dark:text-gold">
            <Icon name="verified" className="!text-[20px]" />
          </span>
        </div>
      </section>

      {active && (
        <Link href={`/orders/${active.id}`} className="mt-4 flex items-center gap-3 rounded-2xl bg-navy p-3.5 text-on-navy shadow-[0_14px_28px_-16px_rgb(15_32_66/0.9)]">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10">
            <Icon name="local_shipping" className="!text-[21px]" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-gold px-1.5 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.04em] text-on-gold">{t(`orders.status.${active.status}` as const)}</span>
              <span className="text-[12.5px] text-on-navy-muted">{active.number}</span>
            </span>
            <span className="mt-0.5 block truncate text-[14px] font-semibold">{t('home2.activeItems', { count: active.itemCount, place: active.deliverTo })}</span>
          </span>
          <span className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-white/10 px-3.5 text-[13.5px] font-semibold">
            {t('home2.track')} <Icon name="near_me" className="!text-[16px]" />
          </span>
        </Link>
      )}

      {data.regularProducts.length > 0 && (
        <section className="mt-6" aria-labelledby="m-regular">
          <div className="flex items-center justify-between gap-2">
            <h2 id="m-regular" className="flex items-center gap-2 font-display text-[19px] font-bold text-on-surface">
              {t('home2.regularShort')}
              <span className="rounded-full bg-gold/30 px-2 py-0.5 text-[11.5px] font-bold text-[#6b4d00] dark:text-gold">{t('home2.savedCount', { count: data.regularProducts.length })}</span>
            </h2>
            <Link href="/account/regular-products" className="inline-flex items-center text-[13.5px] font-semibold text-[#8a6a00] dark:text-gold">
              {t('home2.viewAll')} <Icon name="chevron_right" className="!text-[18px]" />
            </Link>
          </div>
          <ul className="mt-3 space-y-2.5">
            {data.regularProducts.slice(0, 4).map((p) => (
              <RegularRow key={p.id} product={p} />
            ))}
          </ul>
        </section>
      )}

      {banner && (
        <Link href={banner.linkUrl} className="relative mt-6 block overflow-hidden rounded-2xl bg-navy">
          {(banner.mobileImageUrl ?? banner.imageUrl) && <img src={banner.mobileImageUrl ?? banner.imageUrl ?? ''} alt="" className="h-36 w-full object-cover opacity-80" loading="lazy" />}
          <span className="absolute inset-0 bg-gradient-to-t from-[#0f2042]/90 via-[#0f2042]/30 to-transparent" aria-hidden />
          <span className="absolute inset-x-4 bottom-3 text-white">
            <span className="block font-display text-[17px] font-bold leading-snug">{banner.heading}</span>
            {banner.description && <span className="mt-0.5 line-clamp-1 block text-[12.5px] text-white/80">{banner.description}</span>}
          </span>
        </Link>
      )}

      <section className="mt-6" aria-labelledby="m-curated">
        <div className="flex items-end justify-between gap-2">
          <h2 id="m-curated" className="font-display text-[19px] font-bold text-on-surface">{t('home2.curated')}</h2>
          {data.interests.length > 0 && <span className="text-[12px] font-semibold text-[#8a6a00] dark:text-gold">{t('home2.matched')}</span>}
        </div>
        {data.interests.length > 0 && (
          <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4" role="radiogroup" aria-label={t('home2.curated')}>
            {[{ slug: null as string | null, name: t('home2.allPicks') }, ...data.interests].map((i) => {
              const on = interest === i.slug;
              return (
                <button
                  key={i.slug ?? 'all'}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setInterest(i.slug)}
                  className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold transition ${on ? 'border-navy bg-navy text-on-navy' : 'border-border bg-surface-container-lowest text-on-surface'}`}
                >
                  {on && <Icon name="check" className="!text-[16px]" />} {i.name}
                </button>
              );
            })}
          </div>
        )}
        {picks.length === 0 ? (
          <p className="mt-3 rounded-2xl border border-border bg-surface-container-lowest p-5 text-center text-[14px] text-on-surface-variant">{t('home2.noPicks')}</p>
        ) : (
          <div className="snap-row no-scrollbar -mx-4 mt-3 flex gap-3 overflow-x-auto px-4 pb-1">
            {picks.map((p) => (
              <CuratedCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </section>

      {data.favouriteBrands.length > 0 && (
        <section className="mt-6" aria-labelledby="m-brands">
          <div className="flex items-center justify-between">
            <div>
              <h2 id="m-brands" className="font-display text-[19px] font-bold text-on-surface">{t('home2.preferred')}</h2>
              <p className="text-[13px] text-on-surface-variant">{t('home2.preferredText')}</p>
            </div>
            <Icon name="verified_user" className="!text-[22px] text-[#8a6a00] dark:text-gold" />
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2.5">
            {data.favouriteBrands.slice(0, 5).map((b) => (
              <Link key={b.id} href={`/brands/${b.slug}`} className="flex min-w-0 flex-col items-center rounded-2xl border border-border bg-surface-container-lowest px-2 py-3 text-center">
                <span className="font-display text-[19px] font-bold tracking-[0.02em] text-on-surface">{b.logoUrl ? <img src={b.logoUrl} alt="" className="h-7 w-auto object-contain" /> : b.monogram}</span>
                <span className="mt-1 w-full truncate text-[13px] font-semibold text-on-surface">{b.name}</span>
                <span className="text-[11px] font-semibold text-[#8a6a00] dark:text-gold">{t('home2.verified')}</span>
              </Link>
            ))}
            <Link href="/account/preferences" className="flex flex-col items-center justify-center rounded-2xl bg-surface-container px-2 py-3 text-center">
              <Icon name="add_circle" className="!text-[22px] text-[#8a6a00] dark:text-gold" />
              <span className="mt-1 text-[13px] font-semibold text-on-surface">{t('home2.manage')}</span>
            </Link>
          </div>
        </section>
      )}

      <section className="mt-6 flex items-center justify-between gap-3 rounded-2xl bg-surface-container p-4">
        <div className="min-w-0">
          <p className="text-[11.5px] font-bold uppercase tracking-[0.08em] text-[#8a6a00] dark:text-gold">{t('home2.moreEyebrow')}</p>
          <p className="mt-0.5 text-[15px] font-semibold leading-5 text-on-surface">{t('home2.moreTitle')}</p>
        </div>
        <Link href="/products" className="btn-press inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-navy px-4 text-[14px] font-semibold text-on-navy">
          {t('home2.fullCatalogue')} <Icon name="arrow_forward" className="!text-[17px]" />
        </Link>
      </section>
    </div>
  );
}

/** One regular product as a single row: picture, brand, name, pack and price, "+ Add" at the MOQ. */
function RegularRow({ product }: { product: ProductDto }) {
  const { t } = useT();
  const { addToCart } = useShop();
  const [busy, setBusy] = useState(false);
  const v = primaryVariant(product);
  if (!v || !v.price) return null;
  const canBuy = canOrderNow(v);
  const min = qtyRules(v).min;
  return (
    <li className="flex items-center gap-3 rounded-2xl border border-border bg-surface-container-lowest p-3">
      <Link href={`/products/${product.id}`} className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-surface-container" tabIndex={-1} aria-hidden>
        {product.imageUrls[0] && <img src={product.imageUrls[0]} alt="" loading="lazy" className="h-full w-full object-cover" />}
      </Link>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[11px] font-bold uppercase tracking-[0.05em] text-[#8a6a00] dark:text-gold">{product.brand?.name ?? product.category?.name}</p>
        <Link href={`/products/${product.id}`} className="line-clamp-1 text-[14.5px] font-semibold text-on-surface">
          {product.name}
        </Link>
        <p className="truncate text-[12px] text-on-surface-variant">{[v.packLabel, moqLabel(t, v)].filter(Boolean).join(' • ')}</p>
        <p className="font-display text-[15px] font-bold text-on-surface tabular">{formatLkr(v.price)}</p>
      </div>
      {canBuy ? (
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await addToCart(v.id, min, product.name);
            setBusy(false);
          }}
          aria-label={t('home2.addNamed', { name: product.name })}
          className="btn-press inline-flex h-10 shrink-0 items-center gap-1 rounded-xl bg-navy px-3 text-[13.5px] font-semibold text-on-navy disabled:opacity-60"
        >
          <Icon name={busy ? 'progress_activity' : 'add_shopping_cart'} className={`!text-[17px] ${busy ? 'animate-spin' : ''}`} /> {t('home2.add')}
        </button>
      ) : (
        <span className="shrink-0 rounded-lg bg-error-container px-2 py-1 text-[11.5px] font-semibold text-on-error-container">{t('product.outOfStock')}</span>
      )}
    </li>
  );
}

/** A pick in the swipeable "Curated for your profile" row. */
function CuratedCard({ product }: { product: ProductDto }) {
  const { t } = useT();
  const { addToCart } = useShop();
  const [busy, setBusy] = useState(false);
  const v = primaryVariant(product);
  if (!v || !v.price) return null;
  const canBuy = canOrderNow(v);
  return (
    <article className="flex w-[64vw] max-w-[250px] shrink-0 snap-start flex-col rounded-2xl border border-border bg-surface-container-lowest p-2.5">
      <Link href={`/products/${product.id}`} className="relative block aspect-square overflow-hidden rounded-xl bg-surface-container" tabIndex={-1} aria-hidden>
        {product.imageUrls[0] && <img src={product.imageUrls[0]} alt="" loading="lazy" className="h-full w-full object-cover" />}
        {product.brand?.name && <span className="absolute left-2 top-2 rounded-md bg-surface-container-lowest/95 px-1.5 py-0.5 text-[11px] font-semibold text-[#8a6a00] dark:text-gold">{product.brand.name}</span>}
      </Link>
      <Link href={`/products/${product.id}`} className="mt-2 line-clamp-1 text-[14.5px] font-semibold text-on-surface">
        {product.name}
      </Link>
      <p className="truncate text-[12px] text-on-surface-variant">
        {moqLabel(t, v)} • {canBuy ? t('home2.inStock') : t('product.outOfStock')}
      </p>
      <div className="mt-2 flex items-end justify-between gap-2 border-t border-border/70 pt-2">
        <span>
          <span className="block text-[10.5px] font-semibold uppercase tracking-[0.06em] text-on-surface-variant">{t('home2.wholesale')}</span>
          <span className="font-display text-[15px] font-bold text-on-surface tabular">{formatLkr(v.price)}</span>
        </span>
        {canBuy && (
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await addToCart(v.id, qtyRules(v).min, product.name);
              setBusy(false);
            }}
            aria-label={t('home2.addNamed', { name: product.name })}
            className="btn-press flex h-10 w-10 items-center justify-center rounded-xl bg-surface-container text-on-surface disabled:opacity-60"
          >
            <Icon name={busy ? 'progress_activity' : 'add'} className={`!text-[20px] ${busy ? 'animate-spin' : ''}`} />
          </button>
        )}
      </div>
    </article>
  );
}

function SectionTitle({ id, title, badge, text, action }: { id: string; title: string; badge?: string; text?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 id={id} className="flex flex-wrap items-center gap-2 font-display text-[26px] font-bold tracking-[-0.02em] text-on-surface">
          {title}
          {badge && <span className="rounded-full bg-gold/25 px-2.5 py-0.5 text-label-sm font-semibold text-on-surface">{badge}</span>}
        </h2>
        {text && <p className="text-body-md text-on-surface-variant">{text}</p>}
      </div>
      {action}
    </div>
  );
}

/** H01 product card: brand + stock chips, picture, name, pack and MOQ, price, quantity + Add. */
export function PickCard({ product }: { product: ProductDto }) {
  const { t } = useT();
  const { addToCart } = useShop();
  const v = primaryVariant(product);
  const [qty, setQty] = useState(v ? qtyRules(v).min : 1);
  const [busy, setBusy] = useState(false);
  if (!v || !v.price) return null;
  const canBuy = canOrderNow(v);
  const href = `/products/${product.id}`;

  return (
    <article className="glass-card flex h-full min-w-0 flex-col rounded-[18px] p-2 sm:rounded-[22px] sm:p-3">
      <div className="relative overflow-hidden rounded-2xl bg-brand-blue-soft/60 dark:bg-surface-container">
        <span className="absolute left-2.5 top-2.5 z-[3] hidden rounded-full bg-surface-container-lowest/95 px-2.5 py-0.5 text-label-sm text-on-surface sm:inline">
          {product.brand?.name ?? product.typeLabel}
        </span>
        <span className={`absolute left-2 top-2 z-[3] rounded-full px-2 py-0.5 text-[10.5px] font-semibold sm:left-auto sm:right-2.5 sm:top-2.5 sm:px-2.5 sm:text-label-sm ${canBuy ? 'bg-success/15 text-success' : 'bg-error-container text-on-error-container'}`}>
          {canBuy ? t('home2.inStock') : t('product.outOfStock')}
        </span>
        <Link href={href} className="block aspect-square" tabIndex={-1} aria-hidden>
          {product.imageUrls[0] && <img src={product.imageUrls[0]} alt="" loading="lazy" className="h-full w-full object-cover" />}
        </Link>
      </div>
      <p className="mt-2 truncate text-[10.5px] font-semibold uppercase tracking-[0.06em] text-on-surface-variant sm:mt-3 sm:text-label-sm">{product.brand?.name ?? product.category?.name ?? product.typeLabel}</p>
      <Link href={href} className="mt-0.5 line-clamp-2 text-[14px] font-semibold leading-5 text-on-surface hover:text-brand-blue sm:text-title-sm">
        {product.name}
      </Link>
      <p className="mt-1 text-[12px] text-on-surface-variant sm:text-body-sm">
        {[v.packLabel, moqLabel(t, v)].filter(Boolean).join(' · ')}
      </p>
      <div className="mt-auto pt-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2">
          <span className="font-display text-[17px] font-bold sm:text-title-lg text-on-surface tabular">{formatLkr(v.price)}</span>
          <Link href={href} className="text-[11.5px] text-brand-blue hover:underline sm:text-label-md">{priceBasisLabel(t, v)}</Link>
        </div>
        {canBuy ? (
          <div className="mt-2.5 flex flex-col gap-2 sm:mt-3 sm:flex-row sm:items-center">
            <QtyStepper size="sm" value={qty} onChange={setQty} {...qtyRules(v)} fullOnPhone />
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                const ok = await addToCart(v.id, qty, product.name);
                setBusy(false);
                if (ok) setQty(qtyRules(v).min);
              }}
              className="btn-press flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-brand-blue text-label-lg text-on-brand-blue disabled:opacity-60 sm:h-9 sm:w-auto sm:flex-1"
            >
              <Icon name={busy ? 'progress_activity' : 'add_shopping_cart'} className={`!text-[17px] ${busy ? 'animate-spin' : ''}`} /> {t('home2.add')}
            </button>
          </div>
        ) : (
          <div className="mt-3">
            <NotifyButton productId={product.id} productName={product.name} />
          </div>
        )}
      </div>
    </article>
  );
}
