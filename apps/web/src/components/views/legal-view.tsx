'use client';

import { useT } from '@/i18n/provider';
import type { TKey } from '@/i18n/translate';
import { Icon } from '../ui';

const PAGES: Record<'terms' | 'privacy', { title: TKey; points: TKey[] }> = {
  terms: { title: 'legal.termsTitle', points: ['legal.terms1', 'legal.terms2', 'legal.terms3', 'legal.terms4'] },
  privacy: { title: 'legal.privacyTitle', points: ['legal.privacy1', 'legal.privacy2', 'legal.privacy3', 'legal.privacy4', 'legal.privacy5'] },
};

/** Plain-language summary until the client's approved legal text is published. */
export function LegalView({ page }: { page: 'terms' | 'privacy' }) {
  const { t } = useT();
  const { title, points } = PAGES[page];
  return (
    <div className="mx-auto max-w-[820px] px-4 py-12 md:px-6">
      <h1 className="font-display text-[32px] font-bold text-on-surface">{t(title)}</h1>
      <p className="mt-4 rounded-xl bg-brand-blue-soft p-4 text-body-md text-on-surface">{t('legal.draftNote', { document: t(title) })}</p>
      <ul className="mt-6 space-y-4">
        {points.map((p) => (
          <li key={p} className="flex gap-3 text-body-lg text-on-surface">
            <Icon name="check_circle" className="mt-1 shrink-0 text-brand-blue" /> {t(p)}
          </li>
        ))}
      </ul>
    </div>
  );
}
