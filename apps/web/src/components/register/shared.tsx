'use client';

import type { AppLanguage } from '@bossone/shared';
import { useEffect, useRef } from 'react';
import { useT } from '@/i18n/provider';
import type { TKey } from '@/i18n/translate';
import { Icon } from '../ui';

export type Step = 'details' | 'contact' | 'identity' | 'preferences' | 'success';
export const STEPS: { key: Exclude<Step, 'success'>; label: TKey }[] = [
  { key: 'details', label: 'register.steps.details' },
  { key: 'contact', label: 'register.steps.contact' },
  { key: 'identity', label: 'register.steps.identity' },
  { key: 'preferences', label: 'register.steps.preferences' },
];

/** R01 answers. Kept in memory only; the password is never written to storage. */
export interface DetailsForm {
  username: string;
  fullLegalName: string;
  nicNumber: string;
  birthDay: string;
  birthMonth: string;
  password: string;
  confirm: string;
  birthdayGreetings: boolean;
  marketingOptIn: boolean;
  acceptTerms: boolean;
  acceptPrivacy: boolean;
  preferredLanguage: AppLanguage;
}

export const EMPTY_DETAILS: DetailsForm = {
  username: '',
  fullLegalName: '',
  nicNumber: '',
  birthDay: '',
  birthMonth: '',
  password: '',
  confirm: '',
  birthdayGreetings: false,
  marketingOptIn: false,
  acceptTerms: false,
  acceptPrivacy: false,
  preferredLanguage: 'en',
};

/** Non-sensitive R01 fields survive a page refresh (sessionStorage, this tab only). */
const DRAFT_KEY = 'bossone-register-draft';
export function saveDraft(form: DetailsForm) {
  try {
    const { password: _p, confirm: _c, ...rest } = form;
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(rest));
  } catch {
    // storage unavailable: the form just starts empty after a refresh
  }
}
export function loadDraft(): Partial<DetailsForm> {
  try {
    return JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? '{}') as Partial<DetailsForm>;
  } catch {
    return {};
  }
}
export function clearDraft() {
  try {
    sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // ignore
  }
}

/** The four-step progress card (R01-R04) and its completed version (R05). */
export function StepProgress({ current }: { current: Step }) {
  const { t } = useT();
  const index = current === 'success' ? STEPS.length : STEPS.findIndex((s) => s.key === current);
  return (
    <nav aria-label={t('register.progress')} className="rounded-2xl border border-border bg-surface-container-lowest p-4 shadow-[0_10px_30px_-24px_rgb(15_32_66/0.5)] md:px-6">
      <ol className="grid grid-cols-4 gap-2">
        {STEPS.map((s, i) => {
          const state = i < index ? 'done' : i === index ? 'current' : 'upcoming';
          return (
            <li key={s.key} aria-current={state === 'current' ? 'step' : undefined} className={`flex items-center gap-3 rounded-xl p-1.5 md:p-2 ${state === 'current' ? 'bg-brand-blue-soft' : ''}`}>
              <span
                data-state={state}
                className={`step-dot flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-label-lg transition-colors md:h-10 md:w-10 ${
                  state === 'done'
                    ? 'bg-brand-blue text-on-brand-blue'
                    : state === 'current'
                      ? 'bg-[#0f2042] text-white dark:bg-brand-blue'
                      : 'border border-border bg-surface-container-low text-on-surface-variant'
                }`}
              >
                {state === 'done' ? <Icon name="check" className="check-draw !text-[18px]" /> : String(i + 1).padStart(2, '0')}
              </span>
              <span className="hidden min-w-0 md:block">
                <span className={`block text-label-sm uppercase tracking-[0.08em] ${state === 'current' ? 'text-brand-blue' : 'text-on-surface-variant'}`}>
                  {state === 'current' ? (i === STEPS.length - 1 ? t('register.finalStep') : t('register.currentStage')) : t('register.stepN', { n: String(i + 1).padStart(2, '0') })}
                </span>
                <span className={`block truncate text-label-lg ${state === 'upcoming' ? 'text-on-surface-variant' : 'text-on-surface'}`}>{t(s.label)}</span>
              </span>
              <span className="sr-only">
                {t(s.label)}: {state === 'done' ? t('register.completed') : state === 'current' ? t('register.currentStage') : ''}
              </span>
            </li>
          );
        })}
      </ol>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-container" aria-hidden>
        <div className="step-fill h-full rounded-full bg-gradient-to-r from-brand-blue to-[#4f8ee6]" style={{ width: `${((index + (current === 'success' ? 0 : 0.5)) / STEPS.length) * 100}%` }} />
      </div>
      <p className="mt-2 text-body-sm text-on-surface-variant md:hidden">
        {current === 'success' ? t('register.r05.progressDone') : `${t('register.stepOf', { n: index + 1, total: STEPS.length })} · ${t(STEPS[index].label)}`}
      </p>
    </nav>
  );
}

