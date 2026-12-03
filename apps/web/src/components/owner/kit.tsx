'use client';

/**
 * More Owner building blocks: reporting period picker, "vs previous period" badge, two-line chart,
 * share bars, export button and small helpers shared by the analytics, finance, audit, customer and
 * delivery screens.
 */
import { PERIODS, type Change, type Period } from '@bossone/shared';
import { useId, useState } from 'react';
import { apiDownload } from '@/lib/api';
import { Icon } from '../icons';
import { fmtDate, fmtMoney, fmtNumber } from './data';
import { useOwnerT } from './i18n';
import { Btn } from './ui';

/* ---------------- Period picker ---------------- */

export interface PeriodValue {
  period: Period;
  from: string;
  to: string;
}

export const DEFAULT_PERIOD: PeriodValue = { period: 'LAST_30', from: '', to: '' };

/** Query-string parameters for a period (custom dates only when both are set). */
export function periodParams(p: PeriodValue): Record<string, string> {
  if (p.period === 'CUSTOM') return p.from && p.to ? { period: 'CUSTOM', from: p.from, to: p.to } : { period: 'LAST_30' };
  return { period: p.period };
}

export function PeriodBar({ value, onChange, className = '' }: { value: PeriodValue; onChange: (v: PeriodValue) => void; className?: string }) {
  const { t, tx } = useOwnerT();
  return (
    <div className={`owner-periods ${className}`} role="group" aria-label={t('period.label')}>
      <div className="owner-scroll flex gap-1 overflow-x-auto">
        {PERIODS.map((p) => (
          <button key={p} type="button" onClick={() => onChange({ ...value, period: p })} aria-pressed={value.period === p} className={`owner-period ${value.period === p ? 'is-on' : ''}`}>
            {p === 'CUSTOM' && <Icon name="calendar_month" className="!text-[15px]" />}
            {tx(`period.${p}`, p)}
          </button>
        ))}
      </div>
      {value.period === 'CUSTOM' && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px]">
          <input type="date" value={value.from} max={value.to || undefined} onChange={(e) => onChange({ ...value, from: e.target.value })} aria-label={t('period.from')} className="field-well h-10 rounded-xl px-3 text-on-surface" />
          <span className="text-on-surface-variant">→</span>
          <input type="date" value={value.to} min={value.from || undefined} onChange={(e) => onChange({ ...value, to: e.target.value })} aria-label={t('period.to')} className="field-well h-10 rounded-xl px-3 text-on-surface" />
          {!(value.from && value.to) && <span className="text-on-surface-variant">{t('period.pickBoth')}</span>}
        </div>
      )}
    </div>
  );
}

/* ---------------- Change badge ---------------- */

/** "+12.4%" against the previous period. Up is good unless `inverse` (e.g. refunds). */
export function ChangeBadge({ value, inverse = false }: { value: Change; inverse?: boolean }) {
  const { t } = useOwnerT();
  if (value === null) return <span className="owner-change is-flat" title={t('period.noCompare')}>—</span>;
  const up = value > 0;
  const good = value === 0 ? null : inverse ? !up : up;
  return (
    <span className={`owner-change ${good === null ? 'is-flat' : good ? 'is-good' : 'is-bad'}`} title={t('period.vsPrevious')}>
      <Icon name={up ? 'trending_up' : value < 0 ? 'arrow_downward' : 'remove'} className="!text-[14px]" />
      {up ? '+' : ''}
      {value.toFixed(1)}%
    </span>
  );
}

/* ---------------- KPI tile ---------------- */

export function Kpi({ label, value, unit, change, inverse, note, icon, tone = 'blue', loading }: { label: string; value: React.ReactNode; unit?: string; change?: Change; inverse?: boolean; note?: React.ReactNode; icon: string; tone?: 'blue' | 'gold' | 'green' | 'red' | 'violet' | 'navy'; loading?: boolean }) {
  return (
    <div className="owner-stat stat-card rise-in relative overflow-hidden">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11.5px] font-bold uppercase tracking-[0.06em] text-on-surface-variant">{label}</span>
        {change !== undefined ? <ChangeBadge value={change} inverse={inverse} /> : <span className={`owner-stat-ic tone-${tone}`}><Icon name={icon} className="!text-[18px]" /></span>}
      </div>
      <div className="mt-2 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
        {unit && !loading && <span className="text-[13px] font-semibold text-on-surface-variant">{unit}</span>}
        {loading ? <span className="skeleton h-8 w-28 rounded-lg" /> : <span className="font-display text-[clamp(18px,5vw,26px)] font-bold leading-none tracking-[-0.03em] text-on-surface tabular count-up whitespace-nowrap">{value}</span>}
      </div>
      {note && <div className="mt-2 text-[12.5px] text-on-surface-variant">{note}</div>}
      <span aria-hidden className={`owner-kpi-bar tone-${tone}`} />
    </div>
  );
}

