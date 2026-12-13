'use client';

import {
  SRI_LANKA_DISTRICTS,
  SRI_LANKA_PROVINCES,
  normalizeSriLankanPhone,
  type RegistrationStatusDto,
  type SalonDto,
} from '@bossone/shared';
import { useCallback, useEffect, useState } from 'react';
import { useT } from '@/i18n/provider';
import { ApiError, apiFetch } from '@/lib/api';
import { createClient } from '@/lib/supabase';
import { authInput } from '../auth-shell';
import { Alert, Icon } from '../ui';
import { CheckItem, CodeBoxes, StatusPill, StepFooter, clock, useCountdown, type DetailsForm } from './shared';

/**
 * R02 - Contact verification & salon location.
 *
 * 1. Email: creating the account sends a 6-digit code (Supabase email confirmation). Verifying it
 *    signs the customer in, and the R01 details are saved to the new account.
 * 2. Mobile: our own SMS code (needs the account, so it unlocks after the email).
 * 3. Salon: name, address and an optional map pin from the device location.
 */
export function StepContact({
  details,
  status,
  onSession,
  onStatus,
  onBack,
  onContinue,
}: {
  details: DetailsForm;
  status: RegistrationStatusDto | null;
  /** Called once the account exists and is signed in; saves R01 and returns the new status (or an error). */
  onSession: () => Promise<string | null>;
  onStatus: (s: RegistrationStatusDto) => void;
  onBack: () => void;
  onContinue: () => void;
}) {
  const { t } = useT();
  const ready = !!status?.emailVerified && !!status?.phoneVerified && !!status?.salon;

  return (
    <div className="step-panel space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-6">
        <div className="max-w-[720px]">
          <p className="flex items-center gap-2 text-label-md uppercase tracking-[0.1em] text-brand-blue">
            <span className="h-2 w-2 rounded-full bg-gold" /> {t('register.r02.eyebrow')}
          </p>
          <h1 className="mt-2 font-display text-[28px] font-bold leading-tight text-[#0f2042] dark:text-on-surface md:text-[34px]">{t('register.r02.title')}</h1>
          <p className="mt-2 text-body-lg text-on-surface-variant">{t('register.r02.subtitle')}</p>
        </div>
        <div className="flex max-w-[460px] gap-3 rounded-2xl bg-brand-blue-soft p-4">
          <Icon name="shield" className="mt-0.5 text-brand-blue" />
          <p>
            <span className="block text-label-md uppercase tracking-[0.06em] text-on-surface">{t('register.r02.commsTitle')}</span>
            <span className="mt-1 block text-body-md text-on-surface-variant">{t('register.r02.commsBody')}</span>
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <MobileCard status={status} onStatus={onStatus} />
        <EmailCard details={details} status={status} onSession={onSession} />
      </div>

      <SalonCard status={status} onStatus={onStatus} />

      <StepFooter
        back={
          <button type="button" onClick={onBack} className="inline-flex items-center gap-1 text-label-lg text-on-surface-variant hover:text-brand-blue">
            <Icon name="arrow_back" className="!text-[18px]" /> {t('register.r02.back')}
          </button>
        }
        checks={
          <span className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <CheckItem ok={!!status?.phoneVerified}>{t('register.r02.mobileVerified')}</CheckItem>
            <CheckItem ok={!!status?.emailVerified}>{t('register.r02.emailVerified')}</CheckItem>
            <CheckItem ok={!!status?.salon}>{t('register.r02.salonMapped')}</CheckItem>
          </span>
        }
      >
        <button
          type="button"
          disabled={!ready}
          onClick={onContinue}
          className="btn-press flex h-12 items-center gap-2 rounded-xl bg-brand-blue px-6 text-title-md text-on-brand-blue shadow-[0_12px_24px_-14px_rgb(23_86_169/0.9)] hover:bg-brand-blue-hover disabled:cursor-not-allowed disabled:opacity-50"
        >
          {t('register.r02.continue')} <Icon name="arrow_forward" />
        </button>
      </StepFooter>
      <p className="flex items-center justify-center gap-1.5 text-center text-body-sm text-on-surface-variant">
        <Icon name="lock" className="!text-[14px]" /> {t('register.r02.activeNote')}
      </p>
    </div>
  );
}

