'use client';

import { isValidBirthday, normalizeNic, normalizeUsername } from '@bossone/shared';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useT } from '@/i18n/provider';
import type { TKey } from '@/i18n/translate';
import { apiFetch } from '@/lib/api';
import { nextQuery } from '@/lib/return-path';
import { authInput } from '../auth-shell';
import { LanguageSelector } from '../language-selector';
import { Alert, Icon } from '../ui';
import type { DetailsForm } from './shared';

type Errors = Partial<Record<keyof DetailsForm | 'consents', string>>;
type Availability = 'idle' | 'checking' | 'available' | 'taken' | 'invalid';

/** Validates R01 and returns translated messages per field (same rules as the API). */
export function validateDetails(form: DetailsForm, t: (k: TKey) => string, needsPassword: boolean): Errors {
  const e: Errors = {};
  if (!normalizeUsername(form.username)) e.username = t('register.r01.errors.username');
  if (form.fullLegalName.trim().length < 3) e.fullLegalName = t('register.r01.errors.fullName');
  if (!normalizeNic(form.nicNumber)) e.nicNumber = t('register.r01.errors.nic');
  if (!!form.birthDay !== !!form.birthMonth) e.birthDay = t('register.r01.errors.birthday');
  else if (form.birthDay && !isValidBirthday(Number(form.birthDay), Number(form.birthMonth))) e.birthDay = t('register.r01.errors.birthdayInvalid');
  if (needsPassword) {
    if (form.password.length < 8 || !/[0-9]/.test(form.password) || !/[A-Za-z]/.test(form.password)) e.password = t('register.r01.errors.password');
    if (form.confirm !== form.password) e.confirm = t('register.r01.errors.confirm');
  }
  if (!form.acceptTerms || !form.acceptPrivacy) e.consents = t('register.r01.errors.terms');
  return e;
}