/* ---------------- Two-series line chart ---------------- */

export interface TwoSeriesPoint {
  date: string;
  a: number;
  b: number;
}

/**
 * Two lines over time (e.g. online vs cash, or this period vs the previous one) with a hover read-out.
 * `bDashed` draws the second line dashed (used for "previous period").
 */
export function TwoSeriesChart({ points, aLabel, bLabel, locale, bDashed = false, money = true }: { points: TwoSeriesPoint[]; aLabel: string; bLabel: string; locale: string; bDashed?: boolean; money?: boolean }) {
  const id = useId().replace(/:/g, '');
  const [hover, setHover] = useState<number | null>(null);
  const W = 640;
  const H = 230;
  const pad = { l: 8, r: 8, t: 16, b: 26 };
  const max = Math.max(1, ...points.flatMap((p) => [p.a, p.b]));
  const step = (W - pad.l - pad.r) / Math.max(1, points.length - 1);
  const x = (i: number) => pad.l + i * step;
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / max);
  const path = (key: 'a' | 'b') => points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p[key]).toFixed(1)}`).join(' ');
  const area = points.length ? `${path('a')} L${x(points.length - 1)},${H - pad.b} L${x(0)},${H - pad.b} Z` : '';
  const h = hover ?? points.length - 1;
  const p = points[h];
  const fmt = (n: number) => (money ? `LKR ${fmtMoney(n, locale)}` : fmtNumber(n, locale));
  const every = Math.max(1, Math.ceil(points.length / 7));
  if (points.length === 0) return null;
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
        <div className="flex flex-wrap items-center gap-4 text-on-surface-variant">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-brand-blue" /> {aLabel}
          </span>
          <span className="flex items-center gap-1.5">
            <span className={`h-0.5 w-4 ${bDashed ? 'border-t-2 border-dashed border-[#f2b705]' : 'bg-[#f2b705]'}`} /> {bLabel}
          </span>
        </div>
        {p && (
          <span className="owner-readout">
            <b>{fmtDate(p.date, locale)}</b> · {fmt(p.a)} · <span className="text-on-surface-variant">{fmt(p.b)}</span>
          </span>
        )}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-[230px] w-full overflow-visible" role="img" aria-label={`${aLabel} / ${bLabel}`} onMouseLeave={() => setHover(null)}>
        <defs>
          <linearGradient id={`g${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1756a9" stopOpacity="0.26" />
            <stop offset="100%" stopColor="#1756a9" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1={pad.l} x2={W - pad.r} y1={pad.t + (H - pad.t - pad.b) * f} y2={pad.t + (H - pad.t - pad.b) * f} stroke="currentColor" className="text-border" strokeDasharray="3 5" />
        ))}
        <path d={area} fill={`url(#g${id})`} className="owner-area" />
        <path d={path('b')} fill="none" stroke="#f2b705" strokeWidth={2.2} strokeDasharray={bDashed ? '6 6' : undefined} strokeLinecap="round" strokeLinejoin="round" className={bDashed ? 'owner-area' : 'owner-line'} pathLength={bDashed ? undefined : 1} />
        <path d={path('a')} fill="none" stroke="#1756a9" strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" className="owner-line" pathLength={1} />
        {p && (
          <>
            <line x1={x(h)} x2={x(h)} y1={pad.t} y2={H - pad.b} stroke="currentColor" className="text-brand-blue/30" strokeDasharray="4 4" />
            <circle cx={x(h)} cy={y(p.a)} r={5.5} fill="#fff" stroke="#1756a9" strokeWidth={3} />
            <circle cx={x(h)} cy={y(p.b)} r={4} fill="#fff" stroke="#f2b705" strokeWidth={2.5} />
          </>
        )}
        {points.map((pt, i) => (
          <rect key={`h${pt.date}${i}`} x={x(i) - step / 2} y={0} width={Math.max(step, 4)} height={H} fill="transparent" onMouseEnter={() => setHover(i)} onTouchStart={() => setHover(i)} />
        ))}
        {points.map((pt, i) =>
          i % every === 0 || i === points.length - 1 ? (
            <text key={`t${pt.date}${i}`} x={x(i)} y={H - 6} textAnchor="middle" className="fill-on-surface-variant text-[10px]">
              {pt.date.slice(5).replace('-', '/')}
            </text>
          ) : null,
        )}
      </svg>
    </div>
  );
}