function Card({ icon, title, pill, body, children }: { icon: string; title: string; pill: React.ReactNode; body: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-surface-container-lowest p-5 md:p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-display text-headline-sm text-on-surface">
          <Icon name={icon} className="text-brand-blue" /> {title}
        </h2>
        {pill}
      </div>
      <p className="mt-2 text-body-md text-on-surface-variant">{body}</p>
      <div className="mt-4">{children}</div>
    </section>
  );
}

/* ================= Email ================= */

function EmailCard({ details, status, onSession }: { details: DetailsForm; status: RegistrationStatusDto | null; onSession: () => Promise<string | null> }) {
  const { t } = useT();
  const [email, setEmail] = useState(status?.email ?? '');
  const [stage, setStage] = useState<'enter' | 'code'>('enter');
  const [code, setCode] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  useCountdown(cooldown, setCooldown);

  const verified = !!status?.emailVerified;

  useEffect(() => {
    if (status?.email) setEmail(status.email);
  }, [status?.email]);

  async function send() {
    const value = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return setError(t('validation.email'));
    setBusy(true);
    setError(null);
    const supabase = createClient();
    try {
      if (stage === 'code') {
        const { error: resendError } = await supabase.auth.resend({ type: 'signup', email: value });
        if (resendError) throw resendError;
      } else {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: value,
          password: details.password,
          options: { data: { full_name: details.fullLegalName.trim(), username: details.username.trim().toLowerCase() } },
        });
        if (signUpError) throw signUpError;
        // Supabase hides whether an email is taken: an existing account comes back with no identities.
        if (data.user && (data.user.identities?.length ?? 0) === 0) {
          setBusy(false);
          return setError(t('register.r02.emailExists'));
        }
        if (data.session) {
          // Email confirmation is switched off on this server: the account is already active.
          const problem = await onSession();
          setBusy(false);
          if (problem) setError(problem);
          return;
        }
      }
      setStage('code');
      setCode('');
      setCooldown(60);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function verify(token: string) {
    if (token.length !== 6) return setError(t('validation.code'));
    setBusy(true);
    setError(null);
    setInvalid(false);
    const { error: verifyError } = await createClient().auth.verifyOtp({ email: email.trim().toLowerCase(), token, type: 'signup' });
    if (verifyError) {
      setBusy(false);
      setInvalid(true);
      return setError(verifyError.message);
    }
    const problem = await onSession();
    setBusy(false);
    if (problem) setError(problem);
  }

  return (
    <Card
      icon="mail"
      title={t('register.r02.emailTitle')}
      body={t('register.r02.emailBody')}
      pill={
        verified ? (
          <StatusPill tone="done">{t('register.r02.statusVerified')}</StatusPill>
        ) : stage === 'code' ? (
          <StatusPill tone="sent">{t('register.r02.statusSent')}</StatusPill>
        ) : (
          <StatusPill tone="pending">{t('register.r02.statusPending')}</StatusPill>
        )
      }
    >
      <label htmlFor="reg-email" className="text-label-md text-on-surface">{t('register.r02.emailLabel')}</label>
      <div className="relative mt-2">
        <input
          id="reg-email"
          type="email"
          autoComplete="email"
          value={email}
          disabled={verified || busy}
          onChange={(e) => {
            setEmail(e.target.value);
            if (stage === 'code') setStage('enter');
          }}
          placeholder={t('register.r02.emailPlaceholder')}
          className={`${authInput} pr-28`}
        />
        {verified && <Icon name="verified" className="absolute right-4 top-1/2 -translate-y-1/2 text-success" />}
      </div>

      {!verified && (
        <div className="mt-4 rounded-2xl bg-input p-4">
          {stage === 'code' ? (
            <>
              <div className="flex items-center justify-between gap-2 text-label-md">
                <span className="text-on-surface">{t('register.r02.tokenLabel')}</span>
                <span className="text-brand-blue">{t('register.r02.checkInbox')}</span>
              </div>
              <p className="mt-1 text-body-sm text-on-surface-variant">{t('register.r02.emailSentTo', { email: email.trim() })}</p>
              <div className="mt-3">
                <CodeBoxes idPrefix="email-code" value={code} onChange={setCode} disabled={busy} invalid={invalid} onComplete={(c) => void verify(c)} />
              </div>
              <div className="mt-3 flex items-center justify-between gap-2 text-body-sm text-on-surface-variant">
                <span className="flex items-center gap-1"><Icon name="mail" className="!text-[16px]" /> {t('register.r02.validFor')}</span>
                {cooldown > 0 ? (
                  <span>{t('register.r02.resendIn', { time: clock(cooldown) })}</span>
                ) : (
                  <button type="button" onClick={send} className="text-label-md text-brand-blue hover:underline">{t('register.r02.resend')}</button>
                )}
              </div>
            </>
          ) : (
            <p className="text-body-md text-on-surface-variant">{t('register.r02.validFor')}</p>
          )}
        </div>
      )}

      {error && <div className="mt-3"><Alert tone="error">{error}</Alert></div>}

      {!verified && (
        <button
          type="button"
          disabled={busy}
          onClick={() => (stage === 'code' ? verify(code) : send())}
          className="btn-press mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0d3b85] text-title-md text-white hover:bg-[#0b3373] disabled:opacity-60 dark:bg-brand-blue"
        >
          <Icon name={busy ? 'progress_activity' : stage === 'code' ? 'verified' : 'send'} className={busy ? 'animate-spin' : ''} />
          {stage === 'code' ? t('register.r02.verifyEmail') : t('register.r02.sendEmail')}
        </button>
      )}
    </Card>
  );
}

