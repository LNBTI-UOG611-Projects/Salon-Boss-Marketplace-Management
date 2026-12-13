'use client';
/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/ui';
import { useT } from '@/i18n/provider';

/**
 * M-E01 — Phone-only entry screen for guests. A full-bleed hero with a short welcome,
 * value proof and three salon photos drifting gently behind.
 *
 * The scrollable catalogue (MobilePicks) begins below this hero; it is why the entry
 * stays short (vh-70) rather than filling the screen — guests can swipe straight to
 * browse without being forced to sign in.
 */
const SLIDES = [
  '/storefront/hero-salon-1.jpg',
  '/storefront/hero-backbar.jpg',
  '/storefront/hero-salon-2.jpg',
];
const SLIDE_MS = 6000;

export function MobileEntryHero() {
  const { t } = useT();
  const [slide, setSlide] = useState(0);
  const [focused, setFocused] = useState(false);
  const pointerStart = useRef<number | null>(null);

  useEffect(() => {
    if (
      focused ||
      (typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    )
      return;
    const id = window.setInterval(() => setSlide((i) => (i + 1) % SLIDES.length), SLIDE_MS);
    return () => window.clearInterval(id);
  }, [focused]);

  const onPointerDown = (event: React.PointerEvent<HTMLElement>) => {
    if (event.pointerType === 'touch') pointerStart.current = event.clientX;
  };
  const onPointerUp = (event: React.PointerEvent<HTMLElement>) => {
    const start = pointerStart.current;
    pointerStart.current = null;
    const end = event.clientX;
    if (start === null || end === undefined || Math.abs(start - end) < 44) return;
    setSlide((current) => (current + (start > end ? 1 : -1) + SLIDES.length) % SLIDES.length);
  };

  return (
    <>
      <section
        className="m-entry md:hidden"
        aria-labelledby="mobile-home-hero-title"
        aria-roledescription="carousel"
        onFocusCapture={() => setFocused(true)}
        onBlurCapture={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false);
        }}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
      >
        {/* Soft gradient wash layered under everything */}
        <div aria-hidden className="m-entry-wash" />

        {/* Photo stack: three images, only the active one at full opacity */}
        <div aria-hidden className="m-entry-photos">
          {SLIDES.map((src, i) => (
            <img
              key={src}
              src={src}
              alt=""
              className={`m-entry-photo ${i === slide ? 'is-on' : ''}`}
            />
          ))}
          <div className="m-entry-photo-veil" />
        </div>

        {/* Welcome copy */}
        <div className="m-entry-copy">
          <span className="m-entry-badge">
            <span className="h-2 w-2 rounded-full bg-gold" aria-hidden />
            {t('home.heroEyebrow')}
          </span>
          <h1 id="mobile-home-hero-title" className="m-entry-title">
            <span className="block">{t('home.heroLine1')}</span>
            <span className="block">{t('home.heroLine2')}</span>
          </h1>
          <p className="m-entry-sub">{t('mEntry.subtitle')}</p>
        </div>

        <p className="m-entry-proof">
          <Icon name="verified" filled className="!text-[17px]" /> {t('home.chipGenuine')} ·{' '}
          {t('mEntry.deliveryTitle')}
        </p>

        {/* Slide dots */}
        <div className="m-entry-dots" aria-label={t('home.goToSlide', { n: slide + 1 })}>
          {SLIDES.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-pressed={i === slide}
              aria-label={t('home.goToSlide', { n: i + 1 })}
              onClick={() => setSlide(i)}
              className={`m-entry-dot ${i === slide ? 'is-on' : ''}`}
            />
          ))}
        </div>
      </section>

      {/* Floating glass CTA bar: stays visible as the guest scrolls past the hero. */}
    </>
  );
}

/**
 * Floating glass bar with the two biggest decisions — Login and Create Account.
 * Sits above the mobile tab bar and only appears for guests; signs in replace it
 * with the normal bottom tab bar. Hides on auth pages (the user is already there).
 */
