'use client';

import { ORDER_STATUSES, type AttentionItemDto, type OrderRegistryRowDto, type OrdersBoardDto, type OrderStatus, type PagedDto, type PaymentMethod } from '@bossone/shared';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Icon } from '../../icons';
import { useDebounced } from '../../pager';
import { fmtDateTime, fmtMoney, fmtNumber, qs, useOwnerQuery } from '../data';
import { useOwnerT } from '../i18n';
import { ExportButton, NotConfigured } from '../kit';
import { OrderDrawer } from '../order-drawer';
import { DataState, FilterSelect, OwnerPage, PageNav, Panel, Pill, PillTabs, SearchBox, StatCard, StatusPill, type Tone } from '../ui';

type Tab = 'all' | 'online' | 'cod' | 'issues';

const ATTENTION: Record<AttentionItemDto['kind'], { tone: Tone; icon: string }> = {
  PAYMENT_PENDING: { tone: 'gold', icon: 'schedule' },
  PAYMENT_FAILED: { tone: 'red', icon: 'error' },
  INSPECTION_ISSUE: { tone: 'red', icon: 'fact_check' },
  COD_SHORT: { tone: 'gold', icon: 'payments' },
  CANCELLATION_REQUEST: { tone: 'violet', icon: 'cancel' },
  STUCK: { tone: 'navy', icon: 'hourglass_top' },
};