/* ================= Mobile ================= */

interface SmsSent {
  phone: string;
  resendInSeconds: number;
  devCode?: string;
}

function MobileCard({ status, onStatus }: { status: RegistrationStatusDto | null; onStatus: (s: RegistrationStatusDto) => void }) {
  const { t } = useT();
  const locked = !status; // no account yet
  const verified = !!status?.phoneVerified;
  const [phone, setPhone] = useState((status?.phone ?? '').replace(/^\+94/, '0')); // the +94 prefix is shown beside the field
  const [sent, setSent] = useState<SmsSent | null>(null);
  const [code, setCode] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  useCountdown(cooldown, setCooldown);

  async function send() {
    if (!normalizeSriLankanPhone(phone)) return setError(t('validation.phone'));
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<SmsSent>('/account/phone/send-otp', { method: 'POST', body: JSON.stringify({ phone }) });
      setSent(res);
      setCode('');
      setCooldown(res.resendInSeconds);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function verify(value: string) {
    if (value.length !== 6) return setError(t('validation.code'));
    setBusy(true);
    setError(null);
    setInvalid(false);
    try {
      await apiFetch('/account/phone/verify', { method: 'POST', body: JSON.stringify({ phone, code: value }) });
      onStatus(await apiFetch<RegistrationStatusDto>('/account/registration'));
    } catch (e) {
      setInvalid(true);
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      icon="smartphone"
      title={t('register.r02.mobileTitle')}
      body={t('register.r02.mobileBody')}
      pill={
        verified ? (
          <StatusPill tone="done">{t('register.r02.statusVerified')}</StatusPill>
        ) : sent ? (
          <StatusPill tone="sent">{t('register.r02.statusSent')}</StatusPill>
        ) : (
          <StatusPill tone="pending">{t('register.r02.statusPending')}</StatusPill>
        )
      }
    >
      <label htmlFor="reg-phone" className="text-label-md text-on-surface">{t('register.r02.mobileLabel')}</label>
      <div className="mt-2 flex gap-2">
        <span className="neu-group flex h-12 shrink-0 items-center gap-1.5 rounded-xl px-3 text-label-lg text-on-surface">
          <span aria-hidden className="text-[16px]">🇱🇰</span> +94
        </span>
        <div className="relative flex-1">
          <input
            id="reg-phone"
            type="tel"
            autoComplete="tel-national"
            inputMode="tel"
            value={phone}
            disabled={locked || verified || busy}
            onChange={(e) => {
              setPhone(e.target.value);
              setSent(null);
            }}
            placeholder={t('register.r02.mobilePlaceholder')}
            className={`${authInput} pr-28`}
          />
          {verified && <Icon name="verified" className="absolute right-4 top-1/2 -translate-y-1/2 text-success" />}
        </div>
      </div>

      {locked ? (
        <p className="mt-4 flex items-start gap-2 rounded-2xl bg-input p-4 text-body-md text-on-surface-variant">
          <Icon name="lock" className="mt-0.5 text-brand-blue" /> {t('register.r02.mobileLocked')}
        </p>
      ) : (
        !verified &&
        sent && (
          <div className="mt-4 rounded-2xl bg-input p-4">
            <div className="flex items-center justify-between gap-2 text-label-md">
              <span className="text-on-surface">{t('register.r02.pinLabel')}</span>
              <span className="text-brand-blue">{t('register.r02.sentViaSms', { phone: sent.phone })}</span>
            </div>
            <div className="mt-3">
              <CodeBoxes idPrefix="sms-code" value={code} onChange={setCode} disabled={busy} invalid={invalid} onComplete={(c) => void verify(c)} />
            </div>
            <div className="mt-3 flex items-center justify-between gap-2 text-body-sm text-on-surface-variant">
              {cooldown > 0 ? (
                <span className="flex items-center gap-1"><Icon name="refresh" className="!text-[16px]" /> {t('register.r02.resendIn', { time: clock(cooldown) })}</span>
              ) : (
                <button type="button" onClick={send} className="text-label-md text-brand-blue hover:underline">{t('register.r02.resend')}</button>
              )}
              {sent.devCode && (
                // Development only: the API returns the code because no SMS provider is connected.
                <button type="button" onClick={() => setCode(sent.devCode!)} className="text-label-md text-brand-blue hover:underline">
                  {t('register.r02.fillTest')}
                </button>
              )}
            </div>
          </div>
        )
      )}

      {error && <div className="mt-3"><Alert tone="error">{error}</Alert></div>}

      {!verified && (
        <button
          type="button"
          disabled={locked || busy}
          onClick={() => (sent ? verify(code) : send())}
          className="btn-press mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-blue text-title-md text-on-brand-blue hover:bg-brand-blue-hover disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Icon name={busy ? 'progress_activity' : sent ? 'verified' : 'sms'} className={busy ? 'animate-spin' : ''} />
          {sent ? t('register.r02.verifyMobile') : t('register.r02.sendSms')}
        </button>
      )}
    </Card>
  );
}

/* ================= Salon location ================= */

interface SalonForm {
  tradeName: string;
  phone: string;
  street: string;
  city: string;
  district: string;
  province: string;
  postalCode: string;
  latitude: number | null;
  longitude: number | null;
}

function SalonCard({ status, onStatus }: { status: RegistrationStatusDto | null; onStatus: (s: RegistrationStatusDto) => void }) {
  const { t } = useT();
  const salon = status?.salon ?? null;
  const [editing, setEditing] = useState(false);
  const locked = !status;
  const canEdit = !!salon && salon.status === 'NOT_SUBMITTED';

  return (
    <section className="rounded-2xl border border-border bg-surface-container-lowest p-5 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-headline-sm text-on-surface">
            <Icon name="storefront" className="text-brand-blue" /> {t('register.r02.salonTitle')}
          </h2>
          <p className="mt-1 text-body-md text-on-surface-variant">{t('register.r02.salonBody')}</p>
        </div>
        {salon && canEdit && !editing && (
          <button type="button" onClick={() => setEditing(true)} className="neu-icon btn-press inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-label-lg text-brand-blue">
            <Icon name="location_on" className="!text-[18px]" /> {t('register.r02.changePin')}
          </button>
        )}
      </div>

      {locked ? (
        <p className="mt-4 flex items-start gap-2 rounded-2xl bg-input p-4 text-body-md text-on-surface-variant">
          <Icon name="lock" className="mt-0.5 text-brand-blue" /> {t('register.r02.mobileLocked')}
        </p>
      ) : salon && !editing ? (
        <SalonSummary salon={salon} />
      ) : (
        <SalonEditor
          salon={salon}
          defaultPhone={status?.phone ?? ''}
          onCancel={salon ? () => setEditing(false) : undefined}
          onSaved={async () => {
            onStatus(await apiFetch<RegistrationStatusDto>('/account/registration'));
            setEditing(false);
          }}
        />
      )}
    </section>
  );
}

function MapPreview({ lat, lng }: { lat: number | null; lng: number | null }) {
  const { t } = useT();
  return (
    <div className="relative h-40 overflow-hidden rounded-xl bg-[#dfe8fb] dark:bg-[#1a3150] md:h-full md:min-h-40">
      <svg aria-hidden viewBox="0 0 400 200" className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid slice">
        <rect width="400" height="200" className="fill-[#e8effc] dark:fill-[#172943]" />
        <rect x="0" y="0" width="90" height="200" className="fill-[#d5e2fa] dark:fill-[#15243c]" />
        <g className="stroke-white dark:stroke-[#2b4566]" strokeWidth="10" fill="none">
          <path d="M80 60 L400 50" />
          <path d="M60 120 L400 110" />
          <path d="M80 170 L400 165" />
        </g>
        <path d="M150 0 L170 200" className="stroke-[#9ec0f5] dark:stroke-[#3478d4]" strokeWidth="6" />
        <rect x="200" y="70" width="40" height="30" rx="4" className="fill-[#cfdcf8] dark:fill-[#203653]" />
        <rect x="255" y="68" width="55" height="34" rx="4" className="fill-[#cfdcf8] dark:fill-[#203653]" />
        <rect x="190" y="125" width="60" height="18" rx="4" className="fill-[#cfdcf8] dark:fill-[#203653]" />
      </svg>
      {lat !== null && lng !== null ? (
        <span className="absolute left-[42%] top-[42%] flex h-8 w-8 items-center justify-center">
          <span className="absolute h-8 w-8 animate-ping rounded-full bg-gold/50" />
          <span className="relative h-4 w-4 rounded-full border-2 border-white bg-brand-blue shadow" />
        </span>
      ) : (
        <span className="absolute inset-0 flex items-center justify-center p-4 text-center text-body-sm text-on-surface-variant">{t('register.r02.pinMissing')}</span>
      )}
    </div>
  );
}

function SalonSummary({ salon }: { salon: NonNullable<RegistrationStatusDto['salon']> }) {
  const { t } = useT();
  const hasPin = salon.latitude !== null && salon.longitude !== null;
  return (
    <div className="mt-4 grid gap-4 rounded-2xl bg-input p-4 md:grid-cols-[minmax(0,380px)_1fr]">
      <MapPreview lat={salon.latitude} lng={salon.longitude} />
      <div className="space-y-2 py-1">
        <p className="flex flex-wrap items-center gap-2 text-title-md text-on-surface">
          {salon.tradeName}
          <span className="rounded-md bg-gold/25 px-2 py-0.5 text-label-md text-[#7a5800] dark:text-gold">{t('register.r02.primary')}</span>
        </p>
        <p className="text-body-lg text-on-surface">
          {[salon.street, salon.city, salon.district, `${salon.province}${salon.postalCode ? `, ${salon.postalCode}` : ''}`].join(', ')}
        </p>
        {salon.phone && (
          <p className="flex items-center gap-1.5 text-body-md text-on-surface-variant"><Icon name="call" className="!text-[16px]" /> {salon.phone}</p>
        )}
        {hasPin ? (
          <p className="flex flex-wrap items-center gap-3 text-body-md">
            <span className="inline-flex items-center gap-1 rounded-full bg-brand-blue-soft px-2.5 py-1 text-label-md text-brand-blue"><Icon name="check_circle" className="!text-[14px]" /> {t('register.r02.pinSet')}</span>
            <a href={`https://www.openstreetmap.org/?mlat=${salon.latitude}&mlon=${salon.longitude}#map=17/${salon.latitude}/${salon.longitude}`} target="_blank" rel="noreferrer" className="text-label-md text-brand-blue hover:underline">
              {t('register.r02.viewMap')} ↗
            </a>
          </p>
        ) : (
          <p className="text-body-sm text-on-surface-variant">{t('register.r02.pinMissing')}</p>
        )}
      </div>
    </div>
  );
}

function SalonEditor({
  salon,
  defaultPhone,
  onCancel,
  onSaved,
}: {
  salon: RegistrationStatusDto['salon'];
  defaultPhone: string;
  onCancel?: () => void;
  onSaved: () => Promise<void>;
}) {
  const { t } = useT();
  const [form, setForm] = useState<SalonForm>(() => ({
    tradeName: salon?.tradeName ?? '',
    phone: salon?.phone ?? defaultPhone,
    street: salon?.street ?? '',
    city: salon?.city ?? '',
    district: salon?.district ?? '',
    province: salon?.province ?? '',
    postalCode: salon?.postalCode ?? '',
    latitude: salon?.latitude ?? null,
    longitude: salon?.longitude ?? null,
  }));
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof SalonForm>(k: K, v: SalonForm[K]) => setForm((f) => ({ ...f, [k]: v, ...(k === 'province' ? { district: '' } : {}) }));

  const locate = useCallback(() => {
    if (!navigator.geolocation) return setError(t('register.r02.locationDenied'));
    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setForm((f) => ({ ...f, latitude: +pos.coords.latitude.toFixed(6), longitude: +pos.coords.longitude.toFixed(6) }));
      },
      () => {
        setLocating(false);
        setError(t('register.r02.locationDenied'));
      },
      { enableHighAccuracy: true, timeout: 12000 },
    );
  }, [t]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (form.tradeName.trim().length < 2 || form.street.trim().length < 3 || form.city.trim().length < 2 || !form.province || !form.district) {
      return setError(t('validation.required'));
    }
    if (!normalizeSriLankanPhone(form.phone)) return setError(t('validation.phone'));
    setBusy(true);
    setError(null);
    const body = {
      tradeName: form.tradeName.trim(),
      phone: form.phone,
      street: form.street.trim(),
      city: form.city.trim(),
      district: form.district,
      province: form.province,
      ...(form.postalCode ? { postalCode: form.postalCode } : {}),
      ...(form.latitude !== null && form.longitude !== null ? { latitude: form.latitude, longitude: form.longitude } : {}),
    };
    try {
      if (salon) await apiFetch<SalonDto>(`/salons/${salon.id}`, { method: 'PATCH', body: JSON.stringify(body) });
      else await apiFetch<SalonDto>('/salons', { method: 'POST', body: JSON.stringify(body) });
      await onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('common.networkError'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} noValidate className="mt-4 grid gap-5 rounded-2xl bg-input p-4 md:grid-cols-[minmax(0,320px)_1fr] md:p-5">
      <div className="space-y-3">
        <MapPreview lat={form.latitude} lng={form.longitude} />
        <button type="button" onClick={locate} disabled={locating} className="neu-icon btn-press flex h-11 w-full items-center justify-center gap-2 rounded-xl text-label-lg text-brand-blue">
          <Icon name={locating ? 'progress_activity' : 'my_location'} className={locating ? 'animate-spin' : ''} />
          {locating ? t('register.r02.locating') : t('register.r02.useLocation')}
        </button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label={t('register.r02.salonName')} value={form.tradeName} onChange={(v) => set('tradeName', v)} placeholder={t('register.r02.salonNamePlaceholder')} />
        <Input label={t('register.r02.salonPhone')} value={form.phone} onChange={(v) => set('phone', v)} type="tel" placeholder={t('register.r02.mobilePlaceholder')} />
        <div className="sm:col-span-2">
          <Input label={t('register.r02.street')} value={form.street} onChange={(v) => set('street', v)} />
        </div>
        <label className="block">
          <span className="text-label-md text-on-surface">{t('register.r02.province')} <span className="text-error">*</span></span>
          <select value={form.province} onChange={(e) => set('province', e.target.value)} className={`${authInput} mt-2 bg-surface-container-lowest`}>
            <option value="">—</option>
            {SRI_LANKA_PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="text-label-md text-on-surface">{t('register.r02.district')} <span className="text-error">*</span></span>
          <select value={form.district} disabled={!form.province} onChange={(e) => set('district', e.target.value)} className={`${authInput} mt-2 bg-surface-container-lowest`}>
            <option value="">—</option>
            {(SRI_LANKA_DISTRICTS[form.province] ?? []).map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </label>
        <Input label={t('register.r02.city')} value={form.city} onChange={(v) => set('city', v)} />
        <Input label={t('register.r02.postal')} value={form.postalCode} onChange={(v) => set('postalCode', v.replace(/\D/g, '').slice(0, 5))} optional inputMode="numeric" />
        {error && <div className="sm:col-span-2"><Alert tone="error">{error}</Alert></div>}
        <div className="flex flex-wrap gap-3 sm:col-span-2">
          <button type="submit" disabled={busy} className="btn-press flex h-11 items-center gap-2 rounded-xl bg-brand-blue px-5 text-label-lg text-on-brand-blue hover:bg-brand-blue-hover disabled:opacity-60">
            <Icon name={busy ? 'progress_activity' : 'save'} className={busy ? 'animate-spin' : ''} /> {t('register.r02.saveSalon')}
          </button>
          {onCancel && (
            <button type="button" onClick={onCancel} className="h-11 rounded-xl px-4 text-label-lg text-on-surface-variant hover:bg-surface-container">
              {t('common.cancel')}
            </button>
          )}
        </div>
      </div>
    </form>
  );
}

function Input({
  label,
  value,
  onChange,
  optional,
  ...rest
}: { label: string; value: string; onChange: (v: string) => void; optional?: boolean } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const { t } = useT();
  return (
    <label className="block">
      <span className="text-label-md text-on-surface">
        {label} {optional ? <span className="font-normal text-on-surface-variant">({t('common.optional')})</span> : <span className="text-error">*</span>}
      </span>
      <input {...rest} value={value} onChange={(e) => onChange(e.target.value)} className={`${authInput} mt-2 bg-surface-container-lowest`} />
    </label>
  );
}
