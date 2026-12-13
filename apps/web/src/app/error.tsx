'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { Icon } from '@/components/ui';
import { useT } from '@/i18n/provider';

/**
 * Shown when part of a page fails. The header, footer, cart and theme keep working, and
 * "Try again" re-renders just this page - no full refresh needed.
 */
export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t } = useT();
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-16 md:px-8">
      <div className="glass-card mx-auto max-w-lg rounded-2xl p-8 text-center">
        <Icon name="error" className="!text-[40px] text-warning" />
        <h1 className="mt-3 font-display text-headline-sm text-on-surface">{t('errors.pageTitle')}</h1>
        <p className="mt-2 text-body-md text-on-surface-variant">{t('errors.pageText')}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button type="button" onClick={reset} className="btn-press inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand-blue px-5 text-label-lg text-on-brand-blue">
            <Icon name="refresh" className="!text-[18px]" /> {t('errors.tryAgain')}
          </button>
          <Link href="/" className="inline-flex min-h-11 items-center rounded-xl border border-border bg-surface-container-lowest px-5 text-label-lg text-on-surface">
            {t('errors.backHome')}
          </Link>
        </div>
      </div>
    </div>
  );
}
