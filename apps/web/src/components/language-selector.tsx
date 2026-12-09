'use client';

import { useEffect, useRef, useState } from 'react';
import { LOCALES, LOCALE_LABELS, type Locale } from '@/i18n/config';
import { useT } from '@/i18n/provider';
import { Icon } from './ui';

/**
 * Language selector. "menu" is the compact header dropdown (icon, language name, arrow);
 * "segmented" is the two-button version used in the mobile menu, registration and settings.
 */
export function LanguageSelector({
  variant = 'menu',
  value,
  onChange,
  className = '',
}: {
  variant?: 'menu' | 'segmented';
  /** Controlled mode (registration form). Without it the selector changes the site language. */
  value?: Locale;
  onChange?: (locale: Locale) => void;
  className?: string;
}) {
  const { locale, setLocale, t } = useT();
  const current = value ?? locale;
  const choose = (next: Locale) => (onChange ? onChange(next) : void setLocale(next));

  if (variant === 'segmented') {
    return (
      <div role="radiogroup" aria-label={t('language.label')} className={`neu-group inline-flex rounded-xl p-1 ${className}`}>
        {LOCALES.map((l) => (
          <button
            key={l}
            type="button"
            role="radio"
            aria-checked={current === l}
            lang={l}
            onClick={() => choose(l)}
            className={`neu-option min-w-[104px] rounded-lg px-4 py-2 text-label-lg transition ${
              current === l ? 'neu-pressed text-brand-blue' : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            {LOCALE_LABELS[l]}
          </button>
        ))}
      </div>
    );
  }

  return <LanguageMenu current={current} choose={choose} className={className} />;
}

function LanguageMenu({ current, choose, className }: { current: Locale; choose: (l: Locale) => void; className: string }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  return (
    <div ref={root} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${t('language.label')}: ${LOCALE_LABELS[current]}`}
        className="hdr-btn flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-label-lg text-on-surface"
      >
        <Icon name="public" className="!text-[18px] text-brand-blue" />
        <span lang={current} className="font-semibold">{current === 'si' ? 'සිං' : current.toUpperCase()}</span>
        <Icon name="expand_more" className={`!text-[16px] text-on-surface-variant transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ul role="listbox" aria-label={t('language.label')} className="hdr-pop menu-pop absolute right-0 top-12 z-50 w-48 rounded-2xl p-1.5">
          {LOCALES.map((l) => (
            <li key={l}>
              <button
                type="button"
                role="option"
                aria-selected={current === l}
                lang={l}
                onClick={() => {
                  choose(l);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-body-md transition ${
                  current === l ? 'bg-brand-blue-soft font-semibold text-brand-blue' : 'text-on-surface hover:bg-surface-container'
                }`}
              >
                {LOCALE_LABELS[l]}
                {current === l && <Icon name="check" className="!text-[16px]" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
