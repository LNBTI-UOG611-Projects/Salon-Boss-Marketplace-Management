'use client';

/**
 * Small building blocks shared by the part-3 Owner screens (health, closing, settings, banners, audit):
 * numbered step tabs, a copy button, a daily activity bar chart, metric tiles and a byte formatter.
 */
import { useEffect, useState } from 'react';
import { Icon } from '../icons';
import { useOwnerT } from './i18n';
import type { Tone } from './ui';

export interface StepTab<T extends string> {
  value: T;
  label: string;
  icon: string;
  badge?: React.ReactNode;
  alert?: boolean;
}

/** The numbered section tabs of the design ("1. System overview", "2. Services & storage"...). */
export function StepTabs<T extends string>({ value, onChange, items, label, trailing }: { value: T; onChange: (v: T) => void; items: StepTab<T>[]; label: string; trailing?: React.ReactNode }) {
  return (
    <div className="owner-panel !overflow-visible p-1.5" style={{ animationDelay: '40ms' }}>
      <div role="tablist" aria-label={label} className="no-scrollbar flex gap-1.5 overflow-x-auto lg:items-center">
        {items.map((it, i) => {
          const on = it.value === value;
          return (
            <button
              key={it.value}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => onChange(it.value)}
              className={`gov-tab btn-press ${on ? 'is-on' : ''} ${it.alert && !on ? 'is-alert' : ''}`}
            >
              <span className="gov-tab-ic">
                <Icon name={it.icon} className="!text-[17px]" />
              </span>
              <span className="whitespace-nowrap text-left leading-tight">
                <span className="gov-tab-no">{i + 1}.</span> {it.label}
              </span>
              {it.badge !== undefined && it.badge !== null && it.badge !== '' && <span className="gov-tab-badge">{it.badge}</span>}
            </button>
          );
        })}
        {trailing && <div className="ml-auto hidden shrink-0 items-center gap-2 pl-3 pr-2 xl:flex">{trailing}</div>}
      </div>
    </div>
  );
}

/** Copies text to the clipboard and says so for two seconds. */
export function CopyButton({ text, label, className = '' }: { text: string; label?: string; className?: string }) {
  const { t } = useOwnerT();
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const id = window.setTimeout(() => setDone(false), 2000);
    return () => window.clearTimeout(id);
  }, [done]);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
        } catch {
          setDone(false);
        }
      }}
      className={`btn-press inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[12.5px] font-semibold text-brand-blue transition hover:bg-brand-blue/8 dark:text-[#9cc2ff] ${className}`}
    >
      <Icon name={done ? 'done' : 'content_copy'} className="!text-[16px]" />
      <span aria-live="polite">{done ? t('gk.copied') : (label ?? t('gk.copy'))}</span>
    </button>
  );
}

/** Daily activity bars; the busiest day is gold and today is outlined. */
export function DayBars({ days, today, locale, height = 84 }: { days: { date: string; count: number }[]; today?: string; locale: string; height?: number }) {
  const max = Math.max(1, ...days.map((d) => d.count));
  const peak = days.reduce<{ date: string; count: number } | null>((p, d) => (d.count > 0 && (!p || d.count > p.count) ? d : p), null);
  const label = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(locale === 'si' ? 'si-LK' : 'en-GB', { day: 'numeric', month: 'short' });
  const ticks = days.length > 1 ? [0, Math.floor((days.length - 1) / 2), days.length - 1] : [0];
  return (
    <div>
      <div className="flex items-end gap-[3px]" style={{ height }} role="img" aria-label={days.map((d) => `${d.date}: ${d.count}`).join(', ')}>
        {days.map((d, i) => {
          const h = Math.max(4, Math.round((d.count / max) * height));
          const isPeak = peak?.date === d.date;
          const isToday = d.date === today;
          return (
            <span key={d.date} className="group relative flex h-full flex-1 items-end">
              <span
                className={`gov-bar w-full rounded-[5px] ${isPeak ? 'is-peak' : d.count ? '' : 'is-zero'} ${isToday ? 'is-today' : ''}`}
                style={{ height: h, animationDelay: `${Math.min(i, 40) * 18}ms` }}
              />
              <span className="pointer-events-none absolute -top-8 left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-navy px-2 py-1 text-[11px] font-semibold text-white shadow-lg group-hover:block">
                {label(d.date)} · {d.count}
              </span>
            </span>
          );
        })}
      </div>
      <div className="mt-2 flex justify-between text-[11px] font-semibold text-on-surface-variant">
        {ticks.map((i) => (
          <span key={i}>{days[i] ? label(days[i].date) : ''}</span>
        ))}
      </div>
    </div>
  );
}

const TILE_TONE: Record<Tone, string> = {
  blue: 'text-brand-blue dark:text-[#9cc2ff]',
  gold: 'text-[#8a6200] dark:text-gold',
  green: 'text-success dark:text-[#7ee2a6]',
  red: 'text-error dark:text-[#ffb4ab]',
  navy: 'text-on-surface',
  grey: 'text-on-surface-variant',
  violet: 'text-[#5b3cc4] dark:text-[#cbbcff]',
};

/** A small clay tile with a big number, used inside panels. */
export function MetricTile({ label, value, note, tone = 'navy', highlight = false }: { label: string; value: React.ReactNode; note?: React.ReactNode; tone?: Tone; highlight?: boolean }) {
  return (
    <div className={`gov-tile ${highlight ? (tone === 'red' ? 'is-alert' : 'is-hi') : ''}`}>
      <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-on-surface-variant">{label}</p>
      <p className={`mt-1 break-words font-display text-[clamp(17px,4.2vw,23px)] font-bold leading-tight tabular ${TILE_TONE[tone]}`}>{value}</p>
      {note && <p className="mt-1 text-[11.5px] text-on-surface-variant">{note}</p>}
    </div>
  );
}

/** "1.4 GB" style sizes. */
export function fmtBytes(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let v = n;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${v >= 100 || i === 0 ? Math.round(v) : v.toFixed(1)} ${units[i]}`;
}

/** First and last characters of a long hash: "e8a9f4c3…2b01". */
export function shortHash(h: string | null | undefined, head = 8, tail = 4): string {
  if (!h) return '—';
  return h.length <= head + tail + 1 ? h : `${h.slice(0, head)}…${h.slice(-tail)}`;
}

/** Colombo date "YYYY-MM-DD" n days before another. */
export function shiftDay(date: string, by: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + by);
  return d.toISOString().slice(0, 10);
}
