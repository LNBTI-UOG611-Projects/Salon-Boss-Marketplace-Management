'use client';
import {
  isValidBirthday,
  normalizeUsername,
  type CustomerProfileDto,
  type SalonDto,
  type VerificationStatus,
} from '@bossone/shared';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useT } from '@/i18n/provider';
import type { TKey } from '@/i18n/translate';
import { apiFetch } from '@/lib/api';
import { PageSkeleton } from '../customer-gate';
import { Portal, useOverlay } from '../overlay';
import { useShop } from '../shop-context';
import { Icon, Modal } from '../ui';
import { ThemeToggle } from '../theme';
import { LoadFailed } from './orders-view';

export interface ProfileData {
  profile: CustomerProfileDto;
  salons: SalonDto[];
}

const IDENTITY_STATUS_LABEL: Record<VerificationStatus, TKey> = {
  NOT_SUBMITTED: 'me.identityNotSubmitted',
  PENDING_REVIEW: 'me.identityPending',
  VERIFIED: 'me.verifiedAccount',
  CLARIFICATION_REQUIRED: 'me.identityClarification',
  REJECTED: 'me.identityRejected',
};

/**
 * My Profile (design H11): who the customer is, how we reach them, their salons, the choices that
 * personalise the shop, and account security. "Edit Profile" opens a side panel for name, username
 * and birthday.
 */
