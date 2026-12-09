'use client';

import { useEffect, useState } from 'react';
import { useT } from '@/i18n/provider';
import { Icon } from './ui';

export type Theme = 'light' | 'dark';
const STORAGE_KEY = 'bossone-theme';

/**
 * Runs before React loads (inlined in <head>) so the page never flashes the wrong theme.
 * Uses the saved choice, otherwise the device setting.
 */
export const themeScript = `(function(){try{var t=localStorage.getItem('${STORAGE_KEY}');var d=t?t==='dark':window.matchMedia('(prefers-color-scheme: dark)').matches;var e=document.documentElement;if(d){e.classList.add('dark')}else{e.classList.remove('dark')}}catch(_){}})();`;

function currentTheme(): Theme {
  return typeof document !== 'undefined' && document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

export function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.classList.add('theme-transition');
  root.classList.toggle('dark', theme === 'dark');
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // private mode: theme still changes for this visit
  }
  window.setTimeout(() => root.classList.remove('theme-transition'), 300);
}

/**
 * Light/dark switch (role="switch") shown in the header and mobile menu.
 * The thumb slides between a sun and a moon; the track turns deep navy in dark mode.
 */
export function ThemeToggle({ className = '', label, variant = 'switch' }: { className?: string; label?: string; variant?: 'switch' | 'icon' }) {
  const { t } = useT();
  const [theme, setTheme] = useState<Theme>('light');

  useEffect(() => {
    setTheme(currentTheme());
    // Follow the device setting until the user picks a theme.
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => {
      try {
        if (localStorage.getItem(STORAGE_KEY)) return;
      } catch {
        // ignore
      }
      document.documentElement.classList.toggle('dark', e.matches);
      setTheme(e.matches ? 'dark' : 'light');
    };
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  const dark = theme === 'dark';
  const toggle = () => {
    const next: Theme = dark ? 'light' : 'dark';
    applyTheme(next);
    setTheme(next);
  };

  if (variant === 'icon') {
    return (
      <button
        type="button"
        role="switch"
        aria-checked={dark}
        aria-label={t('theme.darkMode')}
        title={dark ? t('theme.switchToLight') : t('theme.switchToDark')}
        onClick={toggle}
        className={`hdr-btn theme-orb flex h-10 w-10 items-center justify-center rounded-xl ${className}`}
      >
        <Icon key={theme} name={dark ? 'dark_mode' : 'light_mode'} filled className="theme-orb-ic !text-[19px]" />
      </button>
    );
  }

  return (
    <div className={`inline-flex items-center gap-3 ${className}`}>
      {label && <span className="text-body-md text-on-surface" aria-hidden>{label}</span>}
      <button
        type="button"
        role="switch"
        aria-checked={dark}
        aria-label={t('theme.darkMode')}
        title={dark ? t('theme.switchToLight') : t('theme.switchToDark')}
        onClick={toggle}
        className="theme-switch relative inline-flex h-8 w-[60px] shrink-0 items-center rounded-full border border-border bg-input p-[3px] transition-colors duration-300 aria-checked:border-brand-blue/50 aria-checked:bg-brand-blue-soft"
      >
        <span
          aria-hidden
          className={`theme-switch-thumb flex h-[26px] w-[26px] items-center justify-center rounded-full shadow-[0_2px_6px_rgb(var(--c-shadow)/0.25),inset_0_1px_0_rgb(255_255_255/0.6)] transition-transform duration-300 ${
            dark ? 'translate-x-[28px] bg-[#0f2042] text-gold' : 'translate-x-0 bg-white text-[#e8a400]'
          }`}
        >
          <Icon name={dark ? 'dark_mode' : 'light_mode'} className="!text-[15px]" />
        </span>
      </button>
    </div>
  );
}

/** The drifting blue background behind every page. */
export function Backdrop() {
  return (
    <div className="app-backdrop" aria-hidden>
      <span />
      <span />
      <span />
      <span />
    </div>
  );
}