/** Orders & Payments: pipeline, items needing attention and the order registry (read-only). */
export function OwnerOrders() {
  const { t, tx, locale } = useOwnerT();
  const params = useSearchParams();
  const [tab, setTab] = useState<Tab>('all');
  const [q, setQ] = useState(params.get('q') ?? '');
  const [status, setStatus] = useState<OrderStatus | ''>((params.get('status') as OrderStatus) ?? '');
  const [payment, setPayment] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(params.get('order'));
  const search = useDebounced(q, 300);
  const board = useOwnerQuery<OrdersBoardDto>('/owner/order-desk/board', { refreshMs: 60_000 });
  const method: PaymentMethod | '' = tab === 'online' ? 'ONLINE_CARD' : tab === 'cod' ? 'CASH_ON_DELIVERY' : '';
  const filter = { q: search, status, method, payment, issues: tab === 'issues' || undefined, from, to };
  const list = useOwnerQuery<PagedDto<OrderRegistryRowDto>>(`/owner/order-desk/registry${qs({ ...filter, page })}`);
  const b = board.data;
  const go = (fn: () => void) => {
    fn();
    setPage(1);
  };

  return (
    <OwnerPage
      eyebrow={t('desk.eyebrow')}
      title={t('desk.title')}
      intro={t('desk.intro')}
      actions={
        <>
          <ExportButton path={`/owner/order-desk/export${qs(filter)}`} fileName="bossone-orders.csv" label={t('desk.export')} />
          <Link href="/owner/operations" className="owner-btn-primary btn-press inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-[14px] font-semibold">
            <Icon name="trending_up" className="!text-[18px]" /> {t('desk.toFinance')}
          </Link>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-5">
        <StatCard loading={!b} icon="shopping_bag" tone="blue" label={t('desk.totalOrders')} value={fmtNumber(b?.totals.orders, locale)} note={b && t('desk.monthNote', { value: fmtMoney(b.totals.thisMonthValue, locale), n: b.totals.thisMonthOrders })} />
        <StatCard loading={!b} icon="inventory" tone="violet" label={t('desk.preparing')} value={fmtNumber(b?.totals.preparing, locale)} note={t('desk.preparingNote')} href="/owner/preparation" />
        <StatCard loading={!b} icon="credit_card" tone="gold" label={t('desk.onlinePending')} value={fmtNumber(b?.totals.onlinePending, locale)} note={t('desk.onlinePendingNote')} />
        <StatCard loading={!b} icon="payments" tone="green" label={t('desk.codAwaiting')} value={fmtNumber(b?.totals.codAwaiting, locale)} note={b && `LKR ${fmtMoney(b.totals.codAwaitingValue, locale)}`} />
        <StatCard loading={!b} icon="error" tone="red" label={t('desk.issues')} value={fmtNumber(b?.totals.inspectionIssues, locale)} note={t('desk.issuesNote')} />
      </div>

      <Panel title={t('desk.pipeline')} icon="local_shipping" action={status ? <button type="button" className="text-[13px] font-semibold text-brand-blue" onClick={() => go(() => setStatus(''))}>{t('common.clear')}</button> : undefined}>
        <div className="owner-scroll flex gap-2.5 overflow-x-auto pb-1">
          {(b?.pipeline ?? ORDER_STATUSES.map((s) => ({ status: s, count: 0 }))).map((p, i) => (
            <button key={p.status} type="button" onClick={() => go(() => setStatus(status === p.status ? '' : p.status))} aria-pressed={status === p.status} className={`owner-step ${status === p.status ? 'is-on' : ''} ${p.status === 'CANCELLED' ? 'is-alert' : ''}`}>
              <span className="flex items-center justify-between text-[11px] font-bold uppercase tracking-[0.08em] text-on-surface-variant">
                {p.status === 'CANCELLED' ? t('desk.closed') : t('desk.step', { n: i + 1 })}
                <span className="rounded-full bg-brand-blue/10 px-2 py-0.5 text-[11px] font-bold text-brand-blue tabular dark:bg-white/10 dark:text-[#9cc2ff]">{b ? p.count : '·'}</span>
              </span>
              <span className="text-[14.5px] font-bold text-on-surface">{tx(`status.${p.status}`, p.status)}</span>
              <span className="text-[12px] text-on-surface-variant">{tx(`desk.stepNote_${p.status}`, '')}</span>
            </button>
          ))}
        </div>
      </Panel>

      <Panel
        title={t('desk.attention')}
        icon="notifications_active"
        action={b && (b.stuckAfterHours ? <Pill tone="blue">{t('desk.stuckRule', { h: b.stuckAfterHours })}</Pill> : <NotConfigured href="/owner/settings?tab=targets" label={t('desk.stuckNotSet')} />)}
      >
        <DataState query={board} isEmpty={(d) => d.attention.length === 0} emptyText={t('desk.attentionEmpty')} emptyIcon="check_circle" rows={2}>
          {(d) => (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {d.attention.slice(0, 8).map((a, i) => (
                <button key={`${a.kind}${a.orderId}${i}`} type="button" onClick={() => setOpen(a.orderId)} className="owner-alert-card rise-in text-left" style={{ animationDelay: `${i * 40}ms` }}>
                  <div className="flex items-center justify-between gap-2">
                    <Pill tone={ATTENTION[a.kind].tone}>
                      <Icon name={ATTENTION[a.kind].icon} className="!text-[13px]" /> {tx(`desk.kind_${a.kind}`, a.kind)}
                    </Pill>
                    <span className="text-[11.5px] text-on-surface-variant">{fmtDateTime(a.since, locale)}</span>
                  </div>
                  <p className="font-display text-[15px] font-bold text-on-surface">{a.number}</p>
                  <p className="text-[13px] text-on-surface-variant">
                    {a.customer} · {a.branch}
                  </p>
                  <p className="text-[13px] font-semibold text-on-surface">{a.detail}</p>
                  {a.amount && <p className="text-[12.5px] text-brand-blue">LKR {fmtMoney(a.amount, locale)}</p>}
                  <span className="mt-auto inline-flex items-center gap-1 pt-1 text-[12.5px] font-semibold text-brand-blue">
                    {t('desk.openOrder')} <Icon name="arrow_forward" className="!text-[15px]" />
                  </span>
                </button>
              ))}
            </div>
          )}
        </DataState>
      </Panel>

      <Panel bodyClass="p-0">
        <div className="space-y-3 border-b border-border/70 p-4">
          <PillTabs
            value={tab}
            onChange={(v) => go(() => setTab(v))}
            label={t('desk.registryTabs')}
            items={[
              { value: 'all', label: t('desk.tabAll'), icon: 'grid_view', count: b?.totals.orders },
              { value: 'online', label: t('desk.tabOnline'), icon: 'credit_card' },
              { value: 'cod', label: t('desk.tabCod'), icon: 'payments' },
              { value: 'issues', label: t('desk.tabIssues'), icon: 'error', count: b?.totals.inspectionIssues },
            ]}
          />
          <div className="flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center">
            <SearchBox value={q} onChange={(v) => go(() => setQ(v))} placeholder={t('desk.search')} className="lg:max-w-xs lg:flex-1" />
            <FilterSelect value={status} onChange={(v) => go(() => setStatus(v as OrderStatus | ''))} label={t('desk.status')} options={[{ value: '', label: t('desk.allStatus') }, ...ORDER_STATUSES.map((s) => ({ value: s, label: tx(`status.${s}`, s) }))]} />
            <FilterSelect value={payment} onChange={(v) => go(() => setPayment(v))} label={t('desk.paymentStatus')} options={[{ value: '', label: t('desk.allPayment') }, ...['PAID', 'PENDING', 'FAILED', 'REFUNDED'].map((s) => ({ value: s, label: tx(`status.${s}`, s) }))]} />
            <span className="flex items-center gap-1.5">
              <input type="date" value={from} max={to || undefined} onChange={(e) => go(() => setFrom(e.target.value))} aria-label={t('period.from')} className="field-well h-11 rounded-xl px-3 text-[13px] text-on-surface" />
              <span className="text-on-surface-variant">→</span>
              <input type="date" value={to} min={from || undefined} onChange={(e) => go(() => setTo(e.target.value))} aria-label={t('period.to')} className="field-well h-11 rounded-xl px-3 text-[13px] text-on-surface" />
            </span>
          </div>
        </div>
        <DataState query={list} isEmpty={(d) => d.items.length === 0} emptyText={t('desk.empty')} emptyIcon="receipt_long" rows={6}>
          {(d) => (
            <>
              <div className="owner-scroll overflow-x-auto">
                <table className="owner-table min-w-[940px]">
                  <thead>
                    <tr>
                      <th>{t('desk.colOrder')}</th>
                      <th>{t('desk.colCustomer')}</th>
                      <th>{t('desk.colBranch')}</th>
                      <th>{t('desk.colStatus')}</th>
                      <th>{t('desk.colPayment')}</th>
                      <th className="text-right">{t('desk.colUnits')}</th>
                      <th className="text-right">{t('desk.colTotal')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.items.map((o) => (
                      <tr key={o.id} className={`owner-row ${open === o.id ? 'is-on' : ''}`} onClick={() => setOpen(o.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setOpen(o.id)}>
                        <td>
                          <p className="flex items-center gap-1.5 font-semibold text-brand-blue">
                            {o.number} {o.issue && <Icon name="error" className="!text-[15px] text-error" />}
                          </p>
                          <p className="text-[12px] text-on-surface-variant">{fmtDateTime(o.placedAt, locale)}</p>
                        </td>
                        <td className="font-semibold text-on-surface">{o.customer}</td>
                        <td>
                          <p className="text-on-surface">{o.branch}</p>
                          <p className="text-[12px] text-on-surface-variant">{o.province}</p>
                        </td>
                        <td>
                          <StatusPill status={o.status} />
                          {o.deliverer && <p className="mt-1 text-[12px] text-on-surface-variant">{o.deliverer}</p>}
                        </td>
                        <td>
                          <p className="text-[13px] font-semibold text-on-surface">{t(o.paymentMethod === 'ONLINE_CARD' ? 'desk.online' : 'desk.cod')}</p>
                          <StatusPill status={o.paymentStatus} />
                        </td>
                        <td className="text-right tabular">{fmtNumber(o.units, locale)}</td>
                        <td className="text-right font-semibold tabular text-on-surface">LKR {fmtMoney(o.total, locale)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="border-t border-border/70 px-4 py-3">
                <PageNav page={d.page} pageSize={d.pageSize} total={d.total} onPage={setPage} />
              </div>
            </>
          )}
        </DataState>
      </Panel>

      <p className="flex items-start gap-2 text-[12.5px] text-on-surface-variant">
        <Icon name="verified_user" className="mt-0.5 !text-[16px] text-brand-blue" /> {t('desk.policy')}
      </p>
      <OrderDrawer orderId={open} onClose={() => setOpen(null)} />
    </OwnerPage>
  );
}
