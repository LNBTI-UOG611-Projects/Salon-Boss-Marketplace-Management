'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { AuthShell, authInput } from '@/components/auth-shell';
import { Alert, Icon, Spinner } from '@/components/ui';
import { useT } from '@/i18n/provider';
import { safeNext } from '@/lib/return-path';
import { createClient } from '@/lib/supabase';

/** A03 - Password reset: the email link lands here with a Supabase recovery session. */
function ResetForm() {
  const router = useRouter();
  const { t } = useT();
  const next = safeNext(useSearchParams().get('next'));
  const [ready, setReady] = useState<boolean | null>(null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    // The Supabase client reads the code in the URL and creates a temporary recovery session.
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' || session) setReady(true);
    });
    supabase.auth.getSession().then(({ data: s }) => setReady(!!s.session || null));
    const timeout = setTimeout(() => setReady((r) => r ?? false), 4000);
    return () => {
      data.subscription.unsubscribe();
      clearTimeout(timeout);
    };
  }, []);

  const rules = [
    { ok: password.length >= 8, label: t('register.r01.passwordHint') },
    { ok: !!confirm && password === confirm, label: t('register.r01.match') },
  ];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8 || !/[0-9]/.test(password) || !/[A-Za-z]/.test(password)) return setError(t('register.r01.errors.password'));
    if (password !== confirm) return setError(t('register.r01.errors.confirm'));
    setBusy(true);
    setError(null);
    const { error: authError } = await createClient().auth.updateUser({ password });
    setBusy(false);
    setPassword('');
    setConfirm('');
    if (authError) return setError(authError.message);
    setDone(true);
    window.setTimeout(() => router.push(next ?? '/'), 1600);
  }

  return (
    <AuthShell title={t('auth.resetTitle')} subtitle={ready && !done ? t('auth.resetBody') : undefined}>
      {ready === null && <Spinner label={t('common.loading')} />}
      {ready === false && (
        <div className="space-y-4">
          <Alert tone="error">{t('auth.resetInvalid')}</Alert>
          <Link href="/forgot-password" className="inline-flex items-center gap-1 text-label-lg text-brand-blue hover:underline">
            {t('auth.requestNewLink')} <Icon name="arrow_forward" />
          </Link>
        </div>
      )}
      {ready && done && <Alert tone="success">{t('auth.resetDone')}</Alert>}
      {ready && !done && (
        <form onSubmit={submit} noValidate className="space-y-5">
          {(['password', 'confirm'] as const).map((field) => (
            <div key={field}>
              <label htmlFor={field} className="text-label-lg text-on-surface">{field === 'password' ? t('auth.newPassword') : t('auth.confirmPassword')}</label>
              <div className="relative mt-2">
                <input
                  id={field}
                  type={show ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={field === 'password' ? password : confirm}
                  onChange={(e) => (field === 'password' ? setPassword : setConfirm)(e.target.value)}
                  className={`${authInput} pr-12`}
                />
                {field === 'password' && (
                  <button type="button" onClick={() => setShow((s) => !s)} aria-pressed={show} aria-label={show ? t('auth.hidePassword') : t('auth.showPassword')} className="neu-icon absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-on-surface-variant">
                    <Icon name={show ? 'visibility_off' : 'visibility'} className="!text-[18px]" />
                  </button>
                )}
              </div>
            </div>
          ))}
          <ul className="space-y-1">
            {rules.map((r) => (
              <li key={r.label} className={`flex items-center gap-2 text-body-sm ${r.ok ? 'text-success' : 'text-on-surface-variant'}`}>
                <Icon name={r.ok ? 'check_circle' : 'radio_button_unchecked'} className="!text-[16px]" /> {r.label}
              </li>
            ))}
          </ul>
          {error && <Alert tone="error">{error}</Alert>}
          <button type="submit" disabled={busy} className="btn-press flex h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-brand-blue text-title-md text-on-brand-blue hover:bg-brand-blue-hover disabled:opacity-70">
            <Icon name={busy ? 'progress_activity' : 'lock_reset'} className={busy ? 'animate-spin' : ''} /> {t('auth.savePassword')}
          </button>
        </form>
      )}
    </AuthShell>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense>
      <ResetForm />
    </Suspense>
  );
}
