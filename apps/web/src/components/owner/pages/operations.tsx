'use client';

import type { CodRowDto, FinanceIntelDto, PagedDto, QuantityRowDto } from '@bossone/shared';
import { useState } from 'react';
import { Icon } from '../../icons';
import { useDebounced } from '../../pager';
import { fmtDate, fmtMoney, fmtNumber, qs, useOwnerQuery } from '../data';
import { useOwnerT } from '../i18n';
import { DEFAULT_PERIOD, ExportButton, Kpi, PeriodBar, periodParams, TwoSeriesChart, type PeriodValue } from '../kit';
import { OrderDrawer } from '../order-drawer';
import { DataState, FilterSelect, OwnerPage, PageNav, Panel, Pill, ProgressBar, SearchBox, StatusPill, type Tone } from '../ui';

const COD_TONE: Record<CodRowDto['state'], Tone> = { COLLECTED: 'green', PARTIAL: 'gold', AWAITING: 'red', NOT_DUE: 'grey' };

/** Operations & Financial Intelligence: money received, cash with deliverers, refunds and quantities. */
export function OwnerOperations() {
  const { t, tx, locale } = useOwnerT();
  const [period, setPeriod] = useState<PeriodValue>(DEFAULT_PERIOD);
  const [state, setState] = useState<CodRowDto['state'] | ''>('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const search = useDebounced(q, 300);
  const p = periodParams(period);
  const data = useOwnerQuery<FinanceIntelDto>(`/owner/intelligence/finance${qs(p)}`);
  const qty = useOwnerQuery<QuantityRowDto[]>(`/owner/intelligence/finance/quantities${qs(p)}`);
  const cod = useOwnerQuery<PagedDto<CodRowDto>>(`/owner/intelligence/finance/cod${qs({ state, q: search, page })}`);
  const d = data.data;
  const k = d?.kpis;

  return (
    <OwnerPage
      eyebrow={t('ops.eyebrow')}
      title={t('ops.title')}
      intro={t('ops.intro')}
      actions={<ExportButton path={`/owner/intelligence/finance/export${qs(p)}`} fileName="bossone-operations-finance.csv" label={t('ops.export')} kind="primary" />}
    >
      <PeriodBar value={period} onChange={setPeriod} />

      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-5">
        <Kpi loading={!k} icon="credit_card" tone="blue" label={t('ops.online')} unit="LKR" value={fmtMoney(k?.onlineCollected, locale)} change={k?.onlineChange} note={k && t('ops.onlineNote', { n: k.onlineCollectedCount })} />
        <Kpi loading={!k} icon="payments" tone="green" label={t('ops.cod')} unit="LKR" value={fmtMoney(k?.codCollected, locale)} change={k?.codChange} note={k && t('ops.codNote', { n: k.codCollectedCount })} />
        <Kpi loading={!k} icon="local_shipping" tone="gold" label={t('ops.outstanding')} unit="LKR" value={fmtMoney(k?.codOutstanding, locale)} note={k && t('ops.outstandingNote', { n: k.codOutstandingOrders })} />
        <Kpi loading={!k} icon="replay" tone="red" label={t('ops.refunds')} unit="LKR" value={fmtMoney(k?.refunds, locale)} note={k && t('ops.refundsNote', { n: k.refundsCount })} />
        <Kpi loading={!k} icon="sell" tone="violet" label={t('ops.discounts')} unit="LKR" value={fmtMoney(k?.discounts, locale)} change={k?.discountsChange} inverse note={t('ops.discountsNote')} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Panel title={t('ops.moneyOverTime')} icon="insights" action={d && <span className="text-[12.5px] text-on-surface-variant">{fmtDate(d.range.from, locale)} – {fmtDate(new Date(new Date(d.range.to).getTime() - 1).toISOString(), locale)}</span>}>
          <DataState query={data} rows={4}>
            {(f) => <TwoSeriesChart points={f.series.map((s) => ({ date: s.date, a: Number(s.online), b: Number(s.cod) }))} aLabel={t('ops.seriesOnline')} bLabel={t('ops.seriesCod')} locale={locale} />}
          </DataState>
          <p className="mt-3 flex items-start gap-2 text-[12.5px] text-on-surface-variant">
            <Icon name="info" className="mt-0.5 !text-[15px]" /> {t('ops.seriesNote')}
          </p>
        </Panel>
        <Panel title={t('ops.health')} icon="verified_user">
          <DataState query={data} rows={4}>
            {(f) => (
              <div className="space-y-4">
                <div className="owner-dept">
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-2 font-semibold text-on-surface">
                      <Icon name="credit_card" className="!text-[18px] text-brand-blue" /> {t('ops.gateway')}
                    </p>
                    {f.gateway.configured ? <Pill tone={f.gateway.sandbox ? 'gold' : 'green'} dot>{t(f.gateway.sandbox ? 'ops.sandbox' : 'ops.live')}</Pill> : <Pill tone="grey">{t('common.notConfigured')}</Pill>}
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                    <Mini label={t('ops.paid')} value={fmtNumber(f.gateway.paid, locale)} note={`LKR ${fmtMoney(f.gateway.paidValue, locale)}`} />
                    <Mini label={t('ops.pending')} value={fmtNumber(f.gateway.pending, locale)} />
                    <Mini label={t('ops.failed')} value={fmtNumber(f.gateway.failed, locale)} note={f.gateway.failed ? `LKR ${fmtMoney(f.gateway.failedValue, locale)}` : undefined} bad={f.gateway.failed > 0} />
                  </div>
                </div>
                <div className="owner-dept">
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-2 font-semibold text-on-surface">
                      <Icon name="payments" className="!text-[18px] text-success" /> {t('ops.codVault')}
                    </p>
                    <Pill tone={f.cod.shortOrders ? 'gold' : 'green'}>{f.cod.shortOrders ? t('ops.shortN', { n: f.cod.shortOrders }) : t('ops.noShort')}</Pill>
                  </div>
                  <div className="mt-3 space-y-2 text-[13px]">
                    <Row label={t('ops.expected', { n: f.cod.expectedOrders })} value={`LKR ${fmtMoney(f.cod.expected, locale)}`} />
                    <Row label={t('ops.collected')} value={`LKR ${fmtMoney(f.cod.collected, locale)}`} strong />
                    <Row label={t('ops.withDeliverers', { n: f.cod.outstandingOrders })} value={`LKR ${fmtMoney(f.cod.outstanding, locale)}`} />
                  </div>
                  <div className="mt-3">
                    <ProgressBar value={Number(f.cod.collected)} max={Math.max(1, Number(f.cod.expected))} tone="green" label={t('ops.collectedShare')} />
                  </div>
                </div>
                <p className="flex items-start gap-2 text-[12.5px] text-on-surface-variant">
                  <Icon name="shield" className="mt-0.5 !text-[15px] text-brand-blue" /> {t('ops.noManual')}
                </p>
              </div>
            )}
          </DataState>
        </Panel>
      </div>

      <Panel title={t('ops.codTitle')} icon="payments" bodyClass="p-0">
        <div className="flex flex-col gap-2 border-b border-border/70 p-4 lg:flex-row lg:items-center">
          <SearchBox value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder={t('ops.codSearch')} className="lg:max-w-xs lg:flex-1" />
          <FilterSelect value={state} onChange={(v) => { setState(v as CodRowDto['state'] | ''); setPage(1); }} label={t('ops.cashState')} options={[{ value: '', label: t('ops.allStates') }, ...(['AWAITING', 'PARTIAL', 'COLLECTED', 'NOT_DUE'] as const).map((s) => ({ value: s, label: tx(`ops.state_${s}`, s) }))]} />
        </div>
        <DataState query={cod} isEmpty={(x) => x.items.length === 0} emptyText={t('ops.codEmpty')} emptyIcon="payments" rows={5}>
          {(x) => (
            <>
              <div className="owner-scroll overflow-x-auto">
                <table className="owner-table min-w-[920px]">
                  <thead>
                    <tr>
                      <th>{t('desk.colOrder')}</th>
                      <th>{t('desk.colCustomer')}</th>
                      <th>{t('desk.deliverer')}</th>
                      <th className="text-right">{t('ops.colExpected')}</th>
                      <th className="text-right">{t('ops.colCollected')}</th>
                      <th className="text-right">{t('ops.colDifference')}</th>
                      <th>{t('desk.colStatus')}</th>
                      <th>{t('ops.cashState')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {x.items.map((r) => (
                      <tr key={r.id} className="owner-row" onClick={() => setOpen(r.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setOpen(r.id)}>
                        <td className="font-semibold text-brand-blue">{r.number}</td>
                        <td>
                          <p className="font-semibold text-on-surface">{r.customer}</p>
                          <p className="text-[12px] text-on-surface-variant">{r.branch}</p>
                        </td>
                        <td className="text-on-surface">{r.deliverer ?? '—'}</td>
                        <td className="text-right tabular">LKR {fmtMoney(r.expected, locale)}</td>
                        <td className="text-right font-semibold tabular text-on-surface">LKR {fmtMoney(r.collected, locale)}</td>
                        <td className={`text-right tabular ${r.state === 'NOT_DUE' ? 'text-on-surface-variant' : Number(r.difference) < 0 ? 'font-semibold text-error' : 'text-success'}`}>{r.state === 'NOT_DUE' ? '—' : Number(r.difference) === 0 ? t('ops.match') : `LKR ${fmtMoney(r.difference, locale)}`}</td>
                        <td>
                          <StatusPill status={r.status} />
                        </td>
                        <td>
                          <Pill tone={COD_TONE[r.state]} dot>
                            {tx(`ops.state_${r.state}`, r.state)}
                          </Pill>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="border-t border-border/70 px-4 py-3">
                <PageNav page={x.page} pageSize={x.pageSize} total={x.total} onPage={setPage} />
              </div>
            </>
          )}
        </DataState>
      </Panel>

      <Panel title={t('ops.qtyTitle')} icon="inventory" bodyClass="p-0" action={<Pill tone="blue">{t('ops.qtyBadge')}</Pill>}>
        <DataState query={qty} isEmpty={(x) => x.length === 0} emptyText={t('ops.qtyEmpty')} emptyIcon="inventory" rows={4}>
          {(rows) => (
            <div className="owner-scroll overflow-x-auto">
              <table className="owner-table min-w-[980px]">
                <thead>
                  <tr>
                    <th>{t('ops.colProduct')}</th>
                    <th className="text-right">{t('ops.colOrdered')}</th>
                    <th className="text-right">{t('ops.colDispatched')}</th>
                    <th className="text-right">{t('ops.colDelivered')}</th>
                    <th className="text-right">{t('ops.colAccepted')}</th>
                    <th>{t('ops.colDamaged')}</th>
                    <th className="text-center">MOQ</th>
                    <th>{t('ops.colPack')}</th>
                    <th className="text-right">{t('desk.unitPrice')}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.sku}>
                      <td>
                        <p className="font-semibold text-on-surface">{r.name}</p>
                        <p className="text-[12px] text-brand-blue">{r.sku}</p>
                      </td>
                      <td className="text-right tabular">{fmtNumber(r.ordered, locale)}</td>
                      <td className="text-right tabular">{fmtNumber(r.dispatched, locale)}</td>
                      <td className="text-right tabular">{fmtNumber(r.delivered, locale)}</td>
                      <td className="text-right font-semibold tabular text-success">{fmtNumber(r.accepted, locale)}</td>
                      <td>{r.damaged + r.missing > 0 ? <Pill tone="red">{t('ops.damagedMissing', { d: r.damaged, m: r.missing })}</Pill> : <span className="text-[12.5px] text-on-surface-variant">{t('ops.none')}</span>}</td>
                      <td className="text-center">{r.moq ? <Pill tone="green">MOQ {r.moq}</Pill> : '—'}</td>
                      <td className="text-[13px] text-on-surface-variant">{r.pack ?? (r.unitsPerPack ? t('desk.unitsPerPack', { n: r.unitsPerPack }) : t('desk.singleUnits'))}</td>
                      <td className="text-right tabular">LKR {fmtMoney(r.unitPrice, locale)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DataState>
      </Panel>
      <OrderDrawer orderId={open} onClose={() => setOpen(null)} />
    </OwnerPage>
  );
}

function Mini({ label, value, note, bad }: { label: string; value: string; note?: string; bad?: boolean }) {
  return (
    <div className="rounded-xl bg-surface-container-lowest/80 px-2 py-2.5 dark:bg-white/[0.04]">
      <p className="text-[10.5px] font-bold uppercase tracking-[0.06em] text-on-surface-variant">{label}</p>
      <p className={`font-display text-[18px] font-bold ${bad ? 'text-error' : 'text-on-surface'}`}>{value}</p>
      {note && <p className="truncate text-[11px] text-on-surface-variant">{note}</p>}
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-on-surface-variant">{label}</span>
      <span className={strong ? 'font-bold text-brand-blue' : 'font-semibold text-on-surface'}>{value}</span>
    </div>
  );
}