/** Six single-digit boxes for a one-time code. Paste fills all boxes. */
export function CodeBoxes({
  value,
  onChange,
  disabled,
  invalid,
  idPrefix,
  onComplete,
}: {
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  invalid?: boolean;
  idPrefix: string;
  onComplete?: (code: string) => void;
}) {
  const { t } = useT();
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? '');

  useEffect(() => {
    if (value.length === 6) onComplete?.(value);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const set = (i: number, d: string) => {
    const next = digits.slice();
    next[i] = d;
    onChange(next.join('').slice(0, 6));
  };

  return (
    <div className={`grid grid-cols-6 gap-2 md:gap-3 ${invalid ? 'shake' : ''}`}>
      {digits.map((d, i) => (
        <input
          key={i}
          id={`${idPrefix}-${i}`}
          ref={(el) => {
            refs.current[i] = el;
          }}
          value={d}
          disabled={disabled}
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          maxLength={1}
          aria-label={t('register.r02.codeLabel', { n: i + 1 })}
          aria-invalid={invalid || undefined}
          data-filled={!!d}
          onChange={(e) => {
            const raw = e.target.value.replace(/\D/g, '');
            if (raw.length > 1) {
              onChange(raw.slice(0, 6));
              refs.current[Math.min(raw.length, 5)]?.focus();
              return;
            }
            set(i, raw);
            if (raw && i < 5) refs.current[i + 1]?.focus();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Backspace' && !digits[i] && i > 0) refs.current[i - 1]?.focus();
            if (e.key === 'ArrowLeft' && i > 0) refs.current[i - 1]?.focus();
            if (e.key === 'ArrowRight' && i < 5) refs.current[i + 1]?.focus();
          }}
          onPaste={(e) => {
            const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
            if (pasted) {
              e.preventDefault();
              onChange(pasted);
              refs.current[Math.min(pasted.length, 5)]?.focus();
            }
          }}
          className="otp-box h-14 w-full rounded-xl border border-border bg-surface-container-lowest text-center font-display text-[22px] font-semibold text-brand-blue shadow-[0_2px_6px_rgb(var(--c-shadow)/0.06)] focus:border-brand-blue focus:outline-none focus:ring-4 focus:ring-brand-blue/15 disabled:opacity-50 aria-[invalid=true]:border-error"
        />
      ))}
    </div>
  );
}

/** mm:ss for the resend countdown. */
export function clock(seconds: number): string {
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

export function useCountdown(seconds: number, setSeconds: (fn: (s: number) => number) => void) {
  useEffect(() => {
    if (seconds <= 0) return;
    const timer = window.setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [seconds, setSeconds]);
}

/** Small status pill ("Pending Code", "Verified"...). */
export function StatusPill({ tone, children }: { tone: 'pending' | 'sent' | 'done'; children: React.ReactNode }) {
  const style =
    tone === 'done'
      ? 'bg-success-container text-success'
      : tone === 'sent'
        ? 'bg-brand-blue-soft text-brand-blue'
        : 'bg-gold/15 text-[#7a5800] dark:text-gold';
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-label-md ${style}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${tone === 'done' ? 'bg-success' : tone === 'sent' ? 'bg-brand-blue' : 'bg-gold'}`} />
      {children}
    </span>
  );
}

/** Bottom action bar used by R02-R04: back link, checklist, primary action. */
export function StepFooter({ back, checks, children }: { back?: React.ReactNode; checks?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-border bg-surface-container-lowest p-4 md:flex-row md:items-center md:justify-between md:p-5">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        {back}
        {checks}
      </div>
      <div className="flex flex-wrap items-center justify-end gap-3">{children}</div>
    </div>
  );
}

export function CheckItem({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-label-md ${ok ? 'text-brand-blue' : 'text-on-surface-variant'}`}>
      <Icon name={ok ? 'check_circle' : 'radio_button_unchecked'} className="!text-[16px]" /> {children}
    </span>
  );
}
