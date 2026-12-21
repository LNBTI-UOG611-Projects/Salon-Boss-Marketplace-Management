'use client';
/* eslint-disable @next/next/no-img-element */
import {
  RESTOCK_FREQUENCIES,
  type Paginated,
  type PreferenceOptionsDto,
  type PreferencesDto,
  type ProductDto,
  type RegistrationStatusDto,
  type RestockFrequency,
} from '@bossone/shared';
import { useEffect, useMemo, useState } from 'react';
import { useT } from '@/i18n/provider';
import { apiFetch } from '@/lib/api';
import { Alert, Icon, Spinner } from '../ui';
import { StepFooter } from './shared';

type Regular = PreferencesDto['regularProducts'][number];

const TILE_TINTS = [
  'from-[#dfe9ff] to-[#f4f7ff] dark:from-[#1a3150] dark:to-[#111d32]',
  'from-[#e5ecff] to-[#f7f9ff] dark:from-[#1a3150] dark:to-[#111d32]',
  'from-[#fff3d1] to-[#fffaf0] dark:from-[#3a2e0a] dark:to-[#111d32]',
  'from-[#e7efff] to-[#f8faff] dark:from-[#14284a] dark:to-[#111d32]',
  'from-[#eef1f6] to-[#f8f9fb] dark:from-[#1b2536] dark:to-[#111d32]',
  'from-[#ffe9e0] to-[#fff7f3] dark:from-[#2b1f12] dark:to-[#111d32]',
];

/**
 * R04 - Shopping preferences. Everything is optional and only personalises the storefront:
 * general interests and preferred brands are kept apart from "My Regular Products", a list of
 * specific products the customer expects to reorder. Skipping still completes registration.
 */
