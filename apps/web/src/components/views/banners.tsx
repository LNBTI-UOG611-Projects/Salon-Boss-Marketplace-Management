'use client';

import Link from 'next/link';
import { useT } from '@/i18n/provider';
import { Icon } from '../ui';

const SUPPORT_PHONE = process.env.NEXT_PUBLIC_SUPPORT_PHONE;

/** Dark banner at the bottom of the Categories page. */
export function TenderBanner() {
  const { t } = useT();
  return (
    <section className="mt-6 flex flex-col gap-5 rounded-lg bg-navy-deep p-6 text-on-navy md:flex-row md:items-center md:justify-between">
      <div className="flex items-start gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded bg-navy">
          <Icon name="request_quote" className="text-secondary-container" />
        </span>
        <div>
          <h2 className="text-headline-sm">{t('catalog.tenderTitle')}</h2>
          <p className="mt-1 text-body-md text-on-navy-muted">{t('catalog.tenderBody')}</p>
        </div>
      </div>
      <div className="flex shrink-0 gap-2">
        <Link href="/help-desk" className="rounded-sm bg-secondary-container px-4 py-2.5 text-label-lg text-on-secondary-container hover:brightness-95">{t('catalog.requestQuote')}</Link>
        <a href={SUPPORT_PHONE ? `tel:${SUPPORT_PHONE.replace(/\s/g, '')}` : '/help-desk'} className="rounded-sm bg-navy px-4 py-2.5 text-label-lg text-on-navy hover:brightness-110">{SUPPORT_PHONE ? t('catalog.callDesk') : t('catalog.contactDesk')}</a>
      </div>
    </section>
  );
}

/** Gradient banner at the bottom of the product listing. */
export function PalletBanner() {
  const { t } = useT();
  return (
    <section className="relative mt-10 overflow-hidden rounded-lg bg-navy p-6 text-on-navy shadow-raised">
      <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-1/3 bg-[linear-gradient(90deg,transparent,rgb(255_255_255/0.12))]" />
      <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded bg-secondary-container text-on-secondary-fixed">
            <Icon name="pallet" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-sm bg-secondary-fixed px-2 py-0.5 text-[11px] font-bold uppercase text-on-secondary-fixed">{t('catalog.chainEyebrow')}</span>
              <span className="text-[11px] font-semibold text-on-navy-muted">{t('catalog.chainSub')}</span>
            </div>
            <h2 className="mt-1.5 text-headline-sm !text-[24px]">{t('catalog.chainTitle')}</h2>
            <p className="mt-1 max-w-[600px] text-[15px] leading-[21px] text-on-navy-muted">
              {t('catalog.chainBody')}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Link href="/help-desk" className="inline-flex items-center gap-1.5 rounded bg-secondary-container px-5 py-3 text-label-lg text-on-secondary-container hover:brightness-95">
            <Icon name="request_quote" className="!text-[18px]" /> {t('catalog.requestQuote')}
          </Link>
          <a href={SUPPORT_PHONE ? `tel:${SUPPORT_PHONE.replace(/\s/g, '')}` : '/help-desk'} className="inline-flex items-center gap-1.5 rounded bg-white/15 px-5 py-3 text-label-lg text-on-navy hover:bg-white/20">
            <Icon name="support_agent" className="!text-[18px]" /> {SUPPORT_PHONE ? `${t('catalog.callDesk')} (${SUPPORT_PHONE})` : t('catalog.contactDesk')}
          </a>
        </div>
      </div>
    </section>
  );
}
