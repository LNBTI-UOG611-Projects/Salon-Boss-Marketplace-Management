'use client';
/* eslint-disable @next/next/no-img-element */
import type { PreferenceOptionsDto, PreferencesDto, RestockFrequency } from '@bossone/shared';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useT } from '@/i18n/provider';
import type { TKey } from '@/i18n/translate';
import { apiFetch } from '@/lib/api';
import { ShoppingTabs } from '../account/shopping-bits';
import { PageSkeleton } from '../customer-gate';
import { useShop } from '../shop-context';
import { Icon } from '../ui';
import { LoadFailed } from './orders-view';

/** The restock choices from the design; "No preference" saves no value. */
const RESTOCK: { value: RestockFrequency | null; key: TKey }[] = [
  { value: 'WEEKLY', key: 'register.r04.restock.WEEKLY' },
  { value: 'EVERY_TWO_WEEKS', key: 'register.r04.restock.EVERY_TWO_WEEKS' },
  { value: 'MONTHLY', key: 'register.r04.restock.MONTHLY' },
  { value: 'EVERY_FEW_MONTHS', key: 'register.r04.restock.EVERY_FEW_MONTHS' },
  { value: null, key: 'prefs.noPreference' },
];

const restockKey = (v: RestockFrequency | null): TKey => RESTOCK.find((r) => r.value === v)?.key ?? 'prefs.noPreference';
const BRANDS_SHOWN = 12;

interface Choices {
  interests: string[];
  brands: string[];
  restock: RestockFrequency | null;
}

const same = (a: Choices, b: Choices) =>
  a.restock === b.restock && a.interests.length === b.interests.length && a.brands.length === b.brands.length &&
  a.interests.every((x) => b.interests.includes(x)) && a.brands.every((x) => b.brands.includes(x));

/**
 * My Shopping Preferences (design H12): hair interests, favourite brands and restock rhythm.
 * Changes are kept on the page until "Save Changes"; Cancel goes back to what was saved.
 */
