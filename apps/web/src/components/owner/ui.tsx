'use client';

/**
 * Building blocks of the Owner workspace: page header, stat cards, panels, status pills, tabs,
 * filters, loading/empty/error states, the right-hand slide-over and the "reason" dialog.
 * Every Owner page is assembled from these, so the workspace looks and behaves the same everywhere.
 */
import Link from 'next/link';
import { useId, useState } from 'react';
import { Icon } from '../icons';
import { Portal, useOverlay } from '../overlay';
import { useOwnerT } from './i18n';

export type Tone = 'blue' | 'gold' | 'green' | 'red' | 'navy' | 'grey' | 'violet';

const PILL: Record<Tone, string> = {
  blue: 'bg-brand-blue-soft text-brand-blue dark:bg-brand-blue/20 dark:text-[#9cc2ff]',
  gold: 'bg-[#fff3cf] text-[#7a5600] dark:bg-gold/15 dark:text-gold',
  green: 'bg-success-container text-success dark:bg-success/20 dark:text-[#7ee2a6]',
  red: 'bg-error-container text-on-error-container dark:bg-error/20 dark:text-[#ffb4ab]',
  navy: 'bg-navy text-on-navy dark:bg-white/10',
  grey: 'bg-surface-container text-on-surface-variant',
  violet: 'bg-[#efe9ff] text-[#5b3cc4] dark:bg-[#5b3cc4]/25 dark:text-[#cbbcff]',
};

/** Which colour each status uses (one place, so a status looks the same on every page). */
export const STATUS_TONE: Record<string, Tone> = {
  DRAFT: 'grey',
  SUBMITTED: 'gold',
  CHANGES_REQUESTED: 'violet',
  APPROVED: 'green',
  REJECTED: 'red',
  UNPUBLISHED: 'grey',
  SCHEDULED: 'blue',
  PUBLISHED: 'green',
  WITHDRAWN: 'grey',
  CORRECTION_REQUESTED: 'violet',
  OPEN: 'blue',
  OWNER_DECISION_REQUIRED: 'gold',
  INFO_REQUESTED: 'violet',
  SENT_TO_DEPARTMENT: 'blue',
  RESOLVED: 'green',
  ACTIVE: 'green',
  COMPLETED: 'green',
  NOT_COMPLETED: 'red',
  OVERDUE: 'red',
  SUSPENDED: 'grey',
  INVITED: 'gold',
  PAID: 'green',
  UNPAID: 'gold',
  HEALTHY: 'green',
  WARNING: 'gold',
  NEEDS_ATTENTION: 'red',
  NOT_CONFIGURED: 'grey',
  PLACED: 'blue',
  PICKED: 'blue',
  QC_PASSED: 'violet',
  OUT_FOR_DELIVERY: 'gold',
  DELIVERED: 'green',
  CANCELLED: 'grey',
  VERIFIED: 'green',
  PENDING_REVIEW: 'gold',
  NOT_SUBMITTED: 'grey',
  CLARIFICATION_REQUIRED: 'violet',
  LOW: 'grey',
  MEDIUM: 'blue',
  HIGH: 'gold',
  CRITICAL: 'red',
  PENDING: 'gold',
  FAILED: 'red',
  REFUNDED: 'violet',
  WAITING_CUSTOMER: 'violet',
  IN_PROGRESS: 'blue',
  REQUESTED: 'gold',
};

