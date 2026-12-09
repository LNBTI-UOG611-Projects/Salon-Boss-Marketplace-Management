'use client';

import { useState } from 'react';
import type { Locale } from '@/i18n/config';
import { useT } from '@/i18n/provider';
import { apiFetch } from '@/lib/api';
import { LanguageSelector } from './language-selector';
import { Icon } from './ui';

/**
 * Account settings: Language Preference. The interface changes immediately and the choice is
 * saved to the customer's account, so it follows them to other devices after they sign in.
 */
export function LanguagePreferenceCard() {
  const { t, locale, setLocale } = useT();
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');

  async function change(next: Locale) {
    if (next === locale) return;
    setState('saving');
    await setLocale(next, { save: false });
    try {
      await apiFetch('/account/language', { method: 'PATCH', body: JSON.stringify({ preferredLanguage: next }) });
      setState('saved');
    } catch {
      setState('failed');
    }
  }

  return (
    <section className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-space-lg shadow-card" aria-labelledby="language-pref">
      <h2 id="language-pref" className="flex items-center gap-2 text-headline-sm text-primary">
        <Icon name="public" className="text-brand-blue" /> {t('language.settingsTitle')}
      </h2>
      <p className="mt-1 text-body-md text-on-surface-variant">{t('language.settingsBody')}</p>
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <LanguageSelector variant="segmented" value={locale} onChange={change} />
        <span role="status" className="text-body-sm">
          {state === 'saving' && <span className="text-on-surface-variant">{t('common.saving')}</span>}
          {state === 'saved' && <span className="inline-flex items-center gap-1 text-success"><Icon name="check_circle" className="!text-[16px]" /> {t('account.languageSaved')}</span>}
          {state === 'failed' && <span className="text-error">{t('account.languageSaveFailed')}</span>}
        </span>
      </div>
    </section>
  );
}
