'use client';

/**
 * Lightweight SVG charts for the Owner dashboard (no chart library needed).
 * They draw from server figures only and animate in gently.
 */
import { useId, useState } from 'react';
import { fmtDate, fmtMoney, fmtNumber } from './data';

/** Order value (area line) and order count (gold bars) per day. */
export function SalesChart({ points, locale, valueLabel, ordersLabel }: { points: { date: string; value: string; orders: number }[]; locale: string; valueLabel: string; ordersLabel: string }) {
  const id = useId().replace(/:/g, '');
  const [hover, setHover] = useState<number | null>(null);
  const W = 640;
  const H = 220;
  const pad = { l: 8, r: 8, t: 16, b: 26 };
  const values = points.map((p) => Number(p.value));
  const maxV = Math.max(1, ...values);
  const maxO = Math.max(1, ...points.map((p) => p.orders));
  const step = (W - pad.l - pad.r) / Math.max(1, points.length - 1);
  const x = (i: number) => pad.l + i * step;
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / maxV);
  const line = points.map((_, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(values[i]).toFixed(1)}`).join(' ');
  const area = `${line} L${x(points.length - 1)},${H - pad.b} L${x(0)},${H - pad.b} Z`;
  const h = hover ?? points.length - 1;
  const p = points[h];
  return (
    <div className="relative">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
        <div className="flex items-center gap-4 text-on-surface-variant">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-brand-blue" /> {valueLabel}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#f2b705]" /> {ordersLabel}
          </span>
        </div>
        {p && (
          <span className="rounded-lg bg-brand-blue/8 px-2.5 py-1 font-semibold text-on-surface dark:bg-white/10">
            {fmtDate(p.date, locale)}: LKR {fmtMoney(p.value, locale)} ({fmtNumber(p.orders, locale)})
          </span>
        )}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-[220px] w-full overflow-visible" role="img" aria-label={valueLabel} onMouseLeave={() => setHover(null)}>
        <defs>
          <linearGradient id={`a${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1756a9" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#1756a9" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1={pad.l} x2={W - pad.r} y1={pad.t + (H - pad.t - pad.b) * f} y2={pad.t + (H - pad.t - pad.b) * f} stroke="currentColor" className="text-border" strokeDasharray="3 5" />
        ))}
        {points.map((pt, i) => {
          const bh = ((H - pad.t - pad.b) * 0.55 * pt.orders) / maxO;
          return <rect key={pt.date} x={x(i) - step * 0.28} y={H - pad.b - bh} width={step * 0.56} height={bh} rx={3} fill="#f2b705" opacity={i === h ? 0.95 : 0.55} className="owner-bar" style={{ animationDelay: `${i * 18}ms` }} />;
        })}
        <path d={area} fill={`url(#a${id})`} className="owner-area" />
        <path d={line} fill="none" stroke="#1756a9" strokeWidth={2.6} strokeLinejoin="round" strokeLinecap="round" className="owner-line" pathLength={1} />
        {p && <circle cx={x(h)} cy={y(values[h])} r={5.5} fill="#fff" stroke="#1756a9" strokeWidth={3} />}
        {points.map((pt, i) => (
          <rect key={`h${pt.date}`} x={x(i) - step / 2} y={0} width={step} height={H} fill="transparent" onMouseEnter={() => setHover(i)} />
        ))}
        {points.map((pt, i) =>
          i % 5 === 0 || i === points.length - 1 ? (
            <text key={`t${pt.date}`} x={x(i)} y={H - 6} textAnchor="middle" className="fill-on-surface-variant text-[10px]">
              {pt.date.slice(5).replace('-', '/')}
            </text>
          ) : null,
        )}
      </svg>
    </div>
  );
}

/** Ring showing how many orders sit at each step. */
export function StatusRing({ parts, total, label }: { parts: { label: string; value: number; color: string }[]; total: number; label: string }) {
  const R = 52;
  const C = 2 * Math.PI * R;
  let offset = 0;
  return (
    <div className="flex items-center justify-center">
      <svg viewBox="0 0 140 140" className="h-40 w-40 -rotate-90" role="img" aria-label={label}>
        <circle cx="70" cy="70" r={R} fill="none" stroke="currentColor" className="text-surface-container" strokeWidth="16" />
        {parts.map((p) => {
          const len = total ? (p.value / total) * C : 0;
          const el = <circle key={p.label} cx="70" cy="70" r={R} fill="none" stroke={p.color} strokeWidth="16" strokeDasharray={`${Math.max(0, len - 2)} ${C}`} strokeDashoffset={-offset} strokeLinecap="round" className="owner-ring" />;
          offset += len;
          return el;
        })}
      </svg>
      <div className="absolute text-center">
        <p className="font-display text-[30px] font-bold leading-none text-on-surface tabular">{total}</p>
        <p className="mt-1 text-[11px] font-bold uppercase tracking-[0.08em] text-on-surface-variant">{label}</p>
      </div>
    </div>
  );
}