export function Pill({ tone = 'grey', children, dot = false, className = '' }: { tone?: Tone; children: React.ReactNode; dot?: boolean; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11.5px] font-bold uppercase tracking-[0.04em] ${PILL[tone]} ${className}`}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export function StatusPill({ status, className = '' }: { status: string; className?: string }) {
  const { tx } = useOwnerT();
  return (
    <Pill tone={STATUS_TONE[status] ?? 'grey'} dot className={className}>
      {tx(`status.${status}`, status.replace(/_/g, ' ').toLowerCase())}
    </Pill>
  );
}

/* ---------------- Page and panels ---------------- */

export function OwnerPage({ eyebrow, title, intro, actions, children }: { eyebrow: string; title: string; intro?: string; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="owner-page">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <span className="owner-eyebrow">
            <span className="h-1.5 w-1.5 rounded-full bg-gold" /> {eyebrow}
          </span>
          <h1 className="owner-title mt-2">{title}</h1>
          {intro && <p className="mt-1.5 max-w-[720px] text-body-md text-on-surface-variant">{intro}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </header>
      <div className="mt-6 space-y-6">{children}</div>
    </div>
  );
}

export function Panel({ title, icon, action, children, className = '', bodyClass = 'p-5' }: { title?: string; icon?: string; action?: React.ReactNode; children: React.ReactNode; className?: string; bodyClass?: string }) {
  return (
    <section className={`owner-panel ${className}`}>
      {(title || action) && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-border/70 px-5 py-4">
          <h2 className="flex min-w-0 items-center gap-2.5 font-display text-[17px] font-bold text-on-surface">
            {icon && (
              <span className="owner-icon-tile h-9 w-9">
                <Icon name={icon} className="!text-[18px]" />
              </span>
            )}
            <span className="truncate">{title}</span>
          </h2>
          {action}
        </div>
      )}
      <div className={bodyClass}>{children}</div>
    </section>
  );
}

const STAT_ACCENT: Record<Tone, string> = {
  blue: 'from-brand-blue to-[#4f8fe6]',
  gold: 'from-[#f2b705] to-[#ffd45c]',
  green: 'from-success-dot to-[#4ade80]',
  red: 'from-error to-[#f87171]',
  navy: 'from-navy to-[#2c4a85]',
  grey: 'from-outline to-outline-variant',
  violet: 'from-[#5b3cc4] to-[#8b6cf0]',
};

export function StatCard({ icon, label, value, unit, note, tone = 'blue', href, loading }: { icon: string; label: string; value: React.ReactNode; unit?: string; note?: React.ReactNode; tone?: Tone; href?: string; loading?: boolean }) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <span className="text-[11.5px] font-bold uppercase tracking-[0.06em] text-on-surface-variant">{label}</span>
        <span className={`owner-stat-ic tone-${tone}`}>
          <Icon name={icon} className="!text-[18px]" />
        </span>
      </div>
      <div className="mt-2 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
        {loading ? <span className="skeleton h-8 w-24 rounded-lg" /> : <span className="font-display text-[clamp(20px,5.6vw,30px)] font-bold leading-none tracking-[-0.03em] text-on-surface tabular count-up whitespace-nowrap">{value}</span>}
        {unit && !loading && <span className="text-[13px] font-medium text-on-surface-variant">{unit}</span>}
      </div>
      {note && <div className="mt-2 text-[12.5px] text-on-surface-variant">{note}</div>}
      <span aria-hidden className={`absolute inset-x-0 bottom-0 h-1 bg-gradient-to-r ${STAT_ACCENT[tone]}`} />
    </>
  );
  const cls = 'owner-stat stat-card rise-in relative block overflow-hidden';
  return href ? (
    <Link href={href} className={`${cls} focus-visible:ring-4 focus-visible:ring-brand-blue/30`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** Small "label: value" rows used in detail panels. */
export function KeyValues({ rows }: { rows: [React.ReactNode, React.ReactNode][] }) {
  return (
    <dl className="divide-y divide-border/70 rounded-2xl bg-surface-container-low/70 px-4 dark:bg-white/[0.03]">
      {rows.map(([k, v], i) => (
        <div key={i} className="flex items-start justify-between gap-4 py-2.5 text-[13.5px]">
          <dt className="text-on-surface-variant">{k}</dt>
          <dd className="min-w-0 text-right font-semibold text-on-surface">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ProgressBar({ value, max, tone = 'blue', label }: { value: number; max: number; tone?: Tone; label?: string }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div role="progressbar" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-label={label} className="h-2.5 w-full overflow-hidden rounded-full bg-surface-container dark:bg-white/10">
      <div className={`owner-progress h-full rounded-full bg-gradient-to-r ${STAT_ACCENT[tone]}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

/* ---------------- Tabs and filters ---------------- */

export function PillTabs<T extends string>({ value, onChange, items, label }: { value: T; onChange: (v: T) => void; items: { value: T; label: string; count?: number; icon?: string }[]; label?: string }) {
  return (
    <div role="tablist" aria-label={label} className="seg-track no-scrollbar flex max-w-full gap-1 overflow-x-auto rounded-2xl p-1">
      {items.map((it) => {
        const on = it.value === value;
        return (
          <button
            key={it.value}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(it.value)}
            className={`seg-btn btn-press inline-flex min-h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3.5 text-[13.5px] font-semibold ${on ? 'seg-on' : ''}`}
          >
            {it.icon && <Icon name={it.icon} className="!text-[17px]" />}
            {it.label}
            {it.count !== undefined && <span className="seg-count rounded-full px-1.5 text-[11px] font-bold tabular">{it.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function SearchBox({ value, onChange, placeholder, className = '' }: { value: string; onChange: (v: string) => void; placeholder: string; className?: string }) {
  return (
    <label className={`field-well flex h-11 min-w-0 items-center gap-2 rounded-xl px-3.5 ${className}`}>
      <Icon name="search" className="!text-[18px] text-on-surface-variant" />
      <span className="sr-only">{placeholder}</span>
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="min-w-0 flex-1 bg-transparent text-[14px] text-on-surface placeholder:text-text-muted focus:outline-none" />
      {value && (
        <button type="button" onClick={() => onChange('')} aria-label="Clear" className="text-on-surface-variant hover:text-on-surface">
          <Icon name="close" className="!text-[16px]" />
        </button>
      )}
    </label>
  );
}

export function FilterSelect({ value, onChange, options, label, className = '' }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; label: string; className?: string }) {
  return (
    <label className={`field-well relative flex h-11 min-w-0 items-center rounded-xl pl-3.5 pr-9 ${className}`}>
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="w-full min-w-0 appearance-none truncate bg-transparent text-[14px] font-medium text-on-surface focus:outline-none">
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <Icon name="expand_more" className="pointer-events-none absolute right-2.5 !text-[18px] text-on-surface-variant" />
    </label>
  );
}

/** Previous / next for paged lists. */
export function PageNav({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const { t } = useOwnerT();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 px-5 py-3.5 text-[13px] text-on-surface-variant">
      <span>{t('common.showing', { shown: Math.min(page * pageSize, total) - (page - 1) * pageSize, total })}</span>
      <div className="flex items-center gap-2">
        <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} className="ghost-btn btn-press inline-flex h-9 items-center gap-1 rounded-lg px-3 font-semibold disabled:opacity-40">
          <Icon name="chevron_left" className="!text-[16px]" /> {t('common.previous')}
        </button>
        <span className="font-semibold text-on-surface tabular">{t('common.pageOf', { page, pages })}</span>
        <button type="button" disabled={page >= pages} onClick={() => onPage(page + 1)} className="ghost-btn btn-press inline-flex h-9 items-center gap-1 rounded-lg px-3 font-semibold disabled:opacity-40">
          {t('common.next')} <Icon name="chevron_right" className="!text-[16px]" />
        </button>
      </div>
    </div>
  );
}

/* ---------------- Loading, empty and error ---------------- */

export function SkeletonRows({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-3 p-5" aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <span className="skeleton h-10 w-10 rounded-xl" />
          <span className="skeleton h-4 flex-1 rounded-md" style={{ maxWidth: `${70 - i * 6}%` }} />
          <span className="skeleton h-4 w-20 rounded-md" />
        </div>
      ))}
    </div>
  );
}

export function EmptyNote({ icon = 'inventory_2', text }: { icon?: string; text: string }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
      <span className="owner-icon-tile h-14 w-14">
        <Icon name={icon} className="!text-[24px]" />
      </span>
      <p className="max-w-sm text-body-md text-on-surface-variant">{text}</p>
    </div>
  );
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { t } = useOwnerT();
  return (
    <div role="alert" className="flex flex-col items-center gap-3 px-6 py-10 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-error-container text-on-error-container">
        <Icon name="error" />
      </span>
      <div>
        <p className="font-semibold text-on-surface">{t('common.errorTitle')}</p>
        <p className="mt-1 text-[13.5px] text-on-surface-variant">{message}</p>
      </div>
      {onRetry && (
        <button type="button" onClick={onRetry} className="ghost-btn btn-press inline-flex h-10 items-center gap-2 rounded-xl px-4 text-[13.5px] font-semibold">
          <Icon name="refresh" className="!text-[17px]" /> {t('common.retry')}
        </button>
      )}
    </div>
  );
}

/**
 * Shows skeletons on the first load, an error with retry if it fails, and the content otherwise.
 * During a reload the old content stays visible (with a thin progress line), so nothing jumps.
 */
export function DataState<T>({
  query,
  isEmpty,
  emptyText,
  emptyIcon,
  rows,
  children,
}: {
  query: { data: T | null; error: string | null; loading: boolean; reload: () => void };
  isEmpty?: (data: T) => boolean;
  emptyText?: string;
  emptyIcon?: string;
  rows?: number;
  children: (data: T) => React.ReactNode;
}) {
  const { data, error, loading, reload } = query;
  if (!data) return error ? <ErrorNote message={error} onRetry={reload} /> : <SkeletonRows rows={rows} />;
  return (
    <div className={`relative transition-opacity duration-200 ${loading ? 'opacity-75' : ''}`} aria-busy={loading}>
      {loading && <span aria-hidden className="owner-loading-line" />}
      {error && <div className="px-5 pt-4"><InlineError message={error} /></div>}
      {isEmpty?.(data) ? <EmptyNote icon={emptyIcon} text={emptyText ?? ''} /> : children(data)}
    </div>
  );
}

/* ---------------- Buttons ---------------- */

type BtnKind = 'primary' | 'gold' | 'ghost' | 'danger' | 'soft';
const BTN: Record<BtnKind, string> = {
  primary: 'owner-btn-primary',
  gold: 'owner-btn-gold',
  ghost: 'ghost-btn',
  danger: 'owner-btn-danger',
  soft: 'owner-btn-soft',
};

export function Btn({ kind = 'primary', icon, busy, children, className = '', ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { kind?: BtnKind; icon?: string; busy?: boolean }) {
  return (
    <button type="button" {...rest} disabled={rest.disabled || busy} className={`btn-press inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-[14px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${BTN[kind]} ${className}`}>
      {busy ? <Icon name="progress_activity" className="animate-spin !text-[18px]" /> : icon ? <Icon name={icon} className="!text-[18px]" /> : null}
      {children}
    </button>
  );
}

/* ---------------- Slide-over and dialogs ---------------- */

/** Right-hand slide-over panel for details and reviews (the "detail drawer" of the design). */
export function SlideOver({ open, onClose, title, subtitle, icon, badge, children, footer, wide = false }: { open: boolean; onClose: () => void; title: string; subtitle?: string; icon?: string; badge?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean }) {
  const { t } = useOwnerT();
  const titleId = useId();
  useOverlay(open, onClose);
  if (!open) return null;
  return (
    <Portal>
      <div className="fixed inset-0 z-[80] flex justify-end">
        <button type="button" tabIndex={-1} aria-hidden className="overlay-in scrim absolute inset-0 cursor-default" onClick={onClose} />
        <aside role="dialog" aria-modal="true" aria-labelledby={titleId} className={`drawer-panel owner-drawer relative flex h-full w-full flex-col ${wide ? 'max-w-[760px]' : 'max-w-[560px]'}`}>
          <header className="flex items-start gap-3 border-b border-border/70 px-6 py-5">
            {icon && (
              <span className="owner-icon-tile h-11 w-11 shrink-0">
                <Icon name={icon} className="!text-[20px]" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id={titleId} className="font-display text-[19px] font-bold leading-tight text-on-surface">
                  {title}
                </h2>
                {badge}
              </div>
              {subtitle && <p className="mt-0.5 text-[13.5px] text-on-surface-variant">{subtitle}</p>}
            </div>
            <button type="button" onClick={onClose} aria-label={t('common.close')} className="hdr-btn flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-on-surface-variant">
              <Icon name="close" />
            </button>
          </header>
          <div className="owner-scroll flex-1 overflow-y-auto px-6 py-5">{children}</div>
          {footer && <footer className="border-t border-border/70 bg-surface-container-lowest/80 px-6 py-4 backdrop-blur dark:bg-[#0f1a2e]/80">{footer}</footer>}
        </aside>
      </div>
    </Portal>
  );
}

/** Centred dialog with an optional required reason. Used for every decision that needs a "why". */
export function ReasonDialog({
  open,
  title,
  text,
  confirmLabel,
  danger = false,
  requireReason = true,
  reasonLabel,
  busy,
  error,
  onClose,
  onConfirm,
  children,
}: {
  open: boolean;
  title: string;
  text?: string;
  confirmLabel: string;
  danger?: boolean;
  requireReason?: boolean;
  reasonLabel?: string;
  busy?: boolean;
  error?: string | null;
  onClose: () => void;
  onConfirm: (reason: string) => void;
  children?: React.ReactNode;
}) {
  const { t } = useOwnerT();
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);
  const titleId = useId();
  const close = () => {
    setReason('');
    setTouched(false);
    onClose();
  };
  useOverlay(open, close);
  if (!open) return null;
  const invalid = requireReason && reason.trim().length < 3;
  return (
    <Portal>
      <div className="fixed inset-0 z-[90] flex items-end justify-center p-3 sm:items-center sm:p-4">
        <button type="button" tabIndex={-1} aria-hidden className="overlay-in scrim absolute inset-0 cursor-default" onClick={close} />
        <form
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          className="modal-in modal-card relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl bg-surface-container-lowest p-6 shadow-2xl"
          onSubmit={(e) => {
            e.preventDefault();
            setTouched(true);
            if (!invalid) onConfirm(reason.trim());
          }}
        >
          <h3 id={titleId} className="pr-8 font-display text-[20px] font-bold text-on-surface">
            {title}
          </h3>
          {text && <p className="mt-2 text-[14px] text-on-surface-variant">{text}</p>}
          {children && <div className="mt-4 space-y-3">{children}</div>}
          {(requireReason || reasonLabel) && (
            <label className="mt-4 block">
              <span className="text-[13px] font-semibold text-on-surface">{reasonLabel ?? t('common.reason')}</span>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={3}
                maxLength={1000}
                className="field-well mt-1.5 w-full resize-none rounded-xl px-3.5 py-2.5 text-[14px] text-on-surface focus:outline-none"
                aria-invalid={touched && invalid}
              />
              <span className={`mt-1 block text-[12px] ${touched && invalid ? 'text-error' : 'text-on-surface-variant'}`}>{touched && invalid ? t('common.reasonRequired') : t('common.reasonHint')}</span>
            </label>
          )}
          {error && (
            <p role="alert" className="mt-3 rounded-xl bg-error-container px-3 py-2 text-[13px] text-on-error-container">
              {error}
            </p>
          )}
          <div className="mt-5 flex justify-end gap-2">
            <Btn kind="ghost" onClick={close}>
              {t('common.cancel')}
            </Btn>
            <Btn type="submit" kind={danger ? 'danger' : 'primary'} busy={busy}>
              {confirmLabel}
            </Btn>
          </div>
        </form>
      </div>
    </Portal>
  );
}

/** A short-lived success message at the bottom of the screen. */
export function useFlash() {
  const [msg, setMsg] = useState<string | null>(null);
  const flash = (text: string) => {
    setMsg(text);
    window.setTimeout(() => setMsg((m) => (m === text ? null : m)), 3200);
  };
  const node = msg ? (
    <Portal>
      <div role="status" className="toast-in owner-flash fixed bottom-6 left-1/2 z-[95] -translate-x-1/2">
        <Icon name="check_circle" className="!text-[19px] text-gold" /> {msg}
      </div>
    </Portal>
  ) : null;
  return { flash, node };
}

/** Text field with a label, for Owner forms. */
export function TextField({ label, hint, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  const id = useId();
  return (
    <label htmlFor={id} className="block">
      <span className="text-[13px] font-semibold text-on-surface">{label}</span>
      <input id={id} {...props} className={`field-well mt-1.5 h-11 w-full rounded-xl px-3.5 text-[14px] text-on-surface focus:outline-none ${props.className ?? ''}`} />
      {hint && <span className="mt-1 block text-[12px] text-on-surface-variant">{hint}</span>}
    </label>
  );
}

export function TextArea({ label, hint, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; hint?: string }) {
  const id = useId();
  return (
    <label htmlFor={id} className="block">
      <span className="text-[13px] font-semibold text-on-surface">{label}</span>
      <textarea id={id} rows={3} {...props} className="field-well mt-1.5 w-full resize-none rounded-xl px-3.5 py-2.5 text-[14px] text-on-surface focus:outline-none" />
      {hint && <span className="mt-1 block text-[12px] text-on-surface-variant">{hint}</span>}
    </label>
  );
}

export function SelectField({ label, options, ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { label: string; options: { value: string; label: string }[] }) {
  const id = useId();
  return (
    <label htmlFor={id} className="block">
      <span className="text-[13px] font-semibold text-on-surface">{label}</span>
      <span className="field-well relative mt-1.5 flex h-11 items-center rounded-xl pl-3.5 pr-9">
        <select id={id} {...props} className="w-full appearance-none bg-transparent text-[14px] text-on-surface focus:outline-none">
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <Icon name="expand_more" className="pointer-events-none absolute right-2.5 !text-[18px] text-on-surface-variant" />
      </span>
    </label>
  );
}

export function InlineError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="flex items-start gap-2 rounded-xl bg-error-container px-3.5 py-2.5 text-[13.5px] text-on-error-container">
      <Icon name="error" className="mt-0.5 !text-[16px]" /> {message}
    </p>
  );
}
