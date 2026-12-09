'use client';
/* eslint-disable @next/next/no-img-element */
import {
  formatLkr,
  ORDER_RANGES,
  type OrderGroup,
  type OrderHistoryDto,
  type OrderHistoryItemDto,
  type OrderRange,
  type OrderStatus,
  type ReorderResultDto,
} from '@bossone/shared';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '@/i18n/provider';
import type { TKey } from '@/i18n/translate';
import { apiFetch } from '@/lib/api';
import { PageSkeleton } from '../customer-gate';
import { formatDateTime, PaymentPill, PAYMENT_METHOD_KEY, StatusPill } from '../orders/order-bits';
import { Pager, useDebounced } from '../pager';
import { useShop } from '../shop-context';
import { Icon, Modal } from '../ui';
import { CompactSearch } from '../compact-search';

const PAGE_SIZE = 5;

const TABS: { value: OrderGroup; key: TKey }[] = [
  { value: 'all', key: 'history.tabAll' },
  { value: 'active', key: 'history.tabActive' },
  { value: 'completed', key: 'history.tabCompleted' },
  { value: 'cancelled', key: 'history.tabCancelled' },
];

const RANGE_KEY: Record<OrderRange, TKey> = {
  '30d': 'history.range30',
  '90d': 'history.range90',
  '365d': 'history.range365',
  all: 'history.rangeAll',
};

const STATUS_ICON: Record<OrderStatus, string> = {
  PLACED: 'receipt_long',
  PICKED: 'inventory_2',
  QC_PASSED: 'fact_check',
  OUT_FOR_DELIVERY: 'local_shipping',
  DELIVERED: 'check_circle',
  CANCELLED: 'cancel',
};

const isGroup = (v: string | null): v is OrderGroup => v === 'all' || v === 'active' || v === 'completed' || v === 'cancelled';
const isRange = (v: string | null): v is OrderRange => !!v && (ORDER_RANGES as readonly string[]).includes(v);

/**
 * My Orders (design H07): tab counts, search, branch and timeframe filters, and one card per order
 * with its products, chat, tracking, cancel and "reorder all". Filters live in the address bar,
 * so Back from an order returns to the same list.
 */