/** R01 - Account details ("Create Your BOSSONE Account"). */
export function StepDetails({
  form,
  setForm,
  accountExists,
  next,
  busy,
  error,
  onSubmit,
}: {
  form: DetailsForm;
  setForm: (f: DetailsForm) => void;
  /** Signed in already (resumed registration): no password fields, details are saved straight away. */
  accountExists: boolean;
  next: string | null;
  busy: boolean;
  error: string | null;
  onSubmit: () => void;
}) {
  const { t } = useT();
  const [errors, setErrors] = useState<Errors>({});
  const [availability, setAvailability] = useState<Availability>('idle');
  const [showPassword, setShowPassword] = useState(false);
  const set = <K extends keyof DetailsForm>(key: K, value: DetailsForm[K]) => setForm({ ...form, [key]: value });

  // Live username check (debounced). The API checks again when the details are saved.
  useEffect(() => {
    const raw = form.username.trim();
    if (!raw) return setAvailability('idle');
    if (!normalizeUsername(raw)) return setAvailability('invalid');
    setAvailability('checking');
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await apiFetch<{ valid: boolean; available: boolean }>(`/public/registration/username-available?username=${encodeURIComponent(raw)}`);
        if (!cancelled) setAvailability(!res.valid ? 'invalid' : res.available ? 'available' : 'taken');
      } catch {
        if (!cancelled) setAvailability('idle');
      }
    }, 400);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [form.username]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const found = validateDetails(form, t, !accountExists);
    if (availability === 'taken') found.username = t('register.r01.errors.usernameTaken');
    setErrors(found);
    if (Object.keys(found).length > 0) {
      const first = Object.keys(found)[0];
      document.getElementById(first === 'consents' ? 'acceptTerms' : first)?.focus();
      return;
    }
    onSubmit();
  }

  const days = Array.from({ length: 31 }, (_, i) => String(i + 1));
  const months = Array.from({ length: 12 }, (_, i) => String(i + 1));

  return (
    <form onSubmit={submit} noValidate className="step-panel rounded-[24px] border border-border bg-surface-container-lowest p-6 shadow-[0_24px_60px_-40px_rgb(15_32_66/0.5)] md:p-10">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="font-display text-[28px] font-bold leading-tight text-[#0f2042] dark:text-on-surface md:text-[32px]">{t('register.r01.title')}</h1>
          <p className="mt-1 text-body-md text-on-surface-variant">
            {t('register.stepOf', { n: '01', total: '04' })} · {t('register.r01.subtitle')}
          </p>
        </div>
        {!accountExists && (
          <p className="text-body-md text-on-surface-variant">
            {t('register.haveAccount')}{' '}
            <Link href={`/login${nextQuery(next)}`} className="text-label-lg text-brand-blue hover:underline">{t('register.signIn')}</Link>
          </p>
        )}
      </div>

      <div className="mt-6 grid gap-x-6 gap-y-5 md:grid-cols-2">
        <Field
          id="username"
          label={t('register.r01.username')}
          required
          hint={t('register.r01.usernameHint')}
          error={errors.username}
          extra={
            availability === 'checking' ? (
              <span className="text-label-md text-on-surface-variant">{t('register.r01.checking')}</span>
            ) : availability === 'available' ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-brand-blue-soft px-2 py-0.5 text-label-md text-brand-blue"><Icon name="check_circle" className="!text-[14px]" /> {t('register.r01.available')}</span>
            ) : availability === 'taken' ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-error-container px-2 py-0.5 text-label-md text-on-error-container"><Icon name="block" className="!text-[14px]" /> {t('register.r01.taken')}</span>
            ) : null
          }
        >
          <input id="username" autoComplete="username" value={form.username} onChange={(e) => set('username', e.target.value.trim())} placeholder={t('register.r01.usernamePlaceholder')} aria-invalid={!!errors.username || availability === 'taken'} aria-describedby="username-hint" className={authInput} />
        </Field>

        <Field id="fullLegalName" label={t('register.r01.fullName')} required hint={t('register.r01.fullNameHint')} error={errors.fullLegalName}>
          <input id="fullLegalName" autoComplete="name" value={form.fullLegalName} onChange={(e) => set('fullLegalName', e.target.value)} placeholder={t('register.r01.fullNamePlaceholder')} aria-invalid={!!errors.fullLegalName} aria-describedby="fullLegalName-hint" className={authInput} />
        </Field>

        <Field id="nicNumber" label={t('register.r01.nic')} required hint={t('register.r01.nicHint')} error={errors.nicNumber}>
          <div className="relative">
            <input id="nicNumber" value={form.nicNumber} onChange={(e) => set('nicNumber', e.target.value.toUpperCase().replace(/[^0-9VX]/g, '').slice(0, 12))} placeholder={t('register.r01.nicPlaceholder')} aria-invalid={!!errors.nicNumber} aria-describedby="nicNumber-hint" className={`${authInput} pr-12 uppercase tracking-[0.04em]`} />
            <Icon name="badge" className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-on-surface-variant" />
          </div>
        </Field>

        <Field id="birthDay" label={t('register.r01.birthday')} optional hint={t('register.r01.birthdayHint')} error={errors.birthDay}>
          <div className="grid grid-cols-2 gap-3">
            <select id="birthDay" value={form.birthDay} onChange={(e) => set('birthDay', e.target.value)} aria-label={t('register.r01.day')} aria-describedby="birthDay-hint" className={authInput}>
              <option value="">{t('register.r01.day')}</option>
              {days.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
            <select value={form.birthMonth} onChange={(e) => set('birthMonth', e.target.value)} aria-label={t('register.r01.month')} className={authInput}>
              <option value="">{t('register.r01.month')}</option>
              {months.map((m) => <option key={m} value={m}>{t(`months.${m}` as TKey)}</option>)}
            </select>
          </div>
        </Field>

        {!accountExists && (
          <>
            <Field id="password" label={t('register.r01.password')} required hint={t('register.r01.passwordHint')} error={errors.password}>
              <div className="relative">
                <input id="password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={form.password} onChange={(e) => set('password', e.target.value)} aria-invalid={!!errors.password} aria-describedby="password-hint" className={`${authInput} pr-12`} />
                <button type="button" onClick={() => setShowPassword((s) => !s)} aria-pressed={showPassword} aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')} className="neu-icon absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-on-surface-variant">
                  <Icon name={showPassword ? 'visibility_off' : 'visibility'} className="!text-[18px]" />
                </button>
              </div>
            </Field>
            <Field
              id="confirm"
              label={t('register.r01.confirm')}
              required
              hint={t('register.r01.confirmHint')}
              error={errors.confirm}
              extra={
                form.confirm && form.confirm === form.password ? (
                  <span className="inline-flex items-center gap-1 text-label-md text-brand-blue"><Icon name="check_circle" className="!text-[14px]" /> {t('register.r01.match')}</span>
                ) : null
              }
            >
              <input id="confirm" type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={form.confirm} onChange={(e) => set('confirm', e.target.value)} aria-invalid={!!errors.confirm} aria-describedby="confirm-hint" className={authInput} />
            </Field>
          </>
        )}

        <div className="md:col-span-2">
          <p className="text-label-lg text-on-surface">{t('register.r01.language')}</p>
          <div className="mt-2 flex flex-wrap items-center gap-4">
            <LanguageSelector variant="segmented" value={form.preferredLanguage} onChange={(l) => set('preferredLanguage', l)} />
            <span className="text-body-sm text-on-surface-variant">{t('register.r01.languageHint')}</span>
          </div>
        </div>
      </div>

      <fieldset className="mt-6 space-y-3 rounded-2xl border border-border bg-input/60 p-4">
        <legend className="sr-only">{t('register.r01.termsLink')}</legend>
        <Check id="birthdayGreetings" checked={form.birthdayGreetings} disabled={!form.birthDay} onChange={(v) => set('birthdayGreetings', v)}>
          {t('register.r01.birthdayOptIn')} <span className="text-on-surface-variant">({t('common.optional')})</span>
        </Check>
        <Check id="marketingOptIn" checked={form.marketingOptIn} onChange={(v) => set('marketingOptIn', v)}>
          {t('register.r01.marketingOptIn')} <span className="text-on-surface-variant">({t('common.optional')})</span>
        </Check>
        <Check id="acceptTerms" checked={form.acceptTerms} onChange={(v) => set('acceptTerms', v)} required>
          {t('register.r01.termsBefore')}{' '}
          <Link href="/legal/terms" target="_blank" className="font-semibold text-brand-blue hover:underline">{t('register.r01.termsLink')}</Link>{' '}
          {t('register.r01.termsAfter')}
        </Check>
        <Check id="acceptPrivacy" checked={form.acceptPrivacy} onChange={(v) => set('acceptPrivacy', v)} required>
          {t('register.r01.privacyBefore')}{' '}
          <Link href="/legal/privacy" target="_blank" className="font-semibold text-brand-blue hover:underline">{t('register.r01.privacyLink')}</Link>{' '}
          {t('register.r01.privacyAfter')}
        </Check>
        {errors.consents && <p className="text-body-sm text-error">{errors.consents}</p>}
      </fieldset>

      {error && <div className="mt-4"><Alert tone="error">{error}</Alert></div>}

      <button type="submit" disabled={busy} className="btn-press mt-6 flex h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-brand-blue text-title-md text-on-brand-blue shadow-[0_12px_24px_-14px_rgb(23_86_169/0.9)] hover:bg-brand-blue-hover disabled:opacity-70">
        {busy ? <Icon name="progress_activity" className="animate-spin" /> : null}
        {t('register.r01.continue')} {!busy && <Icon name="arrow_forward" />}
      </button>
      <p className="mt-3 text-body-sm text-on-surface-variant">{t('register.r01.footnote')}</p>
    </form>
  );
}

