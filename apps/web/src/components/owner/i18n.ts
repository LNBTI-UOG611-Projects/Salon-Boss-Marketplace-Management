'use client';

import { useMemo } from 'react';
import { useT } from '@/i18n/provider';
import { ownerEn, type OwnerMessages } from '@/i18n/owner/en';
import { ownerSi } from '@/i18n/owner/si';
import { interpolate, lookup, type Vars } from '@/i18n/translate';

type Paths<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Paths<T[K], `${P}${K}.`>;
}[keyof T & string];

/** Every dotted key of the Owner dictionary, e.g. "nav.dashboard". */
export type OwnerKey = Paths<OwnerMessages>;
export type OwnerT = (key: OwnerKey, vars?: Vars) => string;

/**
 * Translation hook for the Owner workspace. Uses the site language (English / Sinhala) and falls
 * back to English for anything not yet translated.
 * `tx` accepts keys built at run time (e.g. `status.${value}`) and returns `fallback` when missing.
 */
export function useOwnerT() {
  const { locale, setLocale } = useT();
  return useMemo(() => {
    const dict = locale === 'si' ? ownerSi : ownerEn;
    const t: OwnerT = (key, vars) => interpolate(lookup(dict, key) ?? lookup(ownerEn, key) ?? key, vars);
    const tx = (key: string, fallback?: string, vars?: Vars) => {
      const text = lookup(dict, key) ?? lookup(ownerEn, key);
      return text === undefined ? (fallback ?? key) : interpolate(text, vars);
    };
    return { t, tx, locale, setLocale };
  }, [locale, setLocale]);
}