export function ShoppingPreferencesView({ initial = null }: { initial?: { options: PreferenceOptionsDto; saved: PreferencesDto } | null } = {}) {
  const { t } = useT();
  const { toast } = useShop();
  const [options, setOptions] = useState<PreferenceOptionsDto | null>(initial?.options ?? null);
  const [saved, setSaved] = useState<Choices | null>(initial ? fromDto(initial.saved) : null);
  const [draft, setDraft] = useState<Choices | null>(initial ? fromDto(initial.saved) : null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [brandQ, setBrandQ] = useState('');
  const [allBrands, setAllBrands] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (initial && reload === 0) return;
    Promise.all([apiFetch<PreferenceOptionsDto>('/public/registration/preference-options'), apiFetch<PreferencesDto>('/account/preferences')])
      .then(([opts, prefs]) => {
        setOptions(opts);
        setSaved(fromDto(prefs));
        setDraft(fromDto(prefs));
        setError(null);
      })
      .catch((e: Error) => setError(e.message));
  }, [reload, initial]);

  const dirty = !!saved && !!draft && !same(saved, draft);

  // Warn before leaving the page with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const brandsShown = useMemo(() => {
    const q = brandQ.trim().toLowerCase();
    const list = (options?.brands ?? []).filter((b) => !q || b.name.toLowerCase().includes(q));
    if (q || allBrands) return list;
    // Chosen brands first, so they are always visible.
    const chosen = list.filter((b) => draft?.brands.includes(b.slug));
    const rest = list.filter((b) => !draft?.brands.includes(b.slug));
    return [...chosen, ...rest].slice(0, Math.max(BRANDS_SHOWN, chosen.length));
  }, [options, brandQ, allBrands, draft?.brands]);

  if (!options || !draft || !saved) {
    if (error) return <LoadFailed message={error} onRetry={() => setReload((n) => n + 1)} />;
    return <PageSkeleton rows={3} />;
  }

  const toggle = (key: 'interests' | 'brands', slug: string) =>
    setDraft((d) => d && { ...d, [key]: d[key].includes(slug) ? d[key].filter((x) => x !== slug) : [...d[key], slug] });

  const interestName = (slug: string) => options.interests.find((i) => i.slug === slug)?.name ?? slug;
  const brandName = (slug: string) => options.brands.find((b) => b.slug === slug)?.name ?? slug;
  const noPref = draft.restock === null || draft.restock === 'WHEN_NEEDED';

  async function save() {
    if (!draft) return;
    setBusy(true);
    setSaveError(null);
    try {
      const res = await apiFetch<PreferencesDto>('/account/shopping-preferences', {
        method: 'PUT',
        body: JSON.stringify({ interests: draft.interests, brands: draft.brands, restockFrequency: draft.restock }),
      });
      setSaved(fromDto(res));
      setDraft(fromDto(res));
      toast(t('prefs.savedToast'), 'success');
    } catch (e) {
      setSaveError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="pb-4">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <Link href="/account" className="inline-flex items-center gap-1.5 self-start text-[13.5px] font-semibold text-on-surface-variant hover:text-brand-blue">
          <Icon name="arrow_back" className="!text-[17px]" /> {t('prefs.back')}
        </Link>
        <span className="chip-in inline-flex items-center gap-1.5 self-start rounded-full bg-brand-blue-soft px-3 py-1 text-[12.5px] font-semibold text-brand-blue">
          <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-brand-blue" />
          {t('prefs.summary', { interests: saved.interests.length, brands: saved.brands.length })}
        </span>
      </div>
      <header className="mt-3 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="page-title">{t('prefs.title')}</h1>
          <p className="mt-2 text-[15.5px] text-on-surface-variant">{t('prefs.subtitle')}</p>
        </div>
        <ShoppingTabs />
      </header>

      <div className="mt-7 grid gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          {/* Interests */}
          <section className="surface-card rise-in rounded-3xl p-5 md:p-6" aria-labelledby="pref-interests">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="pref-interests" className="section-dot font-display text-[21px] font-bold text-on-surface">{t('prefs.interestsTitle')}</h2>
                <p className="mt-1 text-[14px] text-on-surface-variant">{t('prefs.interestsText')}</p>
              </div>
              <span className="shrink-0 text-[12px] font-bold uppercase tracking-[0.08em] text-on-surface-variant">{t('prefs.selected', { count: draft.interests.length })}</span>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2" role="group" aria-labelledby="pref-interests">
              {options.interests.map((it) => {
                const on = draft.interests.includes(it.slug);
                return (
                  <button
                    key={it.slug}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle('interests', it.slug)}
                    className="neu-choice pref-tile btn-press flex items-center gap-3 rounded-2xl px-3.5 py-3 text-left"
                  >
                    <span className="neu-icon flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-brand-blue">
                      <Icon name={it.icon ?? 'water_drop'} className="!text-[20px]" />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-on-surface">{it.name}</span>
                    <Icon name={on ? 'check_circle' : 'radio_button_unchecked'} filled={on} className={`!text-[21px] ${on ? 'badge-pop text-brand-blue' : 'text-outline'}`} />
                  </button>
                );
              })}
            </div>
          </section>

          {/* Brands */}
          <section className="surface-card rise-in rounded-3xl p-5 md:p-6" style={{ animationDelay: '80ms' }} aria-labelledby="pref-brands">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="pref-brands" className="section-dot font-display text-[21px] font-bold text-on-surface">{t('prefs.brandsTitle')}</h2>
                <p className="mt-1 text-[14px] text-on-surface-variant">{t('prefs.brandsText')}</p>
              </div>
              <span className="shrink-0 text-[12px] font-bold uppercase tracking-[0.08em] text-on-surface-variant">{t('prefs.selected', { count: draft.brands.length })}</span>
            </div>
            <label className="field-well mt-4 flex h-11 items-center gap-2 rounded-xl px-3.5">
              <Icon name="search" className="!text-[19px] text-on-surface-variant" />
              <span className="sr-only">{t('prefs.brandSearch')}</span>
              <input
                value={brandQ}
                onChange={(e) => setBrandQ(e.target.value)}
                placeholder={t('prefs.brandSearch')}
                className="h-full min-w-0 flex-1 bg-transparent text-[15px] text-on-surface outline-none placeholder:text-on-surface-variant"
              />
              {brandQ && (
                <button type="button" onClick={() => setBrandQ('')} aria-label={t('common.clear')} className="text-on-surface-variant">
                  <Icon name="close" className="!text-[18px]" />
                </button>
              )}
            </label>
            {brandsShown.length === 0 ? (
              <p className="mt-4 text-center text-body-md text-on-surface-variant">{t('prefs.noBrands', { q: brandQ.trim() })}</p>
            ) : (
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3" role="group" aria-labelledby="pref-brands">
                {brandsShown.map((b) => {
                  const on = draft.brands.includes(b.slug);
                  return (
                    <button
                      key={b.slug}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggle('brands', b.slug)}
                      className="neu-choice btn-press relative flex min-h-[78px] flex-col justify-between rounded-2xl px-3.5 py-3 text-left"
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-on-surface-variant">{t('prefs.brandLabel')}</span>
                        {on && <Icon name="check_circle" filled className="badge-pop !text-[19px] text-brand-blue" />}
                      </span>
                      <span className={`mt-1 line-clamp-2 text-[15px] font-bold leading-tight ${on ? 'text-brand-blue' : 'text-on-surface'}`}>{b.name}</span>
                    </button>
                  );
                })}
              </div>
            )}
            {!brandQ && options.brands.length > BRANDS_SHOWN && (
              <button type="button" onClick={() => setAllBrands((v) => !v)} className="mt-4 inline-flex items-center gap-1 text-[14px] font-semibold text-brand-blue hover:underline">
                {allBrands ? t('common.less') : t('common.showAll', { count: options.brands.length })}
                <Icon name={allBrands ? 'expand_less' : 'expand_more'} className="!text-[18px]" />
              </button>
            )}
          </section>
        </div>

        <div className="space-y-6">
          {/* Restock */}
          <section className="surface-card rise-in rounded-3xl p-5 md:p-6" style={{ animationDelay: '40ms' }} aria-labelledby="pref-restock">
            <h2 id="pref-restock" className="section-dot font-display text-[21px] font-bold text-on-surface">{t('prefs.restockTitle')}</h2>
            <p className="mt-1 text-[14px] text-on-surface-variant">{t('prefs.restockText')}</p>
            <div className="mt-4 flex flex-wrap gap-2" role="radiogroup" aria-labelledby="pref-restock">
              {RESTOCK.map((r) => {
                const on = r.value === null ? noPref : draft.restock === r.value;
                return (
                  <button
                    key={r.value ?? 'none'}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setDraft({ ...draft, restock: r.value })}
                    className={`btn-press inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[14px] font-semibold transition ${
                      on ? 'bg-brand-blue text-on-brand-blue shadow-[0_10px_20px_-12px_rgb(23_86_169/0.9)]' : 'bg-surface-container text-on-surface hover:text-brand-blue'
                    }`}
                  >
                    {t(r.key)} {on && <Icon name="check" className="!text-[16px]" />}
                  </button>
                );
              })}
            </div>
            <p className="mt-4 flex gap-2 rounded-2xl bg-surface-container px-3.5 py-3 text-[13px] leading-5 text-on-surface-variant">
              <Icon name="info" className="!text-[18px]" /> {t('prefs.restockNote')}
            </p>
          </section>

          {/* Summary */}
          <section className="saved-choices rise-in rounded-3xl p-5 md:p-6" style={{ animationDelay: '120ms' }} aria-labelledby="pref-saved">
            <div className="flex items-center justify-between gap-3">
              <h2 id="pref-saved" className="font-display text-[21px] font-bold text-on-surface">{t('prefs.savedTitle')}</h2>
              <span className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-bold ${dirty ? 'bg-gold/30 text-[#7a5200] dark:text-gold' : 'bg-brand-blue-soft text-brand-blue'}`}>
                {dirty ? t('prefs.unsavedBadge') : t('prefs.savedBadge')}
              </span>
            </div>
            <div className="mt-4 space-y-4 rounded-2xl bg-surface-container-lowest p-4">
              <ChipGroup title={`${t('me.hairInterests')} (${draft.interests.length})`} items={draft.interests.map(interestName)} empty={t('prefs.noneYet')} />
              <ChipGroup title={`${t('me.favouriteBrands')} (${draft.brands.length})`} items={draft.brands.map(brandName)} empty={t('prefs.noneYet')} strong />
              <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
                <span className="text-[11.5px] font-bold uppercase tracking-[0.08em] text-on-surface-variant">{t('prefs.schedule')}</span>
                <span className="text-[14px] font-bold text-brand-blue">{t(restockKey(noPref ? null : draft.restock))}</span>
              </div>
            </div>
            <p className="mt-3 flex gap-2 text-[13px] text-on-surface-variant">
              <Icon name="auto_awesome" className="!text-[17px] text-gold" /> {t('prefs.savedNote')}
            </p>
          </section>

          <div className="grid grid-cols-2 gap-4">
            <QuickLink href="/account/regular-products" icon="inventory_2" title={t('accountNav.regular')} text={t('prefs.regularCardText')} cta={t('prefs.manage')} />
            <QuickLink href="/account/buy-again" icon="replay" title={t('accountNav.buyAgain')} text={t('prefs.buyAgainCardText')} cta={t('prefs.view')} />
          </div>
        </div>
      </div>

      {/* Save bar: follows the bottom of the screen and settles under the cards at the end of the page. */}
      <div className="save-bar sticky bottom-0 z-30 mt-8 pb-3 md:pb-5">
        <div className={`glass-bar flex flex-col gap-3 rounded-2xl px-4 py-3 sm:flex-row sm:items-center ${dirty ? 'is-dirty' : ''}`}>
          <p className="flex min-w-0 flex-1 items-center gap-2 text-[13.5px] text-on-surface-variant">
            <Icon name="tune" className="!text-[19px] text-brand-blue" />
            <span className="min-w-0">{saveError ? <span className="text-error">{saveError}</span> : t('prefs.barText')}</span>
          </p>
          <div className="flex gap-2">
            <button type="button" disabled={!dirty || busy} onClick={() => setDraft(saved)} className="ghost-btn h-11 flex-1 rounded-xl px-5 text-label-lg disabled:opacity-50 sm:flex-none">
              {t('common.cancel')}
            </button>
            <button
              type="button"
              disabled={!dirty || busy}
              onClick={save}
              className="btn-press inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-brand-blue px-5 text-label-lg text-on-brand-blue disabled:opacity-50 sm:flex-none"
            >
              <Icon name={busy ? 'progress_activity' : 'check'} className={`!text-[18px] ${busy ? 'animate-spin' : ''}`} /> {t('me.saveChanges')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function fromDto(p: PreferencesDto): Choices {
  return { interests: [...p.interests], brands: [...p.brands], restock: p.restockFrequency };
}

function ChipGroup({ title, items, empty, strong }: { title: string; items: string[]; empty: string; strong?: boolean }) {
  return (
    <div>
      <p className="text-[11.5px] font-bold uppercase tracking-[0.08em] text-on-surface-variant">{title}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {items.length === 0 ? (
          <span className="text-[13px] italic text-on-surface-variant">{empty}</span>
        ) : (
          items.map((name) => (
            <span key={name} className={`chip-in rounded-lg px-2.5 py-1 text-[12.5px] font-semibold ${strong ? 'bg-brand-blue-soft text-brand-blue' : 'bg-surface-container text-on-surface'}`}>
              {name}
            </span>
          ))
        )}
      </div>
    </div>
  );
}

function QuickLink({ href, icon, title, text, cta }: { href: string; icon: string; title: string; text: string; cta: string }) {
  return (
    <Link href={href} className="surface-card quick-link group flex flex-col rounded-3xl p-4">
      <Icon name={icon} className="!text-[24px] text-brand-blue" />
      <span className="mt-2 text-[15px] font-bold text-on-surface">{title}</span>
      <span className="mt-1 flex-1 text-[13px] text-on-surface-variant">{text}</span>
      <span className="mt-3 inline-flex items-center gap-1 text-[13.5px] font-semibold text-brand-blue">
        {cta} <Icon name="arrow_forward" className="!text-[16px] transition-transform group-hover:translate-x-1" />
      </span>
    </Link>
  );
}