export function OrdersView({ initial = null }: { initial?: OrderHistoryDto | null } = {}) {
  const { t, locale } = useT();
  const pathname = usePathname();
  const params = useSearchParams();
  // Keep explicit links (including ?tab=all) intact, but make a normal Orders visit useful first.
  const group: OrderGroup = isGroup(params.get('tab')) ? (params.get('tab') as OrderGroup) : 'active';
  const range: OrderRange = isRange(params.get('range')) ? (params.get('range') as OrderRange) : 'all';
  const branch = params.get('branch') ?? '';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const [search, setSearch] = useState(params.get('q') ?? '');
  const q = useDebounced(search.trim(), 400);

  const [data, setData] = useState<OrderHistoryDto | null>(initial);
  const [loading, setLoading] = useState(!initial);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const request = useRef(0);

  const setParams = useCallback(
    (next: Record<string, string | null>) => {
      // Start from the address as it is right now, so quick successive changes all count.
      const p = new URLSearchParams(window.location.search);
      for (const [k, v] of Object.entries(next)) {
        if (v === null || v === '' || (k === 'range' && v === 'all') || (k === 'page' && v === '1')) p.delete(k);
        else p.set(k, v);
      }
      const qs = p.toString();
      // Updates the address bar without a server round trip; useSearchParams follows it.
      window.history.replaceState(null, '', qs ? `${pathname}?${qs}` : pathname);
    },
    [pathname],
  );

  // Typing in the search box goes to the address bar once the user pauses. Runs only when the typed
  // text settles, so other filter changes cannot bring back an old search.
  const lastQ = useRef(q);
  useEffect(() => {
    if (lastQ.current === q) return;
    lastQ.current = q;
    if ((new URLSearchParams(window.location.search).get('q') ?? '') !== q) setParams({ q: q || null, page: null });
  }, [q, setParams]);

  const query = useMemo(() => {
    const p = new URLSearchParams({ group, range, page: String(page), pageSize: String(PAGE_SIZE) });
    if (params.get('q')) p.set('q', params.get('q') as string);
    if (branch) p.set('branch', branch);
    return p.toString();
  }, [group, range, page, branch, params]);

  useEffect(() => {
    const id = ++request.current;
    setLoading(true);
    apiFetch<OrderHistoryDto>(`/orders/history?${query}`)
      .then((d) => {
        if (id !== request.current) return; // a newer request is on its way
        setData(d);
        setError(null);
      })
      .catch((e: Error) => id === request.current && setError(e.message))
      .finally(() => id === request.current && setLoading(false));
  }, [query, reload]);

  if (!data) {
    if (error) return <LoadFailed message={error} onRetry={() => setReload((n) => n + 1)} />;
    return <PageSkeleton rows={4} />;
  }

  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
  const branchName = data.branches.find((b) => b.id === branch)?.label;
  const returnTo = `${pathname}${params.toString() ? `?${params.toString()}` : ''}`;
  const activeQ = params.get('q') ?? '';
  const filtersOn = !!branch || range !== 'all' || !!activeQ;
  const from = data.total === 0 ? 0 : (data.page - 1) * data.pageSize + 1;
  const to = Math.min(data.total, data.page * data.pageSize);

  return (
    <div className="mx-auto max-w-[1180px] px-4 pb-12 pt-4 md:px-6 md:pt-7">
      <header className="flex items-center justify-between gap-3">
        <h1 className="page-title">{t('history.title')}</h1>
      </header>

      {/* Filters */}
      <section className="mt-3 border-b border-border pb-3" aria-label={t('history.filters')}>
        <div className="flex flex-wrap items-center gap-2">
          <label className="field-well relative flex h-10 min-w-[132px] max-w-[180px] flex-1 items-center gap-2 rounded-xl pl-3 pr-7">
            <span className="sr-only">{t('history.filters')}</span><select value={group} onChange={(e) => setParams({ tab: e.target.value, page: null })} className="h-full min-w-0 flex-1 appearance-none bg-transparent text-label-sm text-on-surface outline-none">{TABS.map((tab) => <option key={tab.value} value={tab.value}>{t(tab.key)} ({data.counts[tab.value]})</option>)}</select><Icon name="expand_more" className="pointer-events-none absolute right-2 !text-[18px]" />
          </label>
          <CompactSearch value={search} onChange={setSearch} label={t('history.searchLabel')} placeholder={t('history.searchPlaceholder')} closeLabel={t('common.close')} clearLabel={t('common.clear')} />
          <div className="hidden items-center gap-2 sm:flex">
            <SelectWell icon="storefront" label={t('history.branchLabel')} value={branch} onChange={(v) => setParams({ branch: v || null, page: null })}>
              <option value="">{t('history.allBranches')}</option>
              {data.branches.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
            </SelectWell>
            <SelectWell icon="calendar_month" label={t('history.rangeLabel')} value={range} onChange={(v) => setParams({ range: v, page: null })}>
              {ORDER_RANGES.map((r) => <option key={r} value={r}>{t(RANGE_KEY[r])}</option>)}
            </SelectWell>
          </div>
          <details className="relative sm:hidden">
            <summary aria-label={t('history.filters')} className={`hdr-btn flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-xl ${branch || range !== 'all' ? 'border border-brand-blue bg-brand-blue-soft text-brand-blue' : 'text-on-surface-variant'}`}><Icon name="filter_list" /></summary>
            <div className="absolute right-0 top-12 z-30 grid min-w-[230px] gap-2 rounded-2xl border border-border bg-surface-container-lowest p-3 shadow-card">
              <SelectWell icon="storefront" label={t('history.branchLabel')} value={branch} onChange={(v) => setParams({ branch: v || null, page: null })}><option value="">{t('history.allBranches')}</option>{data.branches.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}</SelectWell>
              <SelectWell icon="calendar_month" label={t('history.rangeLabel')} value={range} onChange={(v) => setParams({ range: v, page: null })}>{ORDER_RANGES.map((r) => <option key={r} value={r}>{t(RANGE_KEY[r])}</option>)}</SelectWell>
            </div>
          </details>
        </div>
        {filtersOn && (
          <div className="mt-3 flex flex-wrap items-center gap-2 px-1 text-[13px]">
            <span className="font-semibold text-on-surface-variant">{t('history.activeFilters')}</span>
            {activeQ && (
              <FilterChip
                label={t('history.chipSearch', { q: activeQ })}
                onRemove={() => {
                  setSearch('');
                  setParams({ q: null, page: null });
                }}
              />
            )}
            {branchName && <FilterChip label={t('history.chipBranch', { name: branchName })} onRemove={() => setParams({ branch: null, page: null })} />}
            {range !== 'all' && <FilterChip label={t('history.chipRange', { name: t(RANGE_KEY[range]) })} onRemove={() => setParams({ range: null, page: null })} />}
            <button
              onClick={() => {
                setSearch('');
                setParams({ branch: null, range: null, q: null, page: null });
              }}
              className="font-semibold text-brand-blue underline-offset-4 hover:underline"
            >
              {t('history.resetFilters')}
            </button>
          </div>
        )}
      </section>

      {error && (
        <p role="alert" className="mt-4 flex items-center gap-2 rounded-xl bg-error-container px-4 py-3 text-body-md text-on-error-container">
          <Icon name="error" /> {error}
          <button onClick={() => setReload((n) => n + 1)} className="ml-auto font-semibold underline">
            {t('common.retry')}
          </button>
        </p>
      )}

      {/* Orders */}
      <div className={`mt-6 grid gap-5 transition-opacity duration-200 ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
        {data.items.length === 0 ? (
          <div className="surface-card flex flex-col items-center rounded-3xl px-6 py-14 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-blue-soft text-brand-blue">
              <Icon name={data.counts.all === 0 && !filtersOn ? 'shopping_bag' : 'search_off'} className="!text-[28px]" />
            </span>
            <p className="mt-4 text-title-lg text-on-surface">{data.counts.all === 0 && !filtersOn ? t('orders.emptyTitle') : t('history.emptyFiltered')}</p>
            <p className="mt-1 max-w-sm text-body-md text-on-surface-variant">{data.counts.all === 0 && !filtersOn ? t('orders.emptyText') : t('history.emptyFilteredText')}</p>
            <Link href="/products" className="btn-press mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-brand-blue px-5 text-label-lg text-on-brand-blue">
              <Icon name="storefront" className="!text-[18px]" /> {t('nav.shopAll')}
            </Link>
          </div>
        ) : (
          data.items.map((o, i) => <OrderCard key={o.id} order={o} index={i} locale={locale} returnTo={returnTo} onChanged={() => setReload((n) => n + 1)} />)
        )}
      </div>

      {/* Footer: count + pages */}
      {data.total > 0 && (
        <div className="surface-card mt-6 flex flex-col items-center gap-4 rounded-2xl px-5 py-4 md:flex-row md:justify-between">
          <p className="text-[14px] text-on-surface-variant">{t('history.showing', { from, to, total: data.total })}</p>
          <Pager
            page={data.page}
            pages={pages}
            onPage={(p) => {
              setParams({ page: String(p) });
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
          <p className="text-[13.5px] text-on-surface-variant">
            {t('history.questions')}{' '}
            <Link href="/help-desk" className="font-semibold text-brand-blue hover:underline">
              {t('nav.customerHelp')}
            </Link>
          </p>
        </div>
      )}
    </div>
  );
}

/* ---------------- One order ---------------- */

function OrderCard({ order: o, index, locale, returnTo, onChanged }: { order: OrderHistoryItemDto; index: number; locale: string; returnTo: string; onChanged: () => void }) {
  const { t } = useT();
  const { reloadCart, toast, openDrawer } = useShop();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<'reorder' | 'cancel' | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [reason, setReason] = useState('');
  const active = o.status !== 'DELIVERED' && o.status !== 'CANCELLED';
  const thumbs = o.lines.slice(0, 3);
  const extra = o.lines.length - thumbs.length;

  async function reorder() {
    setBusy('reorder');
    try {
      const r = await apiFetch<ReorderResultDto>(`/orders/${o.id}/reorder`, { method: 'POST' });
      await reloadCart();
      if (r.added === 0) toast(t('history.reorderNone'), 'error');
      else if (r.skipped.length) toast(t('history.reorderPartial', { count: r.added, names: r.skipped.map((s) => s.name).join(', ') }));
      else toast(t('history.reordered', { count: r.added }), 'success');
      if (r.added > 0) openDrawer('cart');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(null);
    }
  }

  async function cancel() {
    setBusy('cancel');
    try {
      await apiFetch(`/orders/${o.id}/cancellation-request`, { method: 'POST', body: JSON.stringify({ reason: reason.trim() }) });
      toast(t('orders.cancelRequested'), 'success');
      setConfirmCancel(false);
      onChanged();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(null);
    }
  }

  function copyNumber() {
    void navigator.clipboard?.writeText(o.number).then(() => toast(t('orders.numberCopied'), 'success'));
  }

  return (
    <article className="order-card rise-in overflow-hidden rounded-3xl" style={{ animationDelay: `${index * 60}ms` }}>
      {/* Head */}
      <div className="order-head flex flex-col gap-4 px-5 py-4 md:flex-row md:items-center md:justify-between md:px-6">
        <div className="flex min-w-0 items-center gap-3.5">
          <span className={`order-ic flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${o.status === 'CANCELLED' ? 'is-off' : o.status === 'DELIVERED' ? 'is-done' : ''}`}>
            <Icon name={STATUS_ICON[o.status]} className="!text-[24px]" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="font-display text-[21px] font-bold tracking-[-0.02em] text-on-surface tabular">#{o.number}</h2>
              <button onClick={copyNumber} className="rounded-lg p-1 text-on-surface-variant hover:bg-surface-container hover:text-brand-blue" aria-label={t('orders.copyNumber')}>
                <Icon name="content_copy" className="!text-[16px]" />
              </button>
            </div>
            <p className="flex flex-wrap items-center gap-x-2 text-[13.5px] text-on-surface-variant">
              <span className="inline-flex items-center gap-1">
                <Icon name="schedule" className="!text-[14px]" /> {t('history.placed', { date: formatDateTime(o.placedAt, locale) })}
              </span>
              {o.deliveredAt && <span>· {t('history.deliveredOn', { date: formatDateTime(o.deliveredAt, locale) })}</span>}
              {o.cancelledAt && <span>· {t('history.cancelledOn', { date: formatDateTime(o.cancelledAt, locale) })}</span>}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill status={o.status} />
          <PaymentPill status={o.paymentStatus} method={o.paymentMethod} />
          <span className="hidden text-[12.5px] text-on-surface-variant sm:inline">{t(PAYMENT_METHOD_KEY[o.paymentMethod])}</span>
        </div>
        <div className="md:text-right">
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-on-surface-variant">{t('history.orderTotal')}</p>
          <p className="font-display text-[26px] font-extrabold tracking-[-0.03em] text-on-surface tabular">{formatLkr(o.total)}</p>
        </div>
      </div>

      {/* Body */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 px-5 py-5 md:px-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_auto] lg:items-center">
        <div className="flex gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-blue-soft text-brand-blue">
            <Icon name="location_on" className="!text-[18px]" />
          </span>
          <div className="min-w-0">
            <p className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-on-surface-variant">{t('history.destination')}</p>
            <p className="text-[15px] font-semibold text-on-surface">{o.address.label}</p>
            <p className="text-[14px] text-on-surface-variant">
              {t('history.attn', { name: o.address.recipientName })} · {o.address.line1}, {o.address.city}
            </p>
          </div>
        </div>

        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-on-surface-variant">
            {t('history.inThisOrder')}
            <span className="rounded-full bg-brand-blue-soft px-2 py-0.5 normal-case tracking-normal text-brand-blue">
              {t('history.productsUnits', { products: o.itemCount, units: o.unitCount })}
            </span>
          </p>
          <div className="mt-2 flex items-center gap-2">
            {thumbs.map((l) => (
              <span key={l.id} className="thumb relative h-14 w-14 shrink-0 overflow-hidden rounded-xl" title={l.productName}>
                {l.imageUrl ? <img src={l.imageUrl} alt="" className="h-full w-full object-cover" loading="lazy" /> : <Icon name="image" className="m-auto text-outline" />}
                <span className="absolute bottom-0.5 right-0.5 rounded-md bg-surface-container-lowest/95 px-1 text-[10.5px] font-bold text-on-surface">{l.quantity}×</span>
              </span>
            ))}
            {extra > 0 && (
              <button onClick={() => setOpen(true)} className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl bg-brand-blue-soft text-[13px] font-bold text-brand-blue">
                +{extra}
              </button>
            )}
            <p className="ml-1 line-clamp-2 min-w-0 text-[13px] text-on-surface-variant">{o.lines.map((l) => l.productName).join(', ')}</p>
          </div>
        </div>

        <div className="grid min-w-[220px] gap-2">
          {active ? (
            <Link href={{ pathname: `/orders/${o.id}`, query: { returnTo } }} className="btn-press inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-blue px-4 text-label-lg text-on-brand-blue">
              <Icon name="my_location" className="!text-[18px]" /> {t('history.track')}
            </Link>
          ) : (
            <button
              onClick={reorder}
              disabled={busy !== null}
              className="btn-press inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-blue px-4 text-label-lg text-on-brand-blue disabled:opacity-60"
            >
              <Icon name={busy === 'reorder' ? 'progress_activity' : 'replay'} className={`!text-[18px] ${busy === 'reorder' ? 'animate-spin' : ''}`} />
              {busy === 'reorder' ? t('history.reordering') : t('history.reorderAll')}
            </button>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Link href={`/support/orders?order=${o.id}`} className="ghost-btn relative inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-3 text-[13.5px] font-semibold">
              <Icon name="chat" className="!text-[17px]" /> {t('history.orderChat')}
              {o.unreadMessages > 0 && <span className="hdr-badge !-right-1.5 !-top-1.5 bg-brand-blue text-on-brand-blue">{o.unreadMessages}</span>}
            </Link>
            <button onClick={() => setOpen((x) => !x)} aria-expanded={open} className="ghost-btn inline-flex h-10 items-center justify-center gap-1 rounded-xl px-3 text-[13.5px] font-semibold">
              {t('history.items', { count: o.lines.length })}
              <Icon name="expand_more" className={`!text-[17px] transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>
          </div>
          <div className="flex items-center justify-between gap-2 px-1 text-[13px]">
            <Link href={{ pathname: `/orders/${o.id}`, query: { returnTo } }} className="font-semibold text-brand-blue hover:underline">
              {t('history.viewDetails')}
            </Link>
            {o.canRequestCancel && (
              <button onClick={() => setConfirmCancel(true)} className="inline-flex items-center gap-1 font-semibold text-error hover:underline">
                <Icon name="cancel" className="!text-[15px]" /> {t('orders.requestCancel')}
              </button>
            )}
            {o.cancelPending && (
              <Link href={{ pathname: `/orders/${o.id}`, query: { returnTo } }} className="inline-flex items-center gap-1 rounded-full bg-gold/20 px-2.5 py-1 text-[12px] font-semibold text-[#7a5500] dark:text-gold">
                <Icon name="hourglass_top" className="!text-[14px]" /> {t('history.cancelPending')}
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Items */}
      {open && (
        <div className="tab-fade border-t border-border/60 px-5 pb-5 pt-4 md:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-title-md text-on-surface">{t('orders.productsTitle')}</h3>
            <span className="inline-flex items-center gap-1 rounded-full bg-surface-container px-2.5 py-1 text-[12px] font-semibold text-on-surface-variant">
              <Icon name="lock" className="!text-[13px]" /> {t('orders.priceLocked')}
            </span>
          </div>
          <ul className="mt-3 divide-y divide-border/60">
            {o.lines.map((l) => (
              <li key={l.id} className="grid grid-cols-[56px_minmax(0,1fr)] gap-3 py-3 sm:grid-cols-[56px_minmax(0,1fr)_auto_auto_auto] sm:items-center sm:gap-5">
                <span className="thumb h-14 w-14 overflow-hidden rounded-xl">
                  {l.imageUrl ? <img src={l.imageUrl} alt="" className="h-full w-full object-cover" loading="lazy" /> : null}
                </span>
                <div className="min-w-0">
                  <p className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-on-surface-variant">{l.brandName}</p>
                  <p className="text-[15px] font-semibold text-on-surface">
                    {l.productId ? (
                      <Link href={`/products/${l.productId}`} className="hover:text-brand-blue">
                        {l.productName}
                      </Link>
                    ) : (
                      l.productName
                    )}
                  </p>
                  <p className="text-[13px] text-on-surface-variant">
                    {[l.packLabel ?? l.variantName, `SKU ${l.sku}`].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <p className="col-start-2 text-[13.5px] text-on-surface-variant sm:col-start-auto sm:text-right">
                  {t('history.unitPrice')}
                  <span className="block font-semibold text-on-surface tabular">{formatLkr(l.unitPrice)}</span>
                </p>
                <p className="col-start-2 sm:col-start-auto">
                  <span className="inline-flex rounded-xl bg-brand-blue-soft px-3 py-1.5 text-[13.5px] font-semibold text-brand-blue tabular">
                    {t('history.qty', { count: l.quantity })}
                  </span>
                </p>
                <p className="col-start-2 text-[13.5px] text-on-surface-variant sm:col-start-auto sm:text-right">
                  {t('history.lineTotal')}
                  <span className="block text-[16px] font-bold text-brand-blue tabular">{formatLkr(l.lineTotal)}</span>
                </p>
              </li>
            ))}
          </ul>
          {active && !o.canRequestCancel && !o.cancelPending && (
            <p className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-brand-blue-soft/70 px-4 py-3 text-[13.5px] text-on-surface">
              <Icon name="info" className="!text-[17px] text-brand-blue" />
              {o.status === 'OUT_FOR_DELIVERY' ? t('history.lockedTransit') : t('history.lockedPrep')}
              <Link href={`/support/orders?order=${o.id}`} className="ml-auto inline-flex items-center gap-1 font-semibold text-brand-blue hover:underline">
                {t('history.messageUs')} <Icon name="arrow_forward" className="!text-[15px]" />
              </Link>
            </p>
          )}
        </div>
      )}

      <Modal open={confirmCancel} title={t('orders.cancelRequestTitle')} onClose={() => busy === null && setConfirmCancel(false)}>
        <p className="text-body-md text-on-surface-variant">{t('orders.cancelRequestText')}</p>
        <label className="mt-4 block text-label-lg text-on-surface">
          {t('orders.cancelReason')} *
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={300}
            rows={3}
            className="field-well mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-[15px] text-on-surface outline-none"
          />
        </label>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button onClick={() => setConfirmCancel(false)} disabled={busy !== null} className="ghost-btn h-11 rounded-xl px-4 text-label-lg">
            {t('orders.keepOrder')}
          </button>
          <button onClick={cancel} disabled={busy !== null || reason.trim().length < 3} className="inline-flex h-11 items-center gap-2 rounded-xl bg-error px-4 text-label-lg text-on-error disabled:opacity-60">
            {busy === 'cancel' && <Icon name="progress_activity" className="!text-[18px] animate-spin" />}
            {t('orders.sendCancelRequest')}
          </button>
        </div>
      </Modal>
    </article>
  );
}

/* ---------------- Small pieces ---------------- */

export function SelectWell({ icon, label, value, onChange, children }: { icon: string; label: string; value: string; onChange: (v: string) => void; children: React.ReactNode }) {
  return (
    <label className="field-well relative flex h-11 min-w-0 items-center gap-2 rounded-xl pl-3.5 pr-9">
      <Icon name={icon} className="!text-[18px] text-on-surface-variant" />
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="h-full min-w-0 flex-1 appearance-none bg-transparent text-[14.5px] font-medium text-on-surface outline-none">
        {children}
      </select>
      <Icon name="expand_more" className="pointer-events-none absolute right-3 !text-[18px] text-on-surface-variant" />
    </label>
  );
}

export function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  const { t } = useT();
  return (
    <span className="chip-in inline-flex items-center gap-1 rounded-full bg-brand-blue-soft py-1 pl-3 pr-1.5 text-[13px] font-semibold text-brand-blue">
      {label}
      <button onClick={onRemove} className="rounded-full p-0.5 hover:bg-brand-blue/15" aria-label={t('common.remove')}>
        <Icon name="close" className="!text-[14px]" />
      </button>
    </span>
  );
}

export function LoadFailed({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useT();
  return (
    <div className="mx-auto max-w-lg px-4 py-16 text-center">
      <div className="surface-card rounded-3xl p-8">
        <Icon name="cloud_off" className="!text-[40px] text-outline" />
        <p className="mt-3 text-title-md text-on-surface">{message}</p>
        <button type="button" onClick={onRetry} className="btn-press mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-brand-blue px-5 text-label-lg text-on-brand-blue">
          <Icon name="refresh" className="!text-[18px]" /> {t('common.retry')}
        </button>
      </div>
    </div>
  );
}
