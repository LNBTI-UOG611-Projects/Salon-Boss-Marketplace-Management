'use client';
import {
  formatLkr,
  NOTIFICATION_CATEGORIES,
  type NotificationCategory,
  type NotificationDto,
  type NotificationFilter,
  type NotificationListDto,
  type NotificationSettingsDto,
} from '@bossone/shared';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useT } from '@/i18n/provider';
import type { TKey } from '@/i18n/translate';
import { apiFetch } from '@/lib/api';
import { timeAgo } from '@/lib/time';
import { PageSkeleton } from '../customer-gate';
import { Portal, useAnchoredMenu, useOutsidePress, useOverlay } from '../overlay';
import { useDebounced } from '../pager';
import { useShop } from '../shop-context';
import { Icon } from '../ui';
import { CompactSearch } from '../compact-search';
import { LoadFailed, SelectWell } from './orders-view';

type Tab = 'list' | 'preferences';

const CATEGORY_ICON: Record<NotificationCategory, string> = {
  ORDERS: 'inventory',
  PAYMENTS: 'payments',
  DELIVERY: 'local_shipping',
  SUPPORT: 'forum',
  PRODUCTS: 'inventory_2',
  ACCOUNT: 'storefront',
};

const KIND_ICON: Partial<Record<NotificationDto['kind'], string>> = {
  ORDER_QC_PASSED: 'fact_check',
  ORDER_DELIVERED: 'check_circle',
  ORDER_CANCELLED: 'block',
  PAYMENT_FAILED: 'error',
  IDENTITY_VERIFIED: 'verified_user',
  IDENTITY_REJECTED: 'error',
  SALON_REJECTED: 'error',
  CANCEL_APPROVED: 'block',
  CANCEL_REJECTED: 'error',
  DELIVERY_ARRIVED: 'pin_drop',
  CREDIT_NOTE_ISSUED: 'receipt_long',
  LOYALTY_POINTS_EARNED: 'workspace_premium',
  RETURN_REQUESTED: 'assignment_return',
  RETURN_DECIDED: 'assignment_return',
  RETURN_COMPLETED: 'task_alt',
};

function announce(unread: number) {
  window.dispatchEvent(new CustomEvent('bossone:notifications-changed', { detail: { unread } }));
}

/** Where a notice leads and what the button says. */
function action(n: NotificationDto): { href: string; key: TKey } | null {
  const p = n.params;
  switch (n.kind) {
    case 'ORDER_PLACED':
    case 'ORDER_PICKED':
    case 'ORDER_QC_PASSED':
    case 'ORDER_DELIVERED':
    case 'ORDER_CANCELLED':
    case 'CANCEL_APPROVED':
    case 'CANCEL_REJECTED':
    case 'COD_PARTLY_COLLECTED':
    case 'RETURN_REQUESTED':
    case 'RETURN_DECIDED':
    case 'RETURN_COMPLETED':
      return p.orderId ? { href: `/orders/${p.orderId}`, key: 'notify.actViewOrder' } : null;
    case 'ORDER_OUT_FOR_DELIVERY':
    case 'DELIVERY_ARRIVED':
      return p.orderId ? { href: `/orders/${p.orderId}`, key: 'notify.actTrack' } : null;
    case 'PAYMENT_CONFIRMED':
      return p.orderId ? { href: `/account/invoices?open=${p.orderId}`, key: 'notify.actInvoice' } : null;
    case 'PAYMENT_FAILED':
      return p.orderId ? { href: `/orders/${p.orderId}`, key: 'notify.actPay' } : null;
    case 'SUPPORT_REPLY':
      return p.threadId ? { href: p.threadKind === 'ORDER' ? `/support/orders?t=${p.threadId}` : `/support/requests?t=${p.threadId}`, key: 'notify.actChat' } : null;
    case 'CREDIT_NOTE_ISSUED':
      return { href: '/account/invoices', key: 'notify.actDocuments' };
    case 'LOYALTY_POINTS_EARNED':
      return { href: '/account/loyalty', key: 'notify.actLoyalty' };
    case 'PRODUCT_BACK_IN_STOCK':
      return { href: '/account/wishlist', key: 'notify.actWishlist' };
    case 'IDENTITY_VERIFIED':
    case 'IDENTITY_REJECTED':
      return { href: '/account/verification', key: 'notify.actVerification' };
    case 'SALON_VERIFIED':
    case 'SALON_REJECTED':
      return { href: '/account/salons', key: 'notify.actSalons' };
    default:
      return null;
  }
}

