'use client';

import { passwordProblem, type CustomerProfileDto } from '@bossone/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Alert, Button, Card, Field, Icon, Input, Modal, PageHeader, Spinner } from '@/components/ui';
import { useT } from '@/i18n/provider';
import { apiFetch } from '@/lib/api';
import { createClient } from '@/lib/supabase';
import { useAction, useApi } from '@/lib/use-api';

/**
 * H21 - Account security. The current password is re-checked by the API before it changes; after a
 * change every other device is signed out. Sessions are handled by Supabase Auth.
 */
export default function SecurityPage() {
  const { t } = useT();
  const router = useRouter();
  const profile = useApi<CustomerProfileDto>('/account/profile');
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const pw = useAction();
  const sessions = useAction();
  const mail = useAction();

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    setDone(null);
    if (!current) return pw.setError(t('security.needCurrent'));
    if (passwordProblem(password)) return pw.setError(t('security.rule'));
    if (password !== confirm) return pw.setError(t('security.mismatch'));
    const ok = await pw.run(async () => {
      await apiFetch('/account/security/password', { method: 'POST', body: JSON.stringify({ currentPassword: current, newPassword: password }) });
      // Other devices must sign in again with the new password.
      await createClient().auth.signOut({ scope: 'others' }).catch(() => undefined);
      return true;
    });
    if (ok) {
      setCurrent('');
      setPassword('');
      setConfirm('');
      setDone(t('security.changed'));
    }
  }

  async function resendEmail(email: string) {
    const ok = await mail.run(async () => {
      const { error } = await createClient().auth.resend({ type: 'signup', email });
      if (error) throw new Error(error.message);
      return true;
    });
    if (ok) setDone(t('security.emailSent'));
  }

  async function signOutOthers() {
    const ok = await sessions.run(async () => {
      const { error } = await createClient().auth.signOut({ scope: 'others' });
      if (error) throw new Error(error.message);
      return true;
    });
    if (ok) setDone(t('security.othersOut'));
  }

  async function signOutEverywhere() {
    await createClient().auth.signOut({ scope: 'global' });
    router.push('/login');
  }

  if (!profile.data && !profile.error) return <Spinner />;
  const p = profile.data;

  return (
    <div className="space-y-space-lg">
      <PageHeader eyebrow={t('security.eyebrow')} title={t('security.title')} description={t('security.subtitle')} />
      {done && <Alert tone="success">{done}</Alert>}
      {profile.error && <Alert tone="error">{profile.error}</Alert>}

      <Card title={t('security.contactTitle')} subtitle={t('security.contactText')}>
        <ul className="space-y-3 text-body-md">
          <li className="flex flex-wrap items-center gap-2">
            <Icon name="mail" /> <span className="min-w-0 break-all">{p?.email}</span>
            {p?.emailVerified ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-2.5 py-0.5 text-label-sm text-success"><Icon name="verified" className="!text-[14px]" /> {t('security.verified')}</span>
            ) : (
              <>
                <span className="rounded-full bg-gold/20 px-2.5 py-0.5 text-label-sm text-[#7a5500] dark:text-gold">{t('security.notConfirmed')}</span>
                {p?.email && (
                  <button type="button" disabled={mail.busy} onClick={() => void resendEmail(p.email as string)} className="text-label-md text-brand-blue hover:underline disabled:opacity-60">
                    {t('security.resend')}
                  </button>
                )}
              </>
            )}
          </li>
          <li className="flex flex-wrap items-center gap-2">
            <Icon name="smartphone" /> {p?.phone ?? t('security.noPhone')}
            {p?.phoneVerified ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-2.5 py-0.5 text-label-sm text-success"><Icon name="verified" className="!text-[14px]" /> {t('security.verified')}</span>
            ) : (
              <Link href="/verify-contact" className="rounded-full bg-gold px-3 py-1 text-label-sm font-semibold text-on-gold">{t('security.verifyPhone')}</Link>
            )}
          </li>
        </ul>
        {mail.error && <div className="mt-3"><Alert tone="error">{mail.error}</Alert></div>}
      </Card>

      <Card title={t('security.pwTitle')} subtitle={t('security.rule')}>
        <form onSubmit={changePassword} className="grid max-w-xl gap-4" noValidate>
          <Field label={t('security.current')} required>
            {(id) => <Input id={id} type={show ? 'text' : 'password'} autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />}
          </Field>
          <Field label={t('security.newPw')} required>
            {(id) => <Input id={id} type={show ? 'text' : 'password'} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />}
          </Field>
          <Field label={t('security.confirmPw')} required>
            {(id) => <Input id={id} type={show ? 'text' : 'password'} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />}
          </Field>
          <label className="inline-flex items-center gap-2 text-body-sm text-on-surface-variant">
            <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} className="h-4 w-4" /> {t('security.show')}
          </label>
          {pw.error && <Alert tone="error">{pw.error}</Alert>}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" icon="lock_reset" loading={pw.busy}>{t('security.change')}</Button>
            <Link href="/forgot-password" className="text-label-lg text-brand-blue hover:underline">{t('security.forgot')}</Link>
          </div>
          <p className="text-body-sm text-on-surface-variant">{t('security.afterChange')}</p>
        </form>
      </Card>

      <Card title={t('security.sessions')} subtitle={t('security.sessionsText')}>
        {sessions.error && <div className="mb-3"><Alert tone="error">{sessions.error}</Alert></div>}
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" icon="devices" loading={sessions.busy} onClick={signOutOthers}>{t('security.signOutOthers')}</Button>
          <Button variant="danger" icon="logout" onClick={() => setConfirmSignOut(true)}>{t('security.signOutAll')}</Button>
        </div>
      </Card>

      <Modal open={confirmSignOut} title={t('security.signOutAllTitle')} onClose={() => setConfirmSignOut(false)}>
        <p className="text-body-md">{t('security.signOutAllText')}</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirmSignOut(false)}>{t('common.cancel')}</Button>
          <Button variant="danger" icon="logout" onClick={signOutEverywhere}>{t('security.signOutNow')}</Button>
        </div>
      </Modal>
    </div>
  );
}
