'use client';
/* eslint-disable @next/next/no-img-element */

/**
 * Content the Owner has approved and published, shown to customers.
 * Both components render nothing until something is published, so the existing storefront
 * pages look exactly as before.
 */
import type { PublicArticleDto, PublicBannerDto } from '@bossone/shared';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useT } from '@/i18n/provider';
import { apiFetch } from '@/lib/api';
import { Icon } from './icons';
import { useShop } from './shop-context';

/** Owner-published promotional banners (home page). Rotates every 6 seconds when there are several. */
export function PublishedBanners({ banners }: { banners: PublicBannerDto[] }) {
  const [i, setI] = useState(0);
  const { isCustomer } = useShop();
  useEffect(() => {
    if (isCustomer || banners.length < 2) return;
    const id = window.setInterval(() => setI((n) => (n + 1) % banners.length), 6000);
    return () => window.clearInterval(id);
  }, [banners.length, isCustomer]);
  if (banners.length === 0) return null;
  // Customers start at their personalized welcome section, not the global campaign banner.
  if (isCustomer) return null;
  const b = banners[i % banners.length];
  return (
    <section aria-label={b.heading} className="mx-auto max-w-[1440px] px-4 pt-4 md:px-8 md:pt-6">
      <Link href={b.linkUrl} className="owner-banner-preview group block aspect-[4/5] sm:aspect-[21/7]">
        <picture>
          {b.mobileImageUrl && <source media="(max-width: 639px)" srcSet={b.mobileImageUrl} />}
          {b.imageUrl && <img src={b.imageUrl} alt="" className="transition duration-700 group-hover:scale-[1.02]" />}
        </picture>
        <div className="shade" />
        <div key={b.id} className="rise-in relative flex h-full flex-col justify-end p-6 md:p-10">
          <p className="max-w-xl font-display text-[26px] font-bold leading-tight tracking-[-0.02em] text-white md:text-[38px]">{b.heading}</p>
          {b.description && <p className="mt-2 max-w-lg text-[14px] text-white/85 md:text-[16px]">{b.description}</p>}
          <span className="owner-btn-gold mt-5 inline-flex h-11 w-fit items-center gap-2 rounded-xl px-5 text-[14px] font-bold">
            <Icon name="arrow_forward" className="!text-[17px]" />
          </span>
        </div>
        {banners.length > 1 && (
          <div className="absolute bottom-4 right-5 flex gap-1.5">
            {banners.map((x, n) => (
              <span key={x.id} className={`h-1.5 rounded-full transition-all ${n === i % banners.length ? 'w-6 bg-[#ffd45c]' : 'w-1.5 bg-white/60'}`} />
            ))}
          </div>
        )}
      </Link>
    </section>
  );
}

/** Owner-published Help Centre articles in the visitor's language (Help Centre page). */
export function PublishedArticles() {
  const { locale } = useT();
  const [items, setItems] = useState<PublicArticleDto[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    apiFetch<PublicArticleDto[]>(`/catalogue/help-articles?lang=${locale === 'si' ? 'SI' : 'EN'}`)
      .then((r) => alive && setItems(r))
      .catch(() => alive && setItems([]));
    return () => {
      alive = false;
    };
  }, [locale]);
  if (items.length === 0) return null;
  return (
    <section className="mx-auto max-w-[1100px] px-4 pb-10 md:px-8">
      <ul className="space-y-3">
        {items.map((a) => (
          <li key={a.slug} className="surface-card rounded-2xl">
            <button type="button" aria-expanded={open === a.slug} onClick={() => setOpen(open === a.slug ? null : a.slug)} className="flex w-full items-center gap-3 px-5 py-4 text-left">
              <Icon name="help" className="!text-[20px] text-brand-blue" />
              <span className="flex-1">
                <span className="block font-semibold text-on-surface">{a.title}</span>
                {a.summary && <span className="block text-[13px] text-on-surface-variant">{a.summary}</span>}
              </span>
              <Icon name={open === a.slug ? 'expand_less' : 'expand_more'} className="text-on-surface-variant" />
            </button>
            {open === a.slug && <div className="whitespace-pre-line px-5 pb-5 text-[14.5px] leading-7 text-on-surface">{a.body}</div>}
          </li>
        ))}
      </ul>
    </section>
  );
}