export function ProfileView({ initial = null }: { initial?: ProfileData | null } = {}) {
  const { t } = useT();
  const pathname = usePathname();
  const { signOut } = useShop();
  const [data, setData] = useState<ProfileData | null>(initial);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [editing, setEditing] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (initial && reload === 0) return;
    Promise.all([
      apiFetch<CustomerProfileDto>('/account/profile'),
      apiFetch<SalonDto[]>('/salons').catch(() => [] as SalonDto[]),
    ])
      .then(([profile, salons]) => {
        setData({ profile, salons });
        setError(null);
      })
      .catch((e: Error) => setError(e.message));
  }, [reload, initial]);

  if (!data) {
    if (error) return <LoadFailed message={error} onRetry={() => setReload((n) => n + 1)} />;
    return <PageSkeleton rows={3} />;
  }

  const p = data.profile;
  const salons = data.salons.filter((s) => !s.archived);
  const active = salons.find((s) => s.isActive) ?? salons[0];
  const name = p.fullName || p.fullLegalName || p.email || '';
  const verified = p.identityStatus === 'VERIFIED';
  const identityNeedsAction = p.identityStatus === 'NOT_SUBMITTED' || p.identityStatus === 'CLARIFICATION_REQUIRED' || p.identityStatus === 'REJECTED';

  const steps: { done: boolean; key: TKey; href: string }[] = [
    { done: p.emailVerified && p.phoneVerified, key: 'me.stepContact', href: '/register' },
    { done: p.identityStatus === 'VERIFIED' || p.identityStatus === 'PENDING_REVIEW', key: 'me.stepIdentity', href: '/account/verification' },
    { done: salons.some((s) => s.status === 'VERIFIED' || s.status === 'PENDING_REVIEW'), key: 'me.stepSalon', href: '/account/salons' },
  ];
  const unfinished = steps.some((s) => !s.done);
  const quickGroups: { title: TKey; links: [string, TKey, string][] }[] = [
    { title: 'accountHub.shopping', links: [['/account/wishlist', 'accountNav.wishlist', 'favorite'], ['/account/regular-products', 'accountNav.regular', 'inventory_2'], ['/account/buy-again', 'accountNav.buyAgain', 'replay'], ['/account/loyalty', 'accountNav.loyalty', 'auto_awesome']] },
    { title: 'accountHub.personalBusiness', links: [['/account/profile', 'accountHub.profileContact', 'person'], ['/account/salons', 'accountNav.salons', 'storefront'], ['/account/addresses', 'accountNav.addresses', 'location_on'], ['/account/verification', 'accountNav.verification', 'verified']] },
    { title: 'accountHub.preferences', links: [['/account/preferences', 'accountNav.preferences', 'tune'], ['/account/profile#language-pref', 'accountHub.language', 'language'], ['/account/notifications?tab=preferences', 'accountHub.notificationPreferences', 'notifications'], ['/account/security', 'accountNav.security', 'lock'], ['/account/privacy', 'accountNav.privacy', 'shield']] },
    { title: 'accountHub.documentsCommunication', links: [['/account/invoices', 'accountNav.invoices', 'receipt_long'], ['/support/orders', 'nav.orderChats', 'chat'], ['/support/requests', 'nav.supportRequests', 'forum']] },
  ];

  return (
    <div className="space-y-4 md:space-y-5">
      {/* Header */}
      <section className="profile-hero rise-in relative overflow-hidden rounded-2xl p-4 md:rounded-3xl md:p-6">
        <div className="relative flex flex-col gap-4 md:flex-row md:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-4 md:gap-5">
            <span className="avatar-ring relative flex h-16 w-16 shrink-0 items-center justify-center rounded-full md:h-20 md:w-20" aria-hidden="true">
              <span className="font-display text-[26px] font-bold text-brand-blue">{initials(name)}</span>
              <span className={`absolute bottom-1 right-1 h-4 w-4 rounded-full border-2 border-surface-container-lowest ${verified ? 'bg-success-dot' : 'bg-gold'}`} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate font-display text-[22px] font-bold tracking-[-0.02em] text-on-surface md:text-[28px]">{name}</h1>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-on-surface-variant">
                {p.username && <span>@{p.username}</span>}
                <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${verified ? 'bg-success-container text-success' : identityNeedsAction ? 'bg-error-container text-on-error-container' : 'bg-gold/25 text-[#7a5200] dark:text-gold'}`}>
                  {t(IDENTITY_STATUS_LABEL[p.identityStatus])}
                </span>
              </div>
              <p className="mt-1 flex min-w-0 items-center gap-1.5 truncate text-[13px] text-on-surface-variant">
                <Icon name="storefront" className="!text-[16px] shrink-0" />
                <span className="truncate">{active?.tradeName ? `${t('me.activeSalon')}: ${active.tradeName}${active.branchTag ? ` (${active.branchTag})` : ''}` : t('me.noSalons')}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="btn-press inline-flex h-11 items-center justify-center gap-2 self-stretch rounded-xl bg-navy px-4 text-label-lg text-white transition-transform active:scale-[0.98] dark:bg-[#2f78db] md:self-auto"
          >
            <Icon name="edit_note" className="!text-[20px]" /> {t('me.editProfile')}
          </button>
        </div>
      </section>

      {unfinished && (
        <section className={`rise-in rounded-2xl border p-4 ${identityNeedsAction ? 'border-error/40 bg-error-container/60' : 'border-gold/50 bg-gold/10'}`} aria-labelledby="account-setup-title">
          <h2 id="account-setup-title" className="flex items-center gap-2 text-[14px] font-semibold text-on-surface">
            <Icon name={identityNeedsAction ? 'warning' : 'flag'} className={identityNeedsAction ? 'text-error' : 'text-[#b07a00] dark:text-gold'} /> {t('me.finishSetup')}
          </h2>
          <ol className="mt-2 grid gap-2 sm:grid-cols-3">
            {steps.map((s) => (
              <li key={s.key}>
                {s.done ? (
                  <span className="flex items-center gap-2 text-[14px] text-on-surface-variant">
                    <Icon name="check_circle" filled className="!text-[19px] text-success" /> {t(s.key)}
                  </span>
                ) : (
                  <Link href={s.href} className="flex items-center gap-2 text-[14px] font-semibold text-brand-blue hover:underline">
                    <Icon name="radio_button_unchecked" className="!text-[19px]" /> {t(s.key)} <Icon name="arrow_forward" className="!text-[16px]" />
                  </Link>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}

      <nav aria-label={t('accountHub.navLabel')} className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {quickGroups.map((group, groupIndex) => (
          <section key={group.title} className="rounded-2xl border border-border bg-surface-container-lowest p-3">
            <h2 className="px-2 pb-2 text-[13px] font-bold text-on-surface">{t(group.title)}</h2>
            <div className={groupIndex === 0 ? 'grid grid-cols-2 gap-2' : 'divide-y divide-border'}>
              {group.links.map(([href, key, icon]) => (
                <Link
                  key={`${href}-${key}`}
                  href={href}
                  aria-current={pathname === href.split('?')[0] ? 'page' : undefined}
                  className={`group flex min-h-11 min-w-0 items-center gap-2 rounded-xl px-2.5 py-2 text-[12.5px] text-on-surface transition-colors hover:bg-surface-container ${groupIndex === 0 ? 'flex-col items-start justify-center gap-1.5 border border-border bg-surface-container-low px-3 py-3 font-semibold hover:border-brand-blue/40' : ''}`}
                >
                  <Icon name={icon} className={`!text-[18px] shrink-0 text-brand-blue ${groupIndex === 0 ? '!text-[20px]' : ''}`} />
                  <span className="min-w-0 flex-1 leading-snug">{t(key)}</span>
                  {groupIndex !== 0 && <Icon name="chevron_right" className="!text-[17px] shrink-0 text-on-surface-variant transition-transform group-hover:translate-x-0.5" />}
                </Link>
              ))}
              {groupIndex === 2 && (
                <div className="flex min-h-11 items-center justify-between gap-2 px-2.5 py-2">
                  <span className="flex min-w-0 items-center gap-2 text-[12.5px] text-on-surface">
                    <Icon name="dark_mode" className="!text-[18px] shrink-0 text-brand-blue" />
                    <span className="min-w-0 leading-snug">{t('accountHub.appearance')}</span>
                  </span>
                  <ThemeToggle />
                </div>
              )}
            </div>
          </section>
        ))}
      </nav>

      <div className="flex justify-end border-t border-border pt-3">
        <button
          type="button"
          disabled={signingOut}
          onClick={async () => {
            setSigningOut(true);
            await signOut();
          }}
          className="btn-press inline-flex min-h-11 items-center gap-2 rounded-xl bg-error-container px-4 text-[13.5px] font-semibold text-on-error-container transition-transform active:scale-[0.98] disabled:opacity-60"
        >
          <Icon name={signingOut ? 'progress_activity' : 'logout'} className={`!text-[18px] ${signingOut ? 'animate-spin' : ''}`} /> {t('me.signOut')}
        </button>
      </div>

      {editing && (
        <EditProfilePanel
          profile={p}
          onClose={() => setEditing(false)}
          onSaved={(profile) => {
            setData((d) => d && { ...d, profile });
            setEditing(false);
          }}
        />
      )}
    </div>
  );
}

/* ---------------- Edit panel ---------------- */

type UsernameState = 'idle' | 'checking' | 'free' | 'taken' | 'invalid';

function EditProfilePanel({ profile, onClose, onSaved }: { profile: CustomerProfileDto; onClose: () => void; onSaved: (p: CustomerProfileDto) => void }) {
  const { t } = useT();
  const { toast } = useShop();
  const start = {
    fullName: profile.fullName ?? '',
    username: profile.username ?? '',
    day: profile.birthDay ? String(profile.birthDay) : '',
    month: profile.birthMonth ? String(profile.birthMonth) : '',
    greetings: profile.birthdayGreetings,
  };
  const [form, setForm] = useState(start);
  const [username, setUsername] = useState<UsernameState>('idle');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const first = useRef<HTMLInputElement>(null);
  const check = useRef(0);

  const dirty = JSON.stringify(form) !== JSON.stringify(start);
  const tryClose = () => {
    if (busy) return;
    if (dirty) setConfirmDiscard(true);
    else onClose();
  };
  // While the "discard?" question is open, Escape answers that question instead of closing the panel.
  useOverlay(true, () => !confirmDiscard && tryClose());
  useEffect(() => {
    first.current?.focus();
  }, []);

  // Checks the username shortly after typing stops.
  useEffect(() => {
    const raw = form.username.trim().replace(/^@/, '');
    if (!raw || raw.toLowerCase() === (profile.username ?? '').toLowerCase()) return setUsername('idle');
    if (!normalizeUsername(raw)) return setUsername('invalid');
    setUsername('checking');
    const id = ++check.current;
    const timer = setTimeout(() => {
      apiFetch<{ valid: boolean; available: boolean }>(`/account/username-available?username=${encodeURIComponent(raw)}`)
        .then((r) => id === check.current && setUsername(!r.valid ? 'invalid' : r.available ? 'free' : 'taken'))
        .catch(() => id === check.current && setUsername('idle'));
    }, 400);
    return () => clearTimeout(timer);
  }, [form.username, profile.username]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (form.fullName.trim().length < 2) next.fullName = t('me.nameRequired');
    const rawUser = form.username.trim().replace(/^@/, '');
    if (rawUser && !normalizeUsername(rawUser)) next.username = t('me.usernameInvalid');
    if (username === 'taken') next.username = t('me.usernameTaken');
    if (!!form.day !== !!form.month) next.birthday = t('me.birthdayBoth');
    else if (form.day && !isValidBirthday(Number(form.day), Number(form.month))) next.birthday = t('me.birthdayInvalid');
    setErrors(next);
    if (Object.keys(next).length) return;

    setBusy(true);
    try {
      const body: Record<string, unknown> = { fullName: form.fullName.trim(), birthdayGreetings: form.greetings };
      if (rawUser && rawUser.toLowerCase() !== (profile.username ?? '').toLowerCase()) body.username = rawUser;
      body.birthDay = form.day ? Number(form.day) : null;
      body.birthMonth = form.month ? Number(form.month) : null;
      const saved = await apiFetch<CustomerProfileDto>('/account/profile', { method: 'PATCH', body: JSON.stringify(body) });
      toast(t('me.savedToast'), 'success');
      onSaved(saved);
    } catch (err) {
      setErrors({ form: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  const days = form.month ? daysIn(Number(form.month)) : 31;
  const fieldClass = (key: string) => `field-well h-12 w-full rounded-xl px-3.5 text-[15px] text-on-surface outline-none ${errors[key] ? 'ring-2 ring-error/60' : ''}`;
  const userHint: Record<UsernameState, { text: string; tone: string; icon?: string }> = {
    idle: { text: t('me.usernameHint'), tone: 'text-on-surface-variant' },
    checking: { text: t('me.usernameChecking'), tone: 'text-on-surface-variant', icon: 'progress_activity' },
    free: { text: t('me.usernameFree'), tone: 'text-success', icon: 'check_circle' },
    taken: { text: t('me.usernameTaken'), tone: 'text-error', icon: 'error' },
    invalid: { text: t('me.usernameInvalid'), tone: 'text-error', icon: 'error' },
  };
  const hint = userHint[username];

  return (
    <Portal>
      <div className="fixed inset-0 z-[90]" role="dialog" aria-modal="true" aria-labelledby="edit-profile-title">
        <button type="button" className="overlay-in scrim absolute inset-0 " aria-label={t('common.close')} onClick={tryClose} />
        <form onSubmit={submit} noValidate className="panel-in absolute inset-y-0 right-0 flex w-[min(100vw,480px)] flex-col bg-surface-container-lowest shadow-2xl">
          <div className="panel-head relative px-6 pb-5 pt-6">
            <button type="button" onClick={tryClose} disabled={busy} className="hdr-btn absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-xl" aria-label={t('common.close')}>
              <Icon name="close" />
            </button>
            <span className="inline-flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-[0.1em] text-brand-blue">
              <span className="pulse-dot h-2 w-2 rounded-full bg-brand-blue" /> {t('me.editEyebrow')}
            </span>
            <h2 id="edit-profile-title" className="mt-2 pr-12 font-display text-[24px] font-bold tracking-[-0.02em] text-on-surface">{t('me.editTitle')}</h2>
            <p className="mt-1 text-[14px] text-on-surface-variant">{t('me.editText')}</p>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
            <div>
              <label htmlFor="ep-name" className="text-[14px] font-semibold text-on-surface">
                {t('me.displayName')} <span className="text-error">*</span>
              </label>
              <input
                id="ep-name"
                ref={first}
                value={form.fullName}
                maxLength={120}
                autoComplete="name"
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className={`${fieldClass('fullName')} mt-1.5`}
                aria-invalid={!!errors.fullName}
              />
              <p className={`mt-1 text-[12.5px] ${errors.fullName ? 'text-error' : 'text-on-surface-variant'}`}>{errors.fullName ?? t('me.fullNameHint')}</p>
            </div>

            <div>
              <label htmlFor="ep-user" className="text-[14px] font-semibold text-on-surface">{t('me.username')}</label>
              <div className={`${fieldClass('username')} mt-1.5 flex items-center gap-1`}>
                <span className="text-on-surface-variant">@</span>
                <input
                  id="ep-user"
                  value={form.username.replace(/^@/, '')}
                  maxLength={30}
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  onChange={(e) => setForm({ ...form, username: e.target.value.replace(/\s/g, '') })}
                  className="h-full min-w-0 flex-1 bg-transparent outline-none"
                  aria-invalid={!!errors.username || username === 'taken' || username === 'invalid'}
                />
                {hint.icon && <Icon name={hint.icon} className={`!text-[19px] ${hint.tone} ${username === 'checking' ? 'animate-spin' : ''}`} />}
              </div>
              <p className={`mt-1 text-[12.5px] ${errors.username ? 'text-error' : hint.tone}`} aria-live="polite">{errors.username ?? hint.text}</p>
            </div>

            <fieldset>
              <legend className="text-[14px] font-semibold text-on-surface">{t('me.birthdayLabel')}</legend>
              <div className="mt-1.5 grid grid-cols-[1fr_1.4fr] gap-3">
                <label className={`${fieldClass('birthday')} relative flex items-center`}>
                  <span className="sr-only">{t('me.day')}</span>
                  <select value={form.day} onChange={(e) => setForm({ ...form, day: e.target.value })} className="h-full w-full appearance-none bg-transparent outline-none">
                    <option value="">{t('me.day')}</option>
                    {Array.from({ length: days }, (_, i) => <option key={i + 1} value={String(i + 1)}>{i + 1}</option>)}
                  </select>
                  <Icon name="expand_more" className="pointer-events-none absolute right-3 !text-[18px] text-on-surface-variant" />
                </label>
                <label className={`${fieldClass('birthday')} relative flex items-center`}>
                  <span className="sr-only">{t('me.month')}</span>
                  <select
                    value={form.month}
                    onChange={(e) => {
                      const month = e.target.value;
                      const max = month ? daysIn(Number(month)) : 31;
                      setForm({ ...form, month, day: form.day && Number(form.day) > max ? String(max) : form.day });
                    }}
                    className="h-full w-full appearance-none bg-transparent outline-none"
                  >
                    <option value="">{t('me.month')}</option>
                    {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={String(i + 1)}>{t(`months.${i + 1}` as TKey)}</option>)}
                  </select>
                  <Icon name="expand_more" className="pointer-events-none absolute right-3 !text-[18px] text-on-surface-variant" />
                </label>
              </div>
              {errors.birthday && <p className="mt-1 text-[12.5px] text-error">{errors.birthday}</p>}
            </fieldset>

            <label className="check-row flex cursor-pointer gap-3 rounded-2xl bg-surface-container px-4 py-3.5">
              <input type="checkbox" className="sr-only" checked={form.greetings} onChange={(e) => setForm({ ...form, greetings: e.target.checked })} />
              <span className={`check-box mt-0.5 ${form.greetings ? 'is-on' : ''}`} aria-hidden="true">
                {form.greetings && <Icon name="check" className="check-draw !text-[15px] text-white" />}
              </span>
              <span>
                <span className="block text-[14.5px] font-semibold text-on-surface">{t('me.greetingsTitle')}</span>
                <span className="block text-[13px] text-on-surface-variant">{t('me.greetingsText')}</span>
              </span>
            </label>

            <div className="flex gap-3 rounded-2xl bg-brand-blue-soft/70 px-4 py-3.5">
              <Icon name="verified_user" className="!text-[20px] text-brand-blue" />
              <div className="text-[13px] text-on-surface-variant">
                <p className="font-bold uppercase tracking-[0.06em] text-on-surface">{t('me.nicNoteTitle')}</p>
                <p className="mt-1">{t('me.nicNoteText', { nic: profile.nicMasked ?? '' })}</p>
                <Link href="/support/requests?new=1&topic=ACCOUNT" className="mt-1 inline-flex items-center gap-1 font-semibold text-brand-blue hover:underline">
                  {t('me.nicNoteLink')} <Icon name="arrow_forward" className="!text-[15px]" />
                </Link>
              </div>
            </div>

            {errors.form && <p role="alert" className="rounded-xl bg-error-container px-3.5 py-2.5 text-[13.5px] text-on-error-container">{errors.form}</p>}
          </div>

          <div className="flex gap-3 border-t border-border px-6 py-4">
            <button
              type="submit"
              disabled={busy || !dirty || username === 'checking'}
              className="btn-press inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-navy dark:bg-[#2f78db] px-5 text-label-lg text-white disabled:opacity-50"
            >
              <Icon name={busy ? 'progress_activity' : 'save'} className={`!text-[18px] ${busy ? 'animate-spin' : ''}`} /> {t('me.saveChanges')}
            </button>
            <button type="button" onClick={tryClose} disabled={busy} className="ghost-btn h-12 rounded-xl px-5 text-label-lg">
              {t('common.cancel')}
            </button>
          </div>
        </form>
      </div>
      <Modal open={confirmDiscard} title={t('me.discardTitle')} onClose={() => setConfirmDiscard(false)}>
        <p className="text-body-md text-on-surface-variant">{t('me.discardText')}</p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => setConfirmDiscard(false)} className="ghost-btn h-11 rounded-xl px-4 text-label-lg">{t('me.keepEditing')}</button>
          <button type="button" onClick={onClose} className="btn-press h-11 rounded-xl bg-error px-4 text-label-lg text-on-error">{t('me.discard')}</button>
        </div>
      </Modal>
    </Portal>
  );
}

function initials(name: string): string {
  const parts = name.replace(/@.*/, '').trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?';
}

function daysIn(month: number): number {
  return [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 31;
}
