'use client';

import type { RegistrationStatusDto } from '@bossone/shared';
import Link from 'next/link';
import { useT } from '@/i18n/provider';
import { destinationLabel } from '@/lib/return-path';
import { Icon } from '../ui';

/**
 * R05 - Registration success. The account is already active: no approval, no waiting.
 * "Start Shopping" returns to where the customer came from (a brand, a product) when there is one.
 */
export function StepSuccess({ status, preferenceCount, next }: { status: RegistrationStatusDto; preferenceCount: number | null; next: string | null }) {
  const { t } = useT();
  const destination = destinationLabel(next, t);
  const rows = [
    { icon: 'person', label: t('register.r05.handle'), value: status.username ? `@${status.username}` : '—' },
    { icon: 'smartphone', label: t('register.r05.mobile'), value: status.phone ?? '—' },
    { icon: 'mail', label: t('register.r05.email'), value: status.email ?? '—' },
    { icon: 'badge', label: t('register.r05.identity'), value: t('register.r05.identityValue') },
    {
      icon: 'filter_list',
      label: t('register.r05.preferences'),
      value: preferenceCount ? t('register.r05.preferencesSet', { count: preferenceCount }) : status.preferencesSaved ? t('common.saved') : t('register.r05.preferencesNone'),
    },
  ];

  return (
    <div className="step-panel mx-auto max-w-[760px] space-y-6">
      <section className="relative overflow-hidden rounded-[28px] border border-border bg-surface-container-lowest px-6 pb-8 pt-10 text-center shadow-[0_30px_60px_-36px_rgb(15_32_66/0.55)] md:px-12">
        <span aria-hidden className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-[#0f2042] via-gold to-[#0f2042]" />

        {/* Clay illustration: salon products floating on a soft stage */}
        <div aria-hidden className="clay relative mx-auto flex h-36 max-w-[380px] items-end justify-center gap-4 px-6 pb-5">
          <span className="twinkle absolute left-6 top-4 text-gold"><Icon name="sparkle" className="!text-[18px]" /></span>
          <span className="twinkle absolute right-8 top-6 text-brand-blue [animation-delay:-1.3s]"><Icon name="sparkle" className="!text-[14px]" /></span>
          <span className="float-y flex h-24 w-12 flex-col items-center rounded-2xl bg-gradient-to-b from-white to-[#dfe8fb] pt-2 shadow-[0_10px_18px_-10px_rgb(15_32_66/0.5)] dark:from-[#2a4468] dark:to-[#1a3150]">
            <span className="h-2 w-5 rounded-sm bg-brand-blue/70" />
          </span>
          <span className="float-y flex h-14 w-20 items-start justify-center rounded-xl bg-gradient-to-b from-[#ffe39a] to-white pt-1 shadow-[0_10px_18px_-10px_rgb(15_32_66/0.5)] dark:to-[#203653]">
            <span className="h-2 w-14 rounded-full bg-gold" />
          </span>
          <span className="float-y flex h-16 w-9 flex-col items-center rounded-xl bg-gradient-to-b from-white to-[#eef2fb] pt-1 shadow-[0_10px_18px_-10px_rgb(15_32_66/0.5)] dark:from-[#2a4468] dark:to-[#1a3150]">
            <span className="h-2 w-3 rounded-sm bg-gold" />
          </span>
          <span className="float-y flex h-20 w-11 flex-col items-center rounded-xl bg-gradient-to-b from-[#1d3f7a] to-[#0f2042] pt-2 shadow-[0_10px_18px_-10px_rgb(15_32_66/0.6)]">
            <span className="h-2 w-5 rounded-sm bg-white/70" />
          </span>
        </div>

        <p className="mt-6 inline-flex items-center gap-2 rounded-full bg-brand-blue-soft px-3 py-1.5 text-label-md text-brand-blue">
          <Icon name="verified_user" className="!text-[16px]" /> {t('register.r05.badge')}
        </p>
        <h1 className="mt-4 font-display text-[34px] font-bold leading-tight text-[#0f2042] dark:text-on-surface md:text-[44px]">
          {t('register.r05.title')} <span className="text-brand-blue">BOSSONE</span>
          {t('register.r05.titleAfter')}
        </h1>
        <p className="mx-auto mt-3 max-w-[520px] text-body-lg text-on-surface-variant md:text-[18px] md:leading-7">{t('register.r05.body')}</p>

        <div className="mt-8 rounded-2xl bg-input p-4 text-left md:p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-label-md uppercase tracking-[0.08em] text-on-surface-variant">{t('register.r05.credentials')}</p>
            <p className="flex items-center gap-1 text-label-md text-brand-blue"><Icon name="lock" className="!text-[14px]" /> {t('register.r05.session')}</p>
          </div>
          <dl className="mt-3 grid gap-3 sm:grid-cols-2">
            {rows.map((row) => (
              <div key={row.icon} className="flex items-center gap-3 rounded-xl bg-surface-container-lowest p-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-blue-soft text-brand-blue"><Icon name={row.icon} className="!text-[18px]" /></span>
                <div className="min-w-0">
                  <dt className="text-body-sm text-on-surface-variant">{row.label}</dt>
                  <dd className="flex items-center gap-1 truncate text-label-lg text-on-surface">
                    <span className="truncate">{row.value}</span>
                    <Icon name="check_circle" className="!text-[14px] shrink-0 text-brand-blue" />
                  </dd>
                </div>
              </div>
            ))}
          </dl>
        </div>

        <div className="mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row">
          <Link href={next ?? '/'} className="btn-press flex h-[52px] items-center justify-center gap-2 rounded-xl bg-[#0d3b85] px-8 text-title-md text-white shadow-[0_12px_24px_-12px_rgb(13_59_133/0.9)] hover:bg-[#0b3373] dark:bg-gold dark:text-on-gold">
            {destination ? t('register.r05.continueTo', { destination }) : t('register.r05.startShopping')} <Icon name="arrow_forward" />
          </Link>
          <Link href="/brands" className="neu-icon btn-press flex h-[52px] items-center justify-center gap-2 rounded-xl px-6 text-title-md text-brand-blue">
            <Icon name="storefront" /> {t('register.r05.exploreBrands')}
          </Link>
        </div>
        <p className="mt-5 flex items-center justify-center gap-1.5 text-body-sm text-on-surface-variant">
          <Icon name="error" className="!text-[14px]" /> {t('register.r05.changeLater')}
        </p>
      </section>

      <ul className="grid gap-4 sm:grid-cols-3">
        {[
          { icon: 'local_shipping', title: t('register.r05.perk1Title'), body: t('register.r05.perk1Body') },
          { icon: 'verified', title: t('register.r05.perk2Title'), body: t('register.r05.perk2Body') },
          { icon: 'sell', title: t('register.r05.perk3Title'), body: t('register.r05.perk3Body') },
        ].map((p) => (
          <li key={p.icon} className="flex gap-3 rounded-2xl border border-border bg-surface-container-lowest p-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-blue-soft text-brand-blue"><Icon name={p.icon} /></span>
            <span>
              <span className="block text-label-lg text-on-surface">{p.title}</span>
              <span className="block text-body-sm text-on-surface-variant">{p.body}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
