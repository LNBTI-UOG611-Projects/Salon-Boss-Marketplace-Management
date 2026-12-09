'use client';

import type { AnalyticsDto, SeriesStep } from '@bossone/shared';
import { useState } from 'react';
import { Icon } from '../../icons';
import { fmtDate, fmtMoney, fmtNumber, qs, useOwnerQuery } from '../data';
import { useOwnerT } from '../i18n';
import { Avatar, DEFAULT_PERIOD, ExportButton, Kpi, PeriodBar, periodParams, ShareBars, toneFor, TwoSeriesChart, type PeriodValue } from '../kit';
import { DataState, FilterSelect, OwnerPage, Panel, Pill } from '../ui';

/** Business Intelligence: sales, discounts, refunds and net sales with the products and salons behind them. */
export function OwnerIntelligence() {
  const { t, tx, locale } = useOwnerT();
  const [period, setPeriod] = useState<PeriodValue>(DEFAULT_PERIOD);
  const [step, setStep] = useState<SeriesStep | ''>('');
  const [categoryId, setCategoryId] = useState('');
  const [brandId, setBrandId] = useState('');
  const params = { ...periodParams(period), step, categoryId, brandId };
  const q = useOwnerQuery<AnalyticsDto>(`/owner/intelligence/analytics${qs(params)}`);
  const d = q.data;
  const k = d?.kpis;
  const filtered = !!(categoryId || brandId);

  return (
    <OwnerPage
      eyebrow={t('bi.eyebrow')}
      title={t('bi.title')}
      intro={t('bi.intro')}
      actions={
        <>
          <span className="flex items-center gap-2 rounded-2xl bg-success/10 px-3.5 py-2 text-[12.5px] font-semibold text-success dark:text-[#7ee2a6]">
            <span className="pulse-dot h-2 w-2 rounded-full bg-success-dot" /> {t('bi.live')}
          </span>
          <ExportButton path={`/owner/intelligence/analytics/export${qs(params)}`} fileName="bossone-business-intelligence.csv" label={t('bi.export')} kind="primary" />
        </>
      }
    >
      <div className="space-y-3">
        <PeriodBar value={period} onChange={setPeriod} />
        <div className="flex flex-wrap items-center gap-2">
          <FilterSelect value={categoryId} onChange={setCategoryId} label={t('bi.category')} options={[{ value: '', label: t('bi.allCategories') }, ...(d?.filters.categories ?? []).map((c) => ({ value: c.id, label: c.name }))]} />
          <FilterSelect value={brandId} onChange={setBrandId} label={t('bi.brand')} options={[{ value: '', label: t('bi.allBrands') }, ...(d?.filters.brands ?? []).map((b) => ({ value: b.id, label: b.name }))]} />
          {filtered && (
            <button type="button" onClick={() => { setCategoryId(''); setBrandId(''); }} className="hdr-btn inline-flex h-11 items-center gap-1.5 rounded-xl px-3 text-[13px] font-semibold text-on-surface-variant">
              <Icon name="filter_alt_off" className="!text-[16px]" /> {t('common.clear')}
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-5">
        <Kpi loading={!k} icon="payments" label={t('bi.gross')} unit="LKR" value={fmtMoney(k?.gross, locale)} change={k?.grossChange} note={t('bi.grossNote')} />
        <Kpi loading={!k} icon="sell" tone="violet" label={t('bi.discounts')} unit="LKR" value={fmtMoney(k?.discounts, locale)} change={k?.discountsChange} inverse note={t('bi.discountsNote')} />
        <Kpi loading={!k} icon="replay" tone="red" label={t('bi.refunds')} unit="LKR" value={fmtMoney(k?.refunds, locale)} change={k?.refundsChange} inverse note={t('bi.refundsNote')} />
        <Kpi loading={!k} icon="trending_up" tone="green" label={t('bi.net')} unit="LKR" value={fmtMoney(k?.net, locale)} change={k?.netChange} note={t('bi.netNote')} />
        <Kpi loading={!k} icon="receipt_long" tone="gold" label={t('bi.orders')} value={fmtNumber(k?.orders, locale)} change={k?.ordersChange} note={k && t('bi.avgOrder', { v: fmtMoney(k.averageOrder, locale) })} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Panel
          title={t('bi.salesOverTime')}
          icon="insights"
          action={
            <div className="flex gap-1">
              {(['DAY', 'WEEK', 'MONTH'] as const).map((s) => (
                <button key={s} type="button" onClick={() => setStep(step === s ? '' : s)} aria-pressed={(step || d?.step) === s} className={`owner-period !h-8 !px-3 ${(step || d?.step) === s ? 'is-on' : ''}`}>
                  {tx(`bi.step_${s}`, s)}
                </button>
              ))}
            </div>
          }
        >
          <DataState query={q} isEmpty={(x) => x.kpis.orders === 0 && Number(x.kpis.refunds) === 0} emptyText={t('bi.empty')} emptyIcon="insights" rows={4}>
            {(x) => (
              <>
                <TwoSeriesChart points={x.series.map((s) => ({ date: s.date, a: Number(s.net), b: Number(s.previousNet) }))} aLabel={t('bi.netSales')} bLabel={t('bi.previous')} locale={locale} bDashed />
                <p className="mt-3 text-[12.5px] text-on-surface-variant">
                  {t('bi.rangeNote', { from: fmtDate(x.range.from, locale), to: fmtDate(new Date(new Date(x.range.to).getTime() - 1).toISOString(), locale), units: fmtNumber(x.kpis.units, locale), customers: fmtNumber(x.kpis.customers, locale) })}
                </p>
              </>
            )}
          </DataState>
        </Panel>
        <Panel title={t('bi.breakdown')} icon="category">
          <DataState query={q} rows={4}>
            {(x) => (
              <div className="space-y-6">
                <div>
                  <p className="mb-3 text-[12px] font-bold uppercase tracking-[0.08em] text-on-surface-variant">{t('bi.byCategory')}</p>
                  <ShareBars items={x.categories} locale={locale} empty={t('bi.noData')} />
                </div>
                <div>
                  <p className="mb-3 text-[12px] font-bold uppercase tracking-[0.08em] text-on-surface-variant">{t('bi.byBrand')}</p>
                  {x.brands.length === 0 ? (
                    <p className="py-4 text-center text-[13.5px] text-on-surface-variant">{t('bi.noData')}</p>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5">
                      {x.brands.slice(0, 6).map((b) => (
                        <div key={b.id} className="owner-dept !p-3">
                          <div className="flex items-start justify-between gap-2">
                            <p className="truncate font-semibold text-on-surface">{b.name}</p>
                            <b className="shrink-0 text-[13px] text-brand-blue">{b.share.toFixed(0)}%</b>
                          </div>
                          <p className="text-[12px] text-on-surface-variant">LKR {fmtMoney(b.value, locale)}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </DataState>
        </Panel>
      </div>

      <Panel title={t('bi.productsTitle')} icon="inventory" bodyClass="p-0" action={d && d.products.length > 0 && <Pill tone="green">{t('bi.moqNote')}</Pill>}>
        <DataState query={q} isEmpty={(x) => x.products.length === 0} emptyText={t('bi.noData')} emptyIcon="inventory" rows={4}>
          {(x) => (
            <div className="owner-scroll overflow-x-auto">
              <table className="owner-table min-w-[960px]">
                <thead>
                  <tr>
                    <th>{t('ops.colProduct')}</th>
                    <th className="text-right">{t('bi.colUnits')}</th>
                    <th className="text-right">{t('bi.colPacks')}</th>
                    <th className="text-center">{t('bi.colPackSize')}</th>
                    <th className="text-center">{t('bi.colMoq')}</th>
                    <th className="text-right">{t('desk.unitPrice')}</th>
                    <th className="text-right">{t('bi.colOrders')}</th>
                    <th className="text-right">{t('bi.colRevenue')}</th>
                  </tr>
                </thead>
                <tbody>
                  {x.products.map((p, i) => (
                    <tr key={p.sku}>
                      <td>
                        <div className="flex items-center gap-3">
                          <span className="owner-rank">{i + 1}</span>
                          <div className="min-w-0">
                            <p className="font-semibold text-on-surface">{p.name}</p>
                            <p className="text-[12px] text-on-surface-variant">
                              {p.sku}
                              {p.brand ? ` · ${p.brand}` : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="text-right tabular">{fmtNumber(p.units, locale)}</td>
                      <td className="text-right tabular">{p.packs === null ? '—' : fmtNumber(p.packs, locale)}</td>
                      <td className="text-center text-[13px]">{p.unitsPerPack ? t('desk.unitsPerPack', { n: p.unitsPerPack }) : t('desk.singleUnits')}</td>
                      <td className="text-center">{p.moq ? <Pill tone="green">{p.orderIncrement && p.orderIncrement > 1 ? `${p.moq} · +${p.orderIncrement}` : p.moq}</Pill> : '—'}</td>
                      <td className="text-right tabular">LKR {fmtMoney(p.unitPrice, locale)}</td>
                      <td className="text-right tabular">{p.orders}</td>
                      <td className="text-right font-bold tabular text-brand-blue">LKR {fmtMoney(p.revenue, locale)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DataState>
      </Panel>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel title={t('bi.insights')} icon="auto_awesome">
          <DataState query={q} rows={3}>{(x) => <Insights d={x} />}</DataState>
        </Panel>
        <Panel title={t('bi.customersTitle')} icon="storefront">
          <DataState query={q} isEmpty={(x) => x.customers.length === 0} emptyText={t('bi.noData')} emptyIcon="storefront" rows={4}>
            {(x) => (
              <ul className="space-y-2">
                {x.customers.map((c) => (
                  <li key={c.id} className="flex items-center gap-3 rounded-2xl bg-surface-container-low/70 px-3.5 py-2.5 dark:bg-white/[0.03]">
                    <Avatar name={c.business ?? c.name} tone={toneFor(c.id)} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-on-surface">{c.business ?? c.name}</p>
                      <p className="text-[12px] text-on-surface-variant">
                        {c.name} · {t('bi.ordersN', { n: c.orders })} · {fmtDate(c.lastOrderAt, locale)}
                      </p>
                    </div>
                    <b className="shrink-0 tabular text-brand-blue">LKR {fmtMoney(c.value, locale)}</b>
                  </li>
                ))}
              </ul>
            )}
          </DataState>
        </Panel>
      </div>
    </OwnerPage>
  );
}

/** Plain statements read straight from the figures (no guesses or forecasts). */
function Insights({ d }: { d: AnalyticsDto }) {
  const { t, locale } = useOwnerT();
  const lines: { icon: string; text: string; tone: string }[] = [];
  const k = d.kpis;
  if (k.netChange !== null) lines.push({ icon: k.netChange >= 0 ? 'trending_up' : 'arrow_downward', tone: k.netChange >= 0 ? 'text-success' : 'text-error', text: t(k.netChange >= 0 ? 'bi.insightUp' : 'bi.insightDown', { pct: Math.abs(k.netChange).toFixed(1) }) });
  if (d.categories[0]) lines.push({ icon: 'category', tone: 'text-brand-blue', text: t('bi.insightCategory', { name: d.categories[0].name, pct: d.categories[0].share.toFixed(1) }) });
  if (d.products[0]) lines.push({ icon: 'inventory', tone: 'text-brand-blue', text: t('bi.insightProduct', { name: d.products[0].name, units: fmtNumber(d.products[0].units, locale), value: fmtMoney(d.products[0].revenue, locale) }) });
  if (d.customers[0]) lines.push({ icon: 'storefront', tone: 'text-brand-blue', text: t('bi.insightCustomer', { name: d.customers[0].business ?? d.customers[0].name, value: fmtMoney(d.customers[0].value, locale), n: d.customers[0].orders }) });
  if (Number(k.refunds) > 0 && Number(k.gross) > 0) lines.push({ icon: 'replay', tone: 'text-[#7a5600] dark:text-gold', text: t('bi.insightRefunds', { pct: ((Number(k.refunds) / Number(k.gross)) * 100).toFixed(1) }) });
  if (lines.length === 0) return <p className="py-6 text-center text-[13.5px] text-on-surface-variant">{t('bi.noData')}</p>;
  return (
    <ul className="space-y-2.5">
      {lines.map((l, i) => (
        <li key={i} className="rise-in flex items-start gap-3 rounded-2xl bg-surface-container-low/70 px-4 py-3 text-[13.5px] text-on-surface dark:bg-white/[0.03]" style={{ animationDelay: `${i * 60}ms` }}>
          <Icon name={l.icon} className={`mt-0.5 !text-[18px] ${l.tone}`} /> {l.text}
        </li>
      ))}
    </ul>
  );
}