/** Notification centre and notification preferences (design H18). */
export function NotificationsView({ initial = null }: { initial?: NotificationListDto | null } = {}) {
  const { t } = useT();
  const params = useSearchParams();
  const [tab, setTab] = useState<Tab>(params.get('tab') === 'preferences' ? 'preferences' : 'list');
  const [counts, setCounts] = useState<NotificationListDto['counts'] | null>(initial?.counts ?? null);

  const switchTab = (next: Tab) => {
    setTab(next);
    const url = new URL(window.location.href);
    if (next === 'preferences') url.searchParams.set('tab', 'preferences');
    else url.searchParams.delete('tab');
    window.history.replaceState(window.history.state, '', url);
  };

  return (
    <div className="pb-14">
      <header className="mt-3 flex items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
            <h1 className="page-title">{t('notify.title')}</h1>
            {counts && counts.unread > 0 && (
              <span className="chip-in rounded-full bg-brand-blue-soft px-2.5 py-1 text-label-sm font-semibold text-brand-blue">{t('notify.unreadChip', { count: counts.unread })}</span>
            )}
        </div>
        <button type="button" onClick={() => switchTab(tab === 'preferences' ? 'list' : 'preferences')} aria-label={tab === 'preferences' ? t('notify.tabList') : t('notify.tabPrefs')} aria-pressed={tab === 'preferences'} className={`hdr-btn flex h-10 w-10 items-center justify-center rounded-xl ${tab === 'preferences' ? 'bg-brand-blue-soft text-brand-blue' : 'text-on-surface-variant'}`}><Icon name={tab === 'preferences' ? 'notifications' : 'settings'} /></button>
      </header>

      {tab === 'list' ? <NotificationList initial={initial} onCounts={setCounts} /> : <NotificationPreferences />}
    </div>
  );
}

/* ---------------- List ---------------- */

const DAY_OPTIONS = ['', '7', '30', '90'] as const;

