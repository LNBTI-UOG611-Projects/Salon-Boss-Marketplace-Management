'use client';

import Link from 'next/link';
import { useT } from '@/i18n/provider';
import { Icon } from '../ui';

/** Shown when the API can't be reached or returns an error. */
export function LoadError({ message }: { message: string }) {
  const { t } = useT();
  return (
    <div className="mx-auto max-w-[1280px] px-4 py-16 md:px-8">
      <div className="mx-auto max-w-lg rounded-lg bg-surface-container-lowest p-8 text-center shadow-card">
        <Icon name="cloud_off" className="!text-[40px] text-outline" />
        <h1 className="mt-3 text-headline-sm text-primary">{t('errors.loadTitle')}</h1>
        <p className="mt-2 text-body-md text-on-surface-variant">{message}</p>
        <Link href="/" className="btn-press mt-5 inline-flex rounded-xl bg-gold px-4 py-2 text-label-lg text-on-gold">
          {t('errors.backHome')}
        </Link>
      </div>
    </div>
  );
}

/** Breadcrumb trail: Home › ... */
export function Breadcrumbs({ items, separator = '/' }: { items: { label: string; href?: string }[]; separator?: '/' | '>' }) {
  const { t } = useT();
  return (
    <nav aria-label={t('errors.breadcrumb')} className="flex flex-wrap items-center gap-1.5 text-[13px] text-on-surface-variant">
      <Link href="/" className="flex items-center gap-1 hover:text-primary">
        <Icon name="home" className="!text-[16px]" /> {t('nav.home')}
      </Link>
      {items.map((item) => (
        <span key={item.label} className="flex items-center gap-1.5">
          {separator === '>' ? <Icon name="chevron_right" className="!text-[16px]" /> : <span>/</span>}
          {item.href ? (
            <Link href={item.href} className="hover:text-primary">{item.label}</Link>
          ) : (
            <span className="font-semibold text-on-surface" aria-current="page">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}
