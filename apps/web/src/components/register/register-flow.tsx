'use client';

import type { MeDto, RegistrationStatusDto } from '@bossone/shared';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { useT } from '@/i18n/provider';
import { apiFetch } from '@/lib/api';
import { nextQuery, safeNext } from '@/lib/return-path';
import { createClient } from '@/lib/supabase';
import { Alert, Icon, Spinner } from '../ui';
import { EMPTY_DETAILS, StepProgress, clearDraft, loadDraft, saveDraft, type DetailsForm, type Step } from './shared';
import { StepContact } from './step-contact';
import { StepDetails } from './step-details';
import { StepIdentity } from './step-identity';
import { StepPreferences } from './step-preferences';
import { StepSuccess } from './step-success';
import { staffHome } from '@/lib/staff-home';

/**
 * The customer registration journey (R01-R05) on one route, /register.
 *
 * R01 is filled before the account exists. R02 creates the account when the email code is
 * requested, signs in when the code is verified and then saves the R01 details. A customer who
 * leaves part-way is brought back to the first unfinished step after signing in.
 */
export function RegisterFlow() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get('next'));
  const { t, locale, setLocale } = useT();
  const [step, setStep] = useState<Step | null>(null);
  const [form, setFormState] = useState<DetailsForm>(EMPTY_DETAILS);
  const [status, setStatus] = useState<RegistrationStatusDto | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preferenceCount, setPreferenceCount] = useState<number | null>(null);
  const [sessionLost, setSessionLost] = useState(false);

  // Start: resume a signed-in customer's registration, otherwise begin at R01.
  useEffect(() => {
    setFormState({ ...EMPTY_DETAILS, preferredLanguage: locale, ...loadDraft() });
    (async () => {
      let signedIn = false;
      try {
        signedIn = !!(await createClient().auth.getSession()).data.session;
      } catch {
        // Supabase not configured: behave as a guest
      }
      if (!signedIn) return setStep('details');
      try {
        const me = await apiFetch<MeDto>('/me');
        if (me.userType === 'STAFF') return router.replace(staffHome(me.permissions));
        const s = await apiFetch<RegistrationStatusDto>('/account/registration');
        if (s.nextStep === 'done') return router.replace(next ?? '/');
        setStatus(s);
        setStep(s.nextStep);
      } catch (e) {
        setError((e as Error).message);
        setStep('details');
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (step) window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [step]);

  // The language picked in R01 applies right away (and is saved with the account later).
  const setForm = useCallback(
    (f: DetailsForm) => {
      setFormState(f);
      saveDraft(f);
      if (f.preferredLanguage !== locale) void setLocale(f.preferredLanguage, { save: false });
    },
    [locale, setLocale],
  );

  const detailsBody = (f: DetailsForm) => ({
    username: f.username.trim(),
    fullLegalName: f.fullLegalName.trim(),
    nicNumber: f.nicNumber.trim(),
    ...(f.birthDay && f.birthMonth ? { birthDay: Number(f.birthDay), birthMonth: Number(f.birthMonth) } : {}),
    birthdayGreetings: !!f.birthDay && f.birthdayGreetings,
    marketingOptIn: f.marketingOptIn,
    acceptTerms: f.acceptTerms,
    acceptPrivacy: f.acceptPrivacy,
    preferredLanguage: f.preferredLanguage,
  });

  async function refresh(): Promise<RegistrationStatusDto | null> {
    try {
      const s = await apiFetch<RegistrationStatusDto>('/account/registration');
      setStatus(s);
      return s;
    } catch {
      setSessionLost(true);
      return null;
    }
  }

  /** R01 submit: before the account exists just move on; afterwards save the details now. */
  async function submitDetails() {
    setError(null);
    if (!status) return setStep('contact');
    setBusy(true);
    try {
      const s = await apiFetch<RegistrationStatusDto>('/account/registration/details', { method: 'PUT', body: JSON.stringify(detailsBody(form)) });
      setStatus(s);
      setStep(s.nextStep === 'done' || s.nextStep === 'details' ? 'contact' : s.nextStep);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  /** Called by R02 when the email is verified and the customer is signed in. */
  async function onSession(): Promise<string | null> {
    try {
      await apiFetch<MeDto>('/me'); // creates the customer record
      const s = await apiFetch<RegistrationStatusDto>('/account/registration/details', { method: 'PUT', body: JSON.stringify(detailsBody(form)) });
      setStatus(s);
      setFormState((f) => ({ ...f, password: '', confirm: '' })); // the password is no longer needed
      return null;
    } catch (e) {
      // The account exists but a detail (e.g. the username) was refused: R01 now saves directly.
      await refresh();
      return t('register.r02.detailsError', { message: (e as Error).message });
    }
  }

  if (!step) return <div className="py-24"><Spinner label={t('common.loading')} /></div>;

  const needsAccount = step === 'identity' || step === 'preferences' || step === 'success';
  if (sessionLost || (needsAccount && !status)) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16">
        <Alert tone="error">{t('register.errors.session')}</Alert>
        <Link href={`/login${nextQuery(next ?? '/register')}`} className="mt-4 inline-flex items-center gap-1.5 text-label-lg text-brand-blue hover:underline"><Icon name="login" className="!text-[18px]" />{t('nav.signIn')}</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1200px] space-y-6 px-4 py-8 md:px-6">
      <StepProgress current={step} />

      {step === 'details' && (
        <div className="mx-auto max-w-[980px]">
          <StepDetails form={form} setForm={setForm} accountExists={!!status} next={next} busy={busy} error={error} onSubmit={submitDetails} />
        </div>
      )}

      {step === 'contact' && (
        <StepContact
          details={form}
          status={status}
          onSession={onSession}
          onStatus={setStatus}
          onBack={() => setStep('details')}
          onContinue={() => setStep('identity')}
        />
      )}

      {step === 'identity' && status && (
        <StepIdentity
          status={status}
          onBack={() => setStep('contact')}
          onDone={(s) => {
            setStatus(s);
            setStep('preferences');
          }}
        />
      )}

      {step === 'preferences' && (
        <StepPreferences
          onBack={() => setStep('identity')}
          onDone={async ({ count }) => {
            setPreferenceCount(count);
            await refresh();
            clearDraft();
            setStep('success');
          }}
        />
      )}

      {step === 'success' && status && <StepSuccess status={status} preferenceCount={preferenceCount} next={next} />}
    </div>
  );
}