function Field({
  id,
  label,
  required,
  optional,
  hint,
  error,
  extra,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  optional?: boolean;
  hint?: string;
  error?: string;
  extra?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { t } = useT();
  return (
    <div>
      <div className="mb-2 flex min-h-6 items-center justify-between gap-2">
        <label htmlFor={id} className="text-label-lg text-on-surface">
          {label}
          {required && <span className="text-error"> *</span>}
          {optional && <span className="font-normal text-on-surface-variant"> ({t('common.optional')})</span>}
        </label>
        {extra}
      </div>
      {children}
      {error ? (
        <p role="alert" className="mt-1.5 text-body-sm text-error">{error}</p>
      ) : (
        hint && <p id={`${id}-hint`} className="mt-1.5 text-body-sm text-on-surface-variant">{hint}</p>
      )}
    </div>
  );
}

function Check({ id, checked, onChange, disabled, required, children }: { id: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; required?: boolean; children: React.ReactNode }) {
  return (
    <label htmlFor={id} className={`flex cursor-pointer items-start gap-3 text-body-md ${disabled ? 'opacity-50' : ''}`}>
      <input id={id} type="checkbox" checked={checked} disabled={disabled} required={required} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 rounded accent-[#0d3b85] dark:accent-[#ffc928]" />
      <span className="text-on-surface">
        {children}
        {required && <span className="text-error"> *</span>}
      </span>
    </label>
  );
}