export function StepPreferences({ onBack, onDone }: { onBack: () => void; onDone: (summary: { count: number }) => void }) {
  const { t } = useT();
  const [options, setOptions] = useState<PreferenceOptionsDto | null>(null);
  const [interests, setInterests] = useState<string[]>([]);
  const [brands, setBrands] = useState<string[]>([]);
  const [regular, setRegular] = useState<Regular[]>([]);
  const [restock, setRestock] = useState<RestockFrequency | null>(null);
  const [brandFilter, setBrandFilter] = useState('');
  const [busy, setBusy] = useState<'save' | 'skip' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [opts, saved] = await Promise.all([
          apiFetch<PreferenceOptionsDto>('/public/registration/preference-options'),
          apiFetch<PreferencesDto>('/account/preferences'),
        ]);
        setOptions(opts);
        setInterests(saved.interests);
        setBrands(saved.brands);
        setRegular(saved.regularProducts);
        setRestock(saved.restockFrequency);
      } catch (e) {
        setError((e as Error).message);
        setOptions({ interests: [], brands: [] });
      }
    })();
  }, []);

  const toggle = (list: string[], set: (v: string[]) => void, value: string) => set(list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);
  const shownBrands = useMemo(() => {
    const q = brandFilter.trim().toLowerCase();
    return (options?.brands ?? []).filter((b) => !q || b.name.toLowerCase().includes(q));
  }, [options, brandFilter]);

  async function save() {
    setBusy('save');
    setError(null);
    try {
      await apiFetch<PreferencesDto>('/account/preferences', {
        method: 'PUT',
        body: JSON.stringify({ interests, brands, regularProducts: regular.map((r) => r.id), restockFrequency: restock }),
      });
      onDone({ count: interests.length + brands.length + regular.length + (restock ? 1 : 0) });
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  }

  async function skip() {
    setBusy('skip');
    setError(null);
    try {
      await apiFetch<RegistrationStatusDto>('/account/registration/preferences/skip', { method: 'POST' });
      onDone({ count: 0 });
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  }

  if (!options) return <Spinner label={t('common.loading')} />;

  return (
    <div className="step-panel space-y-6">
      <div>
        <span className="inline-flex items-center gap-2 rounded-full bg-brand-blue-soft px-3 py-1.5 text-label-md text-brand-blue">
          <Icon name="filter_list" className="!text-[16px]" /> {t('register.r04.badge')}
        </span>
        <h1 className="mt-4 font-display text-[30px] font-bold leading-tight text-[#0f2042] dark:text-on-surface md:text-[40px]">{t('register.r04.title')}</h1>
        <p className="mt-3 max-w-[760px] text-body-lg text-on-surface-variant md:text-[18px] md:leading-7">{t('register.r04.subtitle')}</p>
        <p className="mt-3 flex items-center gap-2 text-label-md text-on-surface-variant">
          <Icon name="error" className="!text-[16px] text-gold" /> {t('register.r04.note')}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          {/* Interests */}
          <section className="rounded-2xl border border-border bg-surface-container-lowest p-5 md:p-6">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h2 className="font-display text-headline-sm text-on-surface">{t('register.r04.interestsTitle')}</h2>
              <span className="rounded-full bg-brand-blue-soft px-2.5 py-1 text-label-md text-brand-blue">{t('register.r04.interestsBadge')}</span>
            </div>
            <p className="mt-1 text-body-md text-on-surface-variant">{t('register.r04.interestsBody')}</p>
            <ul className="mt-5 grid grid-cols-2 gap-4 md:grid-cols-3">
              {options.interests.map((it, i) => {
                const on = interests.includes(it.slug);
                return (
                  <li key={it.slug}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggle(interests, setInterests, it.slug)}
                      className="neu-choice relative flex h-full w-full flex-col rounded-2xl p-3 text-left"
                    >
                      <span className={`clay flex aspect-[4/3] w-full items-center justify-center !rounded-xl bg-gradient-to-br ${TILE_TINTS[i % TILE_TINTS.length]}`}>
                        <Icon name={it.icon ?? 'water_drop'} className="!text-[34px] text-brand-blue" />
                      </span>
                      <span className={`mt-3 text-title-md ${on ? 'text-brand-blue' : 'text-on-surface'}`}>{it.name}</span>
                      {it.description && <span className="mt-0.5 text-body-sm text-on-surface-variant">{it.description}</span>}
                      <span className={`absolute right-4 top-4 flex h-6 w-6 items-center justify-center rounded-full border-2 transition ${on ? 'border-brand-blue bg-brand-blue text-on-brand-blue' : 'border-white bg-white/60 dark:border-[#293b55] dark:bg-[#111d32]/60'}`}>
                        {on && <Icon name="check" className="check-draw !text-[14px]" />}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* Brands */}
          <section className="rounded-2xl border border-border bg-surface-container-lowest p-5 md:p-6">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h2 className="font-display text-headline-sm text-on-surface">{t('register.r04.brandsTitle')}</h2>
              <span className="rounded-full bg-gold/20 px-2.5 py-1 text-label-md text-[#7a5800] dark:text-gold">{t('register.r04.brandsBadge')}</span>
            </div>
            <p className="mt-1 text-body-md text-on-surface-variant">{t('register.r04.brandsBody')}</p>
            <ul className="mt-5 grid gap-3 sm:grid-cols-2 md:grid-cols-3">
              {shownBrands.map((b) => {
                const on = brands.includes(b.slug);
                return (
                  <li key={b.slug}>
                    <button type="button" role="checkbox" aria-checked={on} onClick={() => toggle(brands, setBrands, b.slug)} className="neu-choice flex w-full items-center justify-between gap-3 rounded-xl p-4 text-left">
                      <span className="min-w-0">
                        <span className="block truncate text-label-lg text-on-surface">{b.wordmark}</span>
                        <span className="block truncate text-[11px] uppercase tracking-[0.12em] text-on-surface-variant">{b.wordmarkSub}</span>
                      </span>
                      <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 transition ${on ? 'border-[#0d3b85] bg-[#0d3b85] text-white dark:border-gold dark:bg-gold dark:text-on-gold' : 'border-border bg-surface-container-lowest'}`}>
                        {on && <Icon name="check" className="!text-[14px]" />}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <label className="mt-4 flex h-12 items-center gap-3 rounded-xl border border-border bg-input px-4 focus-within:border-brand-blue focus-within:ring-4 focus-within:ring-brand-blue/15">
              <Icon name="search" className="text-on-surface-variant" />
              <span className="sr-only">{t('register.r04.brandsFilter')}</span>
              <input value={brandFilter} onChange={(e) => setBrandFilter(e.target.value)} placeholder={t('register.r04.brandsFilter')} className="min-w-0 flex-1 bg-transparent text-body-md text-on-surface placeholder:text-text-muted focus:outline-none" />
            </label>
          </section>
        </div>

        <div className="space-y-6">
          {/* Restock frequency */}
          <section className="rounded-2xl border border-border bg-surface-container-lowest p-5 md:p-6">
            <div className="flex items-start justify-between gap-2">
              <h2 className="font-display text-headline-sm text-on-surface">{t('register.r04.restockTitle')}</h2>
              <span className="rounded-full bg-surface-container px-2.5 py-1 text-label-md text-on-surface-variant">{t('common.optional')}</span>
            </div>
            <p className="mt-1 text-body-md text-on-surface-variant">{t('register.r04.restockBody')}</p>
            <div role="radiogroup" aria-label={t('register.r04.restockTitle')} className="mt-4 grid grid-cols-2 gap-3">
              {RESTOCK_FREQUENCIES.map((f) => (
                <button
                  key={f}
                  type="button"
                  role="radio"
                  aria-checked={restock === f}
                  onClick={() => setRestock(restock === f ? null : f)}
                  className="neu-choice flex h-12 items-center justify-between gap-2 rounded-xl px-4 text-label-lg text-on-surface"
                >
                  <span className="flex items-center gap-2">
                    {restock === f && <span className="h-2 w-2 rounded-full bg-brand-blue" />}
                    {t(`register.r04.restock.${f}`)}
                  </span>
                  {restock === f && <Icon name="check" className="!text-[16px] text-brand-blue" />}
                </button>
              ))}
            </div>
          </section>

          <RegularProducts value={regular} onChange={setRegular} />

          <section className="flex gap-3 rounded-2xl border border-border bg-surface-container-lowest p-5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gold/20 text-[#7a5800] dark:text-gold"><Icon name="shield" /></span>
            <p>
              <span className="block text-title-md text-on-surface">{t('register.r04.privacyTitle')}</span>
              <span className="mt-1 block text-body-md text-on-surface-variant">{t('register.r04.privacyBody')}</span>
            </p>
          </section>
        </div>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      <StepFooter
        back={
          <button type="button" onClick={onBack} className="inline-flex items-center gap-1 text-label-lg text-on-surface-variant hover:text-brand-blue">
            <Icon name="arrow_back" className="!text-[18px]" /> {t('register.r04.back')}
          </button>
        }
        checks={
          <span className="flex items-center gap-2 text-body-md text-on-surface-variant">
            <span className="h-2 w-2 rounded-full bg-brand-blue" /> {t('register.r04.zeroWait')}
          </span>
        }
      >
        <button type="button" disabled={!!busy} onClick={skip} className="h-12 rounded-xl px-4 text-label-lg text-on-surface hover:bg-surface-container disabled:opacity-60">
          {busy === 'skip' ? <Icon name="progress_activity" className="animate-spin" /> : t('register.r04.skip')}
        </button>
        <button
          type="button"
          disabled={!!busy}
          onClick={save}
          className="btn-press flex h-12 items-center gap-2 rounded-xl bg-[#0d3b85] px-6 text-title-md text-white shadow-[0_12px_24px_-14px_rgb(13_59_133/0.9)] hover:bg-[#0b3373] disabled:opacity-60 dark:bg-gold dark:text-on-gold"
        >
          {busy === 'save' && <Icon name="progress_activity" className="animate-spin" />}
          {t('register.r04.save')} <Icon name="arrow_forward" />
        </button>
      </StepFooter>
    </div>
  );
}

/** "My Regular Products": search the live catalogue and pin specific products. */
function RegularProducts({ value, onChange }: { value: Regular[]; onChange: (v: Regular[]) => void }) {
  const { t } = useT();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ProductDto[]>([]);
  const [suggested, setSuggested] = useState<ProductDto[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    apiFetch<Paginated<ProductDto>>('/products?sort=featured&pageSize=6')
      .then((p) => setSuggested(p.items))
      .catch(() => setSuggested([]));
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return setResults([]);
    setSearching(true);
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const page = await apiFetch<Paginated<ProductDto>>(`/products?q=${encodeURIComponent(q)}&pageSize=6`);
        if (!cancelled) setResults(page.items);
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  const add = (p: ProductDto) => {
    if (value.some((r) => r.id === p.id)) return;
    onChange([...value, { id: p.id, name: p.name, brandName: p.brand?.name ?? null }]);
  };
  const remove = (id: string) => onChange(value.filter((r) => r.id !== id));
  const suggestions = suggested.filter((p) => !value.some((r) => r.id === p.id)).slice(0, 4);

  return (
    <section className="rounded-2xl border border-border bg-surface-container-lowest p-5 md:p-6">
      <p className="text-label-md uppercase tracking-[0.08em] text-brand-blue">{t('register.r04.regularTitle')}</p>
      <h2 className="mt-1 font-display text-headline-sm text-on-surface">{t('register.r04.regularQuestion')}</h2>
      <p className="mt-1 text-body-md text-on-surface-variant">{t('register.r04.regularBody')}</p>

      <div className="relative mt-4">
        <label className="flex h-12 items-center gap-3 rounded-xl border border-border bg-input px-4 focus-within:border-brand-blue focus-within:ring-4 focus-within:ring-brand-blue/15">
          <Icon name={searching ? 'progress_activity' : 'search'} className={`text-brand-blue ${searching ? 'animate-spin' : ''}`} />
          <span className="sr-only">{t('register.r04.regularSearch')}</span>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('register.r04.regularSearch')} className="min-w-0 flex-1 bg-transparent text-body-md text-on-surface placeholder:text-text-muted focus:outline-none" />
        </label>
        {query.trim().length >= 2 && !searching && (
          <ul className="glass-panel menu-pop absolute inset-x-0 top-14 z-10 max-h-72 overflow-auto rounded-xl p-1.5">
            {results.length === 0 ? (
              <li className="px-3 py-2 text-body-md text-on-surface-variant">{t('register.r04.regularNoResults')}</li>
            ) : (
              results.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => {
                      add(p);
                      setQuery('');
                    }}
                    className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left hover:bg-surface-container"
                    aria-label={t('register.r04.add', { name: p.name })}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-body-md text-on-surface">{p.name}</span>
                      <span className="block text-body-sm text-on-surface-variant">{p.brand?.name}</span>
                    </span>
                    <Icon name="add" className="text-brand-blue" />
                  </button>
                </li>
              ))
            )}
          </ul>
        )}
      </div>

      <p className="mt-5 text-label-md uppercase tracking-[0.08em] text-on-surface-variant">{t('register.r04.regularSelected')}</p>
      {value.length === 0 ? (
        <p className="mt-2 text-body-md text-on-surface-variant">{t('register.r04.regularNone')}</p>
      ) : (
        <ul className="mt-2 flex flex-wrap gap-2">
          {value.map((r) => (
            <li key={r.id} className="inline-flex items-center gap-2 rounded-xl border border-brand-blue/30 bg-brand-blue-soft py-1.5 pl-3 pr-1.5 text-label-lg text-brand-blue">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-blue" />
              <span className="max-w-[260px] truncate">{r.name}</span>
              <button type="button" onClick={() => remove(r.id)} aria-label={t('register.r04.removeItem', { name: r.name })} className="flex h-6 w-6 items-center justify-center rounded-md hover:bg-brand-blue/15">
                <Icon name="close" className="!text-[14px]" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {suggestions.length > 0 && (
        <>
          <p className="mt-5 text-label-md text-on-surface-variant">{t('register.r04.regularSuggested')}:</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {suggestions.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => add(p)} className="rounded-full border border-border bg-surface-container-lowest px-3 py-1.5 text-body-md text-on-surface transition hover:border-brand-blue/40 hover:text-brand-blue" aria-label={t('register.r04.add', { name: p.name })}>
                  + {p.name}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
