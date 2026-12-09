'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { AuthShell, authInput } from '@/components/auth-shell';
import { Alert, Icon } from '@/components/ui';
import { useT } from '@/i18n/provider';
import { nextQuery, safeNext } from '@/lib/return-path';
import { createClient } from '@/lib/supabase';

/** A02 - Password recovery, step 1: Supabase emails a one-time reset link. */
function ForgotForm() {
  const { t } = useT();
  const next = safeNext(useSearchParams().get('next'));
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError(t('validation.email'));
    setBusy(true);
    setError(null);
    const { error: authError } = await createClient().auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password${nextQuery(next)}`,
    });
    setBusy(false);
    // The same message whether or not the email is registered, so the page never reveals accounts.
    // Only connection or rate-limit problems are shown.
    if (authError && authError.status !== 400 && authError.status !== 404) setError(authError.status === 429 ? authError.message : t('common.networkError'));
    else setSent(true);
  }

  return (
    <AuthShell title={t('auth.forgotTitle')} subtitle={sent ? undefined : t('auth.forgotBody')}>
      {sent ? (
        <div className="step-panel">
          <span className="clay mx-auto flex h-24 w-24 items-center justify-center">
            <Icon name="mail" className="!text-[40px] text-brand-blue" />
          </span>
          <h2 className="mt-5 text-center font-display text-headline-sm text-on-surface">{t('auth.sentTitle')}</h2>
          <p className="mt-2 text-center text-body-lg text-on-surface-variant">{t('auth.sentBody', { email: email.trim() })}</p>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-5">
          <div>
            <label htmlFor="email" className="text-label-lg text-on-surface">{t('auth.email')}</label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t('auth.emailPlaceholder')}
              className={`${authInput} mt-2`}
            />
          </div>
          {error && <Alert tone="error">{error}</Alert>}
          <button type="submit" disabled={busy} className="btn-press flex h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-brand-blue text-title-md text-on-brand-blue hover:bg-brand-blue-hover disabled:opacity-70">
            <Icon name={busy ? 'progress_activity' : 'send'} className={busy ? 'animate-spin' : ''} /> {t('auth.sendLink')}
          </button>
        </form>
      )}
      <Link href={`/login${nextQuery(next)}`} className="mt-6 inline-flex items-center gap-1 text-label-lg text-brand-blue hover:underline">
        <Icon name="arrow_back" /> {t('auth.backToLogin')}
      </Link>
    </AuthShell>
  );
}

export default function ForgotPasswordPage() {
  return (
    <Suspense>
      <ForgotForm />
    </Suspense>
  );
}
