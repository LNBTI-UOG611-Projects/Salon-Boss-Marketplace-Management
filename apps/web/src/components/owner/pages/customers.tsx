'use client';

import type { CustomerDetailDto, CustomerDirectoryDto, CustomerSort, CustomerState } from '@bossone/shared';
import Link from 'next/link';
import { useState } from 'react';
import { Icon } from '../../icons';
import { useDebounced } from '../../pager';
import { fmtDate, fmtDateTime, fmtMoney, fmtNumber, qs, useOwnerAction, useOwnerQuery } from '../data';
import { useOwnerT } from '../i18n';
import { Avatar, ExportButton, toneFor } from '../kit';
import { OrderDrawer } from '../order-drawer';
import { Btn, DataState, FilterSelect, KeyValues, OwnerPage, PageNav, Panel, Pill, PillTabs, ReasonDialog, SearchBox, SlideOver, StatCard, StatusPill, useFlash } from '../ui';

/** Customers & Salons: salon accounts, their branches, purchasing and account status. */
export function OwnerCustomers() {
  const { t, locale } = useOwnerT();
  const [q, setQ] = useState('');
  const [state, setState] = useState<CustomerState | ''>('');
  const [multi, setMulti] = useState(false);
  const [sort, setSort] = useState<CustomerSort>('NEWEST');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const search = useDebounced(q, 300);
  const params = { q: search, state, multiBranch: multi || undefined, sort };
  const list = useOwnerQuery<CustomerDirectoryDto>(`/owner/customer-accounts${qs({ ...params, page })}`);
  const s = list.data?.summary;
  const reset = () => {
    setQ('');
    setState('');
    setMulti(false);
    setSort('NEWEST');
    setPage(1);
  };

  return (
    <OwnerPage
      eyebrow={t('cust.eyebrow')}
      title={t('cust.title')}
      intro={t('cust.intro')}
      actions={
        <>
          <ExportButton path={`/owner/customer-accounts/export${qs(params)}`} fileName="bossone-customers.csv" label={t('cust.export')} />
          <Link href="/owner/settings?tab=privacy" className="ghost-btn btn-press inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-[14px] font-semibold">
            <Icon name="shield" className="!text-[18px]" /> {t('cust.privacy')}
            {!!s?.privacyRequests && <span className="owner-count">{s.privacyRequests}</span>}
          </Link>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
        <StatCard loading={!s} icon="storefront" tone="blue" label={t('cust.total')} value={fmtNumber(s?.customers, locale)} note={t('cust.totalNote')} />
        <StatCard
          loading={!s}
          icon="check_circle"
          tone="green"
          label={t('cust.purchasing')}
          value={fmtNumber(s?.purchasing, locale)}
          note={s && t('cust.purchasingNote', { pct: s.customers ? Math.round((s.purchasing / s.customers) * 100) : 0 })}
        />
        <StatCard loading={!s} icon="trending_up" tone="violet" label={t('cust.new')} value={fmtNumber(s?.newThisMonth, locale)} note={s && t('cust.newNote', { last: s.newLastMonth })} />
        <StatCard loading={!s} icon="domain" tone="gold" label={t('cust.branches')} value={fmtNumber(s?.branches, locale)} note={s && (s.suspended ? t('cust.suspendedNote', { n: s.suspended }) : t('cust.branchesNote'))} />
      </div>

      <Panel bodyClass="p-0">
        <div className="flex flex-col gap-3 border-b border-border/70 p-4 lg:flex-row lg:items-center">
          <SearchBox value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder={t('cust.search')} className="lg:max-w-sm lg:flex-1" />
          <div className="flex flex-wrap items-center gap-2">
            <FilterSelect value={state} onChange={(v) => { setState(v as CustomerState | ''); setPage(1); }} label={t('cust.status')} options={[{ value: '', label: t('cust.allStatus') }, { value: 'ACTIVE', label: t('status.ACTIVE') }, { value: 'SUSPENDED', label: t('status.SUSPENDED') }]} />
            <button type="button" onClick={() => { setMulti(!multi); setPage(1); }} aria-pressed={multi} className={`owner-period ${multi ? 'is-on' : ''} !h-11 border border-border/70`}>
              <Icon name="domain" className="!text-[16px]" /> {t('cust.multiBranch')}
            </button>
            <FilterSelect value={sort} onChange={(v) => { setSort(v as CustomerSort); setPage(1); }} label={t('cust.sort')} options={[{ value: 'NEWEST', label: t('cust.sortNewest') }, { value: 'SPEND', label: t('cust.sortSpend') }, { value: 'ORDERS', label: t('cust.sortOrders') }, { value: 'NAME', label: t('cust.sortName') }]} />
            <button type="button" onClick={reset} className="hdr-btn inline-flex h-11 items-center gap-1.5 rounded-xl px-3 text-[13px] font-semibold text-on-surface-variant">
              <Icon name="refresh" className="!text-[16px]" /> {t('common.reset')}
            </button>
          </div>
        </div>
        <DataState query={list} isEmpty={(d) => d.items.length === 0} emptyText={t('cust.empty')} emptyIcon="storefront" rows={6}>
          {(d) => (
            <>
              <div className="owner-scroll overflow-x-auto">
                <table className="owner-table min-w-[900px]">
                  <thead>
                    <tr>
                      <th>{t('cust.colCustomer')}</th>
                      <th>{t('cust.colBusiness')}</th>
                      <th>{t('cust.colContact')}</th>
                      <th className="text-center">{t('cust.colBranches')}</th>
                      <th className="text-right">{t('cust.colOrders')}</th>
                      <th className="text-right">{t('cust.colSpend')}</th>
                      <th>{t('cust.colStatus')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.items.map((c) => (
                      <tr key={c.id} className={`owner-row ${open === c.id ? 'is-on' : ''}`} onClick={() => setOpen(c.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setOpen(c.id)}>
                        <td>
                          <div className="flex items-center gap-3">
                            <Avatar name={c.name} tone={toneFor(c.id)} />
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-brand-blue">{c.name ?? t('cust.noName')}</p>
                              <p className="text-[12px] text-on-surface-variant">{c.code}</p>
                            </div>
                          </div>
                        </td>
                        <td>
                          <p className="font-semibold text-on-surface">{c.businessName ?? '—'}</p>
                          <p className="text-[12px] text-on-surface-variant">{c.businessArea ?? ''}</p>
                        </td>
                        <td>
                          <p className="text-on-surface">{c.phone ?? '—'}</p>
                          <p className="max-w-[220px] truncate text-[12px] text-on-surface-variant">{c.email ?? ''}</p>
                        </td>
                        <td className="text-center">
                          <Pill tone={c.branches > 1 ? 'blue' : 'grey'}>
                            <Icon name="domain" className="!text-[13px]" /> {c.branches}
                          </Pill>
                        </td>
                        <td className="text-right tabular">{fmtNumber(c.orders, locale)}</td>
                        <td className="text-right font-semibold tabular text-on-surface">LKR {fmtMoney(c.spend, locale)}</td>
                        <td>
                          <StatusPill status={c.state} />
                        </td>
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

      <CustomerDrawer id={open} onClose={() => setOpen(null)} onChanged={() => list.reload()} />
    </OwnerPage>
  );
}

type Tab = 'overview' | 'branches' | 'orders' | 'audit';

function CustomerDrawer({ id, onClose, onChanged }: { id: string | null; onClose: () => void; onChanged: () => void }) {
  const { t, tx, locale } = useOwnerT();
  const q = useOwnerQuery<CustomerDetailDto>(id ? `/owner/customer-accounts/${id}` : null);
  const [tab, setTab] = useState<Tab>('overview');
  const [confirm, setConfirm] = useState(false);
  const [orderId, setOrderId] = useState<string | null>(null);
  const action = useOwnerAction();
  const { flash, node } = useFlash();
  const c = q.data && q.data.id === id ? q.data : null;
  const suspended = c?.state === 'SUSPENDED';

  return (
    <>
      <SlideOver
        open={!!id}
        onClose={() => {
          setTab('overview');
          onClose();
        }}
        wide
        icon="storefront"
        title={c?.name ?? t('common.loading')}
        subtitle={c ? `${c.code} · ${c.branches[0]?.tradeName ?? t('cust.noSalon')}` : undefined}
        badge={c && <StatusPill status={c.state} />}
        footer={
          c && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Btn kind={suspended ? 'soft' : 'danger'} icon={suspended ? 'lock_open' : 'block'} onClick={() => setConfirm(true)}>
                {suspended ? t('cust.reactivate') : t('cust.suspend')}
              </Btn>
              <Link href={`/owner/orders?q=${encodeURIComponent(c.name ?? '')}`} className="owner-btn-primary btn-press inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-[14px] font-semibold">
                <Icon name="receipt_long" className="!text-[18px]" /> {t('cust.allOrders')}
              </Link>
            </div>
          )
        }
      >
        <DataState query={{ ...q, data: c }} rows={6}>
          {(d) => (
            <div className="space-y-5">
              <PillTabs
                value={tab}
                onChange={setTab}
                label={t('cust.detailTabs')}
                items={[
                  { value: 'overview', label: t('cust.tabOverview'), icon: 'dashboard' },
                  { value: 'branches', label: t('cust.tabBranches'), count: d.branches.length, icon: 'domain' },
                  { value: 'orders', label: t('cust.tabOrders'), count: d.orders.length, icon: 'receipt_long' },
                  { value: 'audit', label: t('cust.tabAudit'), icon: 'history' },
                ]}
              />
              {tab === 'overview' && (
                <>
                  <section>
                    <div className="mb-2 flex items-center justify-between">
                      <p className="text-[12px] font-bold uppercase tracking-[0.08em] text-on-surface-variant">{t('cust.contactTitle')}</p>
                      <StatusPill status={d.verification} />
                    </div>
                    <KeyValues
                      rows={[
                        [<span key="p" className="flex items-center gap-2"><Icon name="call" className="!text-[16px]" /> {t('cust.phone')}</span>, <span key="pv" className="flex items-center gap-1.5">{d.phone ?? '—'} {d.phoneVerified && <Icon name="verified" className="!text-[16px] text-success" />}</span>],
                        [<span key="e" className="flex items-center gap-2"><Icon name="mail" className="!text-[16px]" /> {t('cust.email')}</span>, d.email ?? '—'],
                        [t('cust.joined'), fmtDate(d.joinedAt, locale)],
                        [t('cust.language'), d.preferredLanguage === 'si' ? 'සිංහල' : 'English'],
                        ...(d.suspendedAt ? ([[t('cust.suspendedAt'), fmtDateTime(d.suspendedAt, locale)]] as [string, string][]) : []),
                      ]}
                    />
                  </section>
                  <section>
                    <p className="mb-2 text-[12px] font-bold uppercase tracking-[0.08em] text-on-surface-variant">{t('cust.metricsTitle')}</p>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <Metric label={t('cust.completed')} value={t('cust.ordersN', { n: d.metrics.completedOrders })} note={d.metrics.openOrders ? t('cust.openN', { n: d.metrics.openOrders }) : undefined} />
                      <Metric label={t('cust.average')} value={`LKR ${fmtMoney(d.metrics.averageOrder, locale)}`} />
                      <Metric label={t('cust.spend')} value={`LKR ${fmtMoney(d.metrics.spend, locale)}`} note={d.metrics.level ? `${tx(`loyaltyLevels.${d.metrics.level}`, d.metrics.level)} · ${fmtNumber(d.metrics.points, locale)} pts` : `${fmtNumber(d.metrics.points, locale)} pts`} highlight />
                    </div>
                  </section>
                  <Branches d={d} />
                </>
              )}
              {tab === 'branches' && <Branches d={d} />}
              {tab === 'orders' && (
                <ul className="space-y-2">
                  {d.orders.length === 0 && <p className="py-6 text-center text-on-surface-variant">{t('cust.noOrders')}</p>}
                  {d.orders.map((o) => (
                    <li key={o.id}>
                      <button type="button" onClick={() => setOrderId(o.id)} className="owner-row flex w-full items-center justify-between gap-3 rounded-2xl bg-surface-container-low/70 px-4 py-3 text-left dark:bg-white/[0.03]">
                        <div className="min-w-0">
                          <p className="font-semibold text-brand-blue">{o.number}</p>
                          <p className="truncate text-[12px] text-on-surface-variant">
                            {fmtDate(o.placedAt, locale)} · {o.branch}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <StatusPill status={o.status} />
                          <b className="tabular text-on-surface">LKR {fmtMoney(o.total, locale)}</b>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {tab === 'audit' && (
                <ol className="owner-timeline">
                  {d.audit.length === 0 && <p className="py-6 text-center text-on-surface-variant">{t('cust.noAudit')}</p>}
                  {d.audit.map((a) => (
                    <li key={a.id}>
                      <p className="text-[13.5px] font-semibold text-on-surface">{tx(`auditActions.${a.action}`, a.action)}</p>
                      <p className="text-[12px] text-on-surface-variant">
                        {fmtDateTime(a.at, locale)} · {a.actor ?? t('cust.system')}
                      </p>
                      {a.reason && <p className="mt-0.5 text-[13px] italic text-on-surface-variant">“{a.reason}”</p>}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}
        </DataState>
      </SlideOver>
      <ReasonDialog
        open={confirm && !!c}
        title={suspended ? t('cust.reactivateTitle') : t('cust.suspendTitle')}
        text={suspended ? t('cust.reactivateText') : t('cust.suspendText')}
        confirmLabel={suspended ? t('cust.reactivate') : t('cust.suspend')}
        danger={!suspended}
        busy={action.busy}
        error={action.error}
        onClose={() => {
          setConfirm(false);
          action.setError(null);
        }}
        onConfirm={async (reason) => {
          const r = await action.send<CustomerDetailDto>(`/owner/customer-accounts/${c!.id}/suspension`, 'PUT', { suspended: !suspended, reason });
          if (r) {
            q.setData(r);
            setConfirm(false);
            onChanged();
            flash(suspended ? t('cust.reactivated') : t('cust.suspended'));
          }
        }}
      />
      <OrderDrawer orderId={orderId} onClose={() => setOrderId(null)} />
      {node}
    </>
  );
}

function Metric({ label, value, note, highlight }: { label: string; value: string; note?: string; highlight?: boolean }) {
  return (
    <div className={`owner-dept text-center ${highlight ? 'ring-1 ring-brand-blue/20' : ''}`}>
      <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-on-surface-variant">{label}</p>
      <p className={`mt-1 font-display text-[19px] font-bold ${highlight ? 'text-brand-blue' : 'text-on-surface'}`}>{value}</p>
      {note && <p className="text-[12px] text-on-surface-variant">{note}</p>}
    </div>
  );
}

function Branches({ d }: { d: CustomerDetailDto }) {
  const { t, locale } = useOwnerT();
  return (
    <section>
      <p className="mb-2 text-[12px] font-bold uppercase tracking-[0.08em] text-on-surface-variant">{t('cust.branchesTitle', { n: d.branches.length })}</p>
      {d.branches.length === 0 && <p className="py-4 text-center text-on-surface-variant">{t('cust.noSalon')}</p>}
      <ul className="space-y-2.5">
        {d.branches.map((b) => (
          <li key={b.id} className="owner-dept">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 font-semibold text-on-surface">
                  {b.tradeName}
                  {b.isMain && <Pill tone="gold">{t('cust.main')}</Pill>}
                  {b.branchTag && <span className="text-[12px] font-medium text-on-surface-variant">{b.branchTag}</span>}
                </p>
                <p className="mt-0.5 text-[13px] text-on-surface-variant">
                  {b.address} · {b.phone}
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-[12px] text-on-surface-variant">
                  <Icon name="local_shipping" className="!text-[15px]" /> {t('cust.lastDelivery')}: {b.lastDeliveryAt ? fmtDate(b.lastDeliveryAt, locale) : '—'}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="font-semibold text-brand-blue">{t('cust.ordersN', { n: b.orders })}</p>
                <StatusPill status={b.verification} className="mt-1" />
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