/* ---------------- Share bars ---------------- */

const BAR_COLORS = ['#1756a9', '#2f7be0', '#f2b705', '#5b3cc4', '#16a34a', '#0f2a57', '#e07b39', '#64748b'];

export function ShareBars({ items, locale, empty }: { items: { id: string; name: string; value: string; share: number; units?: number }[]; locale: string; empty: string }) {
  if (items.length === 0) return <p className="py-6 text-center text-[13.5px] text-on-surface-variant">{empty}</p>;
  return (
    <ul className="space-y-3.5">
      {items.slice(0, 8).map((c, i) => (
        <li key={c.id}>
          <div className="flex items-baseline justify-between gap-3 text-[13.5px]">
            <span className="flex min-w-0 items-center gap-2 font-semibold text-on-surface">
              <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: BAR_COLORS[i % BAR_COLORS.length] }} />
              <span className="truncate">{c.name}</span>
            </span>
            <span className="shrink-0 tabular text-on-surface-variant">
              <b className="text-on-surface">{c.share.toFixed(1)}%</b> · LKR {fmtMoney(c.value, locale)}
            </span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-container">
            <span className="owner-grow-x block h-full rounded-full" style={{ width: `${Math.max(2, c.share)}%`, background: BAR_COLORS[i % BAR_COLORS.length], animationDelay: `${i * 70}ms` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/* ---------------- Export ---------------- */

/** Downloads a file the API builds (CSV / PDF). Shows its own busy state and error. */
export function ExportButton({ path, fileName, label, kind = 'ghost', icon = 'file_download' }: { path: string; fileName: string; label: string; kind?: 'ghost' | 'primary' | 'soft'; icon?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col items-end">
      <Btn
        kind={kind}
        icon={icon}
        busy={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            await apiDownload(path, fileName);
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {label}
      </Btn>
      {error && (
        <span role="alert" className="mt-1 max-w-[260px] text-right text-[12px] text-error">
          {error}
        </span>
      )}
    </span>
  );
}

/* ---------------- Small helpers ---------------- */

export function Avatar({ name, tone = 'blue', size = 'md' }: { name: string | null | undefined; tone?: 'blue' | 'gold' | 'green' | 'violet' | 'red'; size?: 'sm' | 'md' | 'lg' }) {
  const letters = (name ?? '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
  return <span className={`owner-initials tone-${tone} size-${size}`}>{letters || '?'}</span>;
}

/** Tone for a name, so the same person always gets the same colour. */
export function toneFor(text: string): 'blue' | 'gold' | 'green' | 'violet' | 'red' {
  const tones = ['blue', 'gold', 'green', 'violet', 'red'] as const;
  let h = 0;
  for (const c of text) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return tones[h % tones.length];
}

/** "Not configured" chip with a link to where it can be set. */
export function NotConfigured({ href, label }: { href?: string; label?: string }) {
  const { t } = useOwnerT();
  const body = (
    <span className="owner-notset">
      <Icon name="tune" className="!text-[14px]" /> {label ?? t('common.notConfigured')}
    </span>
  );
  return href ? <a href={href}>{body}</a> : body;
}

/** Hours as "3 h" / "2 d 4 h". */
export function hoursText(h: number | null | undefined, t: (k: 'common.hours' | 'common.days', v?: Record<string, string | number>) => string): string {
  if (h === null || h === undefined) return '—';
  if (h < 48) return t('common.hours', { n: h });
  return t('common.days', { n: Math.floor(h / 24) });
}