function NotificationList({ initial, onCounts }: { initial: NotificationListDto | null; onCounts: (c: NotificationListDto['counts']) => void }) {
  const { t, locale } = useT();
  const { toast } = useShop();
  const [filter, setFilter] = useState<NotificationFilter>('all');
  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim(), 300);
  const [days, setDays] = useState<(typeof DAY_OPTIONS)[number]>('');
  const [data, setData] = useState<NotificationListDto | null>(initial);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!initial);
  const [more, setMore] = useState(false);
  const [reload, setReload] = useState(0);
  const [markingAll, setMarkingAll] = useState(false);
  const first = useRef(!!initial);
  const req = useRef(0);

  const query = (before?: string) => {
    const p = new URLSearchParams({ filter });
    if (q) p.set('q', q);
    if (days) p.set('days', days);
    if (before) p.set('before', before);
    return p.toString();
  };

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const id = ++req.current;
    setLoading(true);
    apiFetch<NotificationListDto>(`/notifications?${query()}`)
      .then((d) => {
        if (id !== req.current) return;
        setData(d);
        setError(null);
      })
      .catch((e: Error) => id === req.current && setError(e.message))
      .finally(() => id === req.current && setLoading(false));
  }, [filter, q, days, reload]); // eslint-disable-line react-hooks/exhaustive-deps

  // Counts shown in the page header follow the list.
  useEffect(() => {
    if (data) onCounts(data.counts);
  }, [data, onCounts]);

  // New notices while the page is open.
  useEffect(() => {
    const id = window.setInterval(() => document.visibilityState === 'visible' && setReload((n) => n + 1), 60_000);
    return () => window.clearInterval(id);
  }, []);

  async function loadMore() {
    if (!data?.items.length) return;
    setMore(true);
    try {
      const d = await apiFetch<NotificationListDto>(`/notifications?${query(data.items[data.items.length - 1].createdAt)}`);
      setData({ ...d, items: [...data.items, ...d.items.filter((x) => !data.items.some((y) => y.id === x.id))] });
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setMore(false);
    }
  }

  function patch(id: string, change: Partial<NotificationDto> | null, unread: number) {
    setData((d) => {
      if (!d) return d;
      const before = d.items.find((x) => x.id === id);
      const items = change === null ? d.items.filter((x) => x.id !== id) : d.items.map((x) => (x.id === id ? { ...x, ...change } : x));
      const counts = { ...d.counts, unread };
      if (change === null && before) {
        counts.all = Math.max(0, counts.all - 1);
        counts[before.category] = Math.max(0, counts[before.category] - 1);
      }
      return { ...d, items: filter === 'unread' && change?.read ? items.filter((x) => x.id !== id) : items, counts };
    });
    announce(unread);
  }

  async function markAll() {
    setMarkingAll(true);
    try {
      const r = await apiFetch<{ unread: number }>('/notifications/read', { method: 'POST', body: JSON.stringify({}) });
      setData((d) => {
        if (!d) return d;
        const counts = { ...d.counts, unread: r.unread };
        return { ...d, items: filter === 'unread' ? [] : d.items.map((x) => ({ ...x, read: true })), counts, priority: 0 };
      });
      announce(r.unread);
      toast(t('notify.allRead'), 'success');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setMarkingAll(false);
    }
  }

  if (!data) {
    if (error) return <LoadFailed message={error} onRetry={() => setReload((n) => n + 1)} />;
    return <PageSkeleton rows={4} />;
  }

  const c = data.counts;
  const FILTERS: { value: NotificationFilter; key: TKey }[] = [
    { value: 'all', key: 'notify.fAll' },
    { value: 'unread', key: 'notify.fUnread' },
    ...NOTIFICATION_CATEGORIES.map((cat) => ({ value: cat as NotificationFilter, key: `notify.cat.${cat}` as TKey })),
  ];
  const filtersOn = !!q || !!days || filter !== 'all';

  return (
    <>
      <section className="mt-3 border-b border-border pb-3" aria-label={t('history.filters')}>
        <div className="flex flex-wrap items-center gap-2">
          <SelectWell icon="filter_list" label={t('notify.title')} value={filter} onChange={(value) => setFilter(value as NotificationFilter)}>
            {FILTERS.map((f) => <option key={f.value} value={f.value}>{t(f.key)} ({c[f.value]})</option>)}
          </SelectWell>
          <CompactSearch value={search} onChange={setSearch} label={t('notify.search')} placeholder={t('notify.search')} closeLabel={t('common.close')} clearLabel={t('common.clear')} />
          <div className="hidden items-center gap-2 sm:flex">
            <SelectWell icon="calendar_month" label={t('notify.timeLabel')} value={days} onChange={(v) => setDays(v as (typeof DAY_OPTIONS)[number])}>
              <option value="">{t('buyAgain.anyTime')}</option><option value="7">{t('notify.last7')}</option><option value="30">{t('history.range30')}</option><option value="90">{t('history.range90')}</option>
            </SelectWell>
            <button type="button" disabled={!filtersOn} onClick={() => { setFilter('all'); setSearch(''); setDays(''); }} aria-label={t('notify.clearFilters')} title={t('notify.clearFilters')} className="hdr-btn flex h-10 w-10 shrink-0 items-center justify-center rounded-xl disabled:opacity-40"><Icon name="filter_alt_off" className="!text-[19px]" /></button>
          </div>
          <details className="relative sm:hidden">
            <summary aria-label={t('notify.timeLabel')} className={`hdr-btn flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-xl ${days ? 'border border-brand-blue bg-brand-blue-soft text-brand-blue' : 'text-on-surface-variant'}`}><Icon name="filter_list" /></summary>
            <div className="absolute right-0 top-12 z-30 grid min-w-[220px] gap-2 rounded-2xl border border-border bg-surface-container-lowest p-3 shadow-card">
              <SelectWell icon="calendar_month" label={t('notify.timeLabel')} value={days} onChange={(v) => setDays(v as (typeof DAY_OPTIONS)[number])}>
                <option value="">{t('buyAgain.anyTime')}</option><option value="7">{t('notify.last7')}</option><option value="30">{t('history.range30')}</option><option value="90">{t('history.range90')}</option>
              </SelectWell>
              <button type="button" disabled={!filtersOn} onClick={() => { setFilter('all'); setSearch(''); setDays(''); }} className="flex h-10 items-center gap-2 rounded-xl px-2 text-left text-label-sm text-brand-blue disabled:opacity-40"><Icon name="filter_alt_off" />{t('notify.clearFilters')}</button>
            </div>
          </details>
        </div>
      </section>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 px-1">
        <p className="text-[13.5px] text-on-surface-variant">
          {data.priority > 0 && (
            <span className="inline-flex items-center gap-1.5 font-semibold text-on-surface">
              <span className="pulse-dot h-2 w-2 rounded-full bg-gold" /> {t('notify.attention', { count: data.priority })}
            </span>
          )}
        </p>
        <button
          type="button"
          onClick={markAll}
          disabled={markingAll || c.unread === 0}
          className="btn-press inline-flex h-10 items-center gap-1.5 rounded-xl bg-brand-blue-soft px-4 text-[13.5px] font-semibold text-brand-blue disabled:opacity-50"
        >
          <Icon name={markingAll ? 'progress_activity' : 'done_all'} className={`!text-[18px] ${markingAll ? 'animate-spin' : ''}`} /> {t('notify.markAll')}
        </button>
      </div>

      {error && (
        <p role="alert" className="mt-3 flex items-center gap-2 rounded-xl bg-error-container px-4 py-3 text-body-md text-on-error-container">
          <Icon name="error" /> {error}
          <button type="button" onClick={() => setReload((n) => n + 1)} className="ml-auto font-semibold underline">{t('common.retry')}</button>
        </p>
      )}

      <div className={`transition-opacity ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
        {data.items.length === 0 ? (
          <div className="surface-card rise-in mt-3 flex flex-col items-center rounded-3xl px-6 py-12 text-center">
            <span className="float-y flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-blue-soft text-brand-blue">
              <Icon name="notifications" className="!text-[30px]" />
            </span>
            <p className="mt-4 text-title-lg text-on-surface">{filtersOn ? t('notify.noMatch') : t('notify.emptyTitle')}</p>
            <p className="mt-1 max-w-md text-body-md text-on-surface-variant">{filtersOn ? t('notify.noMatchText') : t('notify.emptyText')}</p>
          </div>
        ) : (
          <ul className="mt-3 grid gap-3">
            {data.items.map((n, i) => (
              <NoticeRow key={n.id} n={n} index={i} locale={locale} onChange={patch} />
            ))}
          </ul>
        )}
      </div>

      {data.items.length > 0 && (
        <div className="surface-card mt-4 flex flex-col gap-3 rounded-2xl px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[13.5px] text-on-surface-variant">{t('notify.showing', { shown: data.items.length, total: c[filter] })}</p>
          {data.hasMore && (
            <button type="button" onClick={loadMore} disabled={more} className="btn-press inline-flex h-10 items-center gap-1.5 rounded-xl bg-brand-blue-soft px-4 text-[13.5px] font-semibold text-brand-blue disabled:opacity-60">
              {more ? <Icon name="progress_activity" className="animate-spin !text-[17px]" /> : <Icon name="expand_more" className="!text-[18px]" />} {t('notify.loadMore')}
            </button>
          )}
        </div>
      )}
    </>
  );
}

function NoticeRow({ n, index, locale, onChange }: { n: NotificationDto; index: number; locale: string; onChange: (id: string, change: Partial<NotificationDto> | null, unread: number) => void }) {
  const { t } = useT();
  const { toast } = useShop();
  const [menu, setMenu] = useState(false);
  const act = action(n);
  const vars = {
    order: n.params.orderNumber ?? '',
    total: n.params.total ? formatLkr(n.params.total, 'Rs.') : '',
    staff: n.params.staffName ?? t('notify.ourTeam'),
    subject: n.params.subject ?? '',
    product: n.params.productName ?? '',
    price: n.params.price ? formatLkr(n.params.price, 'Rs.') : '',
    salon: n.params.salonName ?? '',
    reason: n.params.reason ?? '',
    outcome: n.params.outcome ? t(`ret.outcome_${n.params.outcome}` as TKey) : '',
    points: n.params.points ? Number(n.params.points).toLocaleString(locale === 'si' ? 'si-LK' : 'en-LK') : '',
    amount: n.params.amount ? formatLkr(n.params.amount, 'Rs.') : '',
    creditNote: n.params.creditNoteNumber ?? '',
  };
  const ref = n.params.orderNumber ?? n.params.threadNumber ?? (n.params.productName ? t('notify.refWishlist') : n.category === 'ACCOUNT' ? t('notify.refAccount') : null);
  const reasonText = n.params.reason ? ` ${t('notify.reason', { reason: n.params.reason })}` : '';

  async function markRead() {
    if (n.read) return;
    try {
      const r = await apiFetch<{ unread: number }>('/notifications/read', { method: 'POST', body: JSON.stringify({ ids: [n.id] }) });
      onChange(n.id, { read: true }, r.unread);
    } catch {
      // Opening the link matters more than the read mark.
    }
  }

  async function markUnread() {
    setMenu(false);
    try {
      const r = await apiFetch<{ unread: number }>(`/notifications/${n.id}/unread`, { method: 'PATCH' });
      onChange(n.id, { read: false }, r.unread);
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }

  async function remove() {
    setMenu(false);
    try {
      const r = await apiFetch<{ unread: number }>(`/notifications/${n.id}`, { method: 'DELETE' });
      onChange(n.id, null, r.unread);
      toast(t('notify.removed'), 'info');
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }

  return (
    <li className={`notice-row rise-in relative flex flex-wrap gap-x-4 gap-y-3 rounded-2xl p-4 sm:flex-nowrap md:p-5 ${n.read ? '' : 'is-unread'} ${n.priority && !n.read ? 'is-priority' : ''}`} style={{ animationDelay: `${Math.min(index, 10) * 40}ms` }}>
      <span className={`notice-ic flex h-11 w-11 shrink-0 items-center justify-center rounded-xl cat-${n.category.toLowerCase()}`}>
        <Icon name={KIND_ICON[n.kind] ?? CATEGORY_ICON[n.category]} />
      </span>
      <div className="min-w-0 flex-1 basis-[calc(100%-64px)] sm:basis-auto">
        <div className="flex flex-wrap items-center gap-2">
          {!n.read && <span className="h-2 w-2 shrink-0 rounded-full bg-brand-blue" aria-label={t('notify.unreadDot')} />}
          <p className={`text-[15px] leading-snug text-on-surface ${n.read ? 'font-semibold' : 'font-bold'}`}>{t(`notify.kinds.${n.kind}.title` as TKey, vars)}</p>
          <span className="rounded-full bg-surface-container px-2 py-0.5 text-[11.5px] font-semibold text-on-surface-variant">{t(`notify.cat.${n.category}` as TKey)}</span>
        </div>
        <p className="mt-1 text-[14px] leading-6 text-on-surface-variant">
          {t(`notify.kinds.${n.kind}.body` as TKey, vars)}
          {reasonText}
        </p>
        <p className="mt-1.5 flex items-center gap-1 text-[12.5px] text-on-surface-variant">
          <Icon name="schedule" className="!text-[14px]" />
          {ref ? `${ref} · ` : ''}
          <time dateTime={n.createdAt} title={new Date(n.createdAt).toLocaleString(locale === 'si' ? 'si-LK' : 'en-LK')}>{timeAgo(n.createdAt, locale)}</time>
        </p>
      </div>
      <div className="ml-[60px] flex min-w-0 shrink-0 items-center gap-2 sm:ml-0">
        {act && (
          <Link
            href={act.href}
            onClick={markRead}
            className={`btn-press inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-semibold sm:whitespace-nowrap ${n.read ? 'bg-surface-container text-on-surface hover:text-brand-blue' : 'bg-navy text-white dark:bg-[#2f78db]'}`}
          >
            {t(act.key)} <Icon name="arrow_forward" className="!text-[16px]" />
          </Link>
        )}
        <NoticeMenu open={menu} setOpen={setMenu} read={n.read} onRead={() => (setMenu(false), markRead())} onUnread={markUnread} onRemove={remove} />
      </div>
    </li>
  );
}

function NoticeMenu({ open, setOpen, read, onRead, onUnread, onRemove }: { open: boolean; setOpen: (v: boolean) => void; read: boolean; onRead: () => void; onUnread: () => void; onRemove: () => void }) {
  const { t } = useT();
  const button = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  useOutsidePress([button, pop], open, () => setOpen(false));
  useOverlay(open, () => setOpen(false), { lockScroll: false });
  const pos = useAnchoredMenu(open, button, () => setOpen(false));
  return (
    <>
      <button ref={button} type="button" onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open} aria-label={t('notify.more')} className="hdr-btn flex h-9 w-9 items-center justify-center rounded-lg">
        <Icon name="more_vert" className="!text-[20px]" />
      </button>
      {open && pos && (
        <Portal>
          <div ref={pop} role="menu" className="hdr-pop menu-pop fixed z-[85] w-56 rounded-2xl p-1.5" style={{ top: pos.top, right: pos.right }}>
            <button role="menuitem" type="button" onClick={read ? onUnread : onRead} className="menu-item flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[14px]">
              <Icon name={read ? 'mark_chat_read' : 'done'} className="!text-[18px]" /> {read ? t('notify.markUnread') : t('notify.markRead')}
            </button>
            <button role="menuitem" type="button" onClick={onRemove} className="menu-item flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[14px] text-error">
              <Icon name="delete" className="!text-[18px]" /> {t('notify.delete')}
            </button>
          </div>
        </Portal>
      )}
    </>
  );
}

/* ---------------- Preferences ---------------- */

function NotificationPreferences() {
  const { t } = useT();
  const { toast } = useShop();
  const [data, setData] = useState<NotificationSettingsDto | null>(null);
  const [draft, setDraft] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    apiFetch<NotificationSettingsDto>('/notifications/settings')
      .then((d) => {
        setData(d);
        setDraft(Object.fromEntries(d.categories.map((c) => [c.category, c.enabled])));
        setError(null);
      })
      .catch((e: Error) => setError(e.message));
  }, [reload]);

  if (!data) {
    if (error) return <LoadFailed message={error} onRetry={() => setReload((n) => n + 1)} />;
    return <PageSkeleton rows={3} />;
  }
  const dirty = data.categories.some((c) => draft[c.category] !== c.enabled);

  async function save() {
    setBusy(true);
    try {
      const d = await apiFetch<NotificationSettingsDto>('/notifications/settings', {
        method: 'PUT',
        body: JSON.stringify({ categories: Object.entries(draft).map(([category, enabled]) => ({ category, enabled })) }),
      });
      setData(d);
      setDraft(Object.fromEntries(d.categories.map((c) => [c.category, c.enabled])));
      toast(t('notify.prefsSaved'), 'success');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="surface-card rise-in mt-6 rounded-3xl p-5 md:p-7" aria-labelledby="notify-prefs">
      <h2 id="notify-prefs" className="section-dot font-display text-[21px] font-bold text-on-surface">{t('notify.prefsTitle')}</h2>
      <p className="mt-1 max-w-[620px] text-[14px] text-on-surface-variant">{t('notify.prefsText')}</p>
      <ul className="mt-5 grid gap-3 md:grid-cols-2">
        {data.categories.map((c) => {
          const on = draft[c.category];
          return (
            <li key={c.category}>
              <label className={`pref-switch flex items-center gap-4 rounded-2xl p-4 ${c.required ? 'cursor-default' : 'cursor-pointer'} ${on ? 'is-on' : ''}`}>
                <span className={`notice-ic flex h-11 w-11 shrink-0 items-center justify-center rounded-xl cat-${c.category.toLowerCase()}`}>
                  <Icon name={CATEGORY_ICON[c.category]} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 text-[15px] font-bold text-on-surface">
                    {t(`notify.cat.${c.category}` as TKey)}
                    {c.required && <span className="rounded-full bg-surface-container px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.06em] text-on-surface-variant">{t('notify.required')}</span>}
                  </span>
                  <span className="block text-[13px] text-on-surface-variant">{t(`notify.catText.${c.category}` as TKey)}</span>
                </span>
                <input
                  type="checkbox"
                  role="switch"
                  className="sr-only"
                  checked={on}
                  disabled={c.required || busy}
                  onChange={(e) => setDraft({ ...draft, [c.category]: e.target.checked })}
                  aria-label={t(`notify.cat.${c.category}` as TKey)}
                />
                <span className={`switch-track ${on ? 'is-on' : ''} ${c.required ? 'opacity-60' : ''}`} aria-hidden="true">
                  <span className="switch-thumb" />
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 flex gap-2 rounded-2xl bg-surface-container px-4 py-3 text-[13px] text-on-surface-variant">
        <Icon name="info" className="!text-[18px]" /> {t('notify.prefsNote')}
      </p>
      <div className="mt-5 flex justify-end gap-2">
        <button
          type="button"
          disabled={!dirty || busy}
          onClick={() => setDraft(Object.fromEntries(data.categories.map((c) => [c.category, c.enabled])))}
          className="ghost-btn h-11 rounded-xl px-5 text-label-lg disabled:opacity-50"
        >
          {t('common.cancel')}
        </button>
        <button type="button" disabled={!dirty || busy} onClick={save} className="btn-press inline-flex h-11 items-center gap-2 rounded-xl bg-brand-blue px-5 text-label-lg text-on-brand-blue disabled:opacity-50">
          <Icon name={busy ? 'progress_activity' : 'check'} className={`!text-[18px] ${busy ? 'animate-spin' : ''}`} /> {t('me.saveChanges')}
        </button>
      </div>
    </section>
  );
}
