'use client';

import type { PagedDto, PrepBoardDto, PrepRowDto } from '@bossone/shared';
import Link from 'next/link';
import { useState } from 'react';
import { Icon } from '../../icons';
import { useDebounced } from '../../pager';
import { fmtDateTime, fmtNumber, qs, useOwnerQuery } from '../data';
import { useOwnerT } from '../i18n';
import { hoursText, NotConfigured } from '../kit';
import { OrderDrawer } from '../order-drawer';
import { DataState, OwnerPage, PageNav, Panel, Pill, PillTabs, SearchBox, StatCard, StatusPill } from '../ui';

type Stage = '' | 'PLACED' | 'PICKED' | 'QC_PASSED';

/** Preparation & Quality Control: picking/packing queue and QC checks (read-only oversight). */
export function OwnerPreparation() {
  const { t, tx, locale } = useOwnerT();
  const [stage, setStage] = useState<Stage>('');
  const [overdue, setOverdue] = useState(false);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const search = useDebounced(q, 300);
  const board = useOwnerQuery<PrepBoardDto>('/owner/preparation/board', { refreshMs: 60_000 });
  const list = useOwnerQuery<PagedDto<PrepRowDto>>(`/owner/preparation/orders${qs({ status: stage, overdue: overdue || undefined, q: search, page })}`, { refreshMs: 60_000 });
  const b = board.data;
  const flow: { key: Stage | 'OUT'; label: string; n: number | undefined; icon: string }[] = [
    { key: 'PLACED', label: t('prep.awaiting'), n: b?.awaiting, icon: 'hourglass_top' },
    { key: 'PICKED', label: t('prep.readyQc'), n: b?.picked, icon: 'inventory' },
    { key: 'QC_PASSED', label: t('prep.readyDispatch'), n: b?.qcPassed, icon: 'verified' },
    { key: 'OUT', label: t('prep.outForDelivery'), n: b?.outForDelivery, icon: 'local_shipping' },
  ];

  return (
    <OwnerPage
      eyebrow={t('prep.eyebrow')}
      title={t('prep.title')}
      intro={t('prep.intro')}
      actions={
        <Link href="/owner/risks" className="ghost-btn btn-press inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-[14px] font-semibold">
          <Icon name="fact_check" className="!text-[18px]" /> {t('prep.exceptionsLink')}
        </Link>
      }
    >
      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard loading={!b} icon="hourglass_top" tone="blue" label={t('prep.awaiting')} value={fmtNumber(b?.awaiting, locale)} note={t('prep.awaitingNote')} />
        <StatCard loading={!b} icon="inventory" tone="violet" label={t('prep.readyQc')} value={fmtNumber(b?.picked, locale)} note={t('prep.readyQcNote')} />
        <StatCard loading={!b} icon="verified" tone="green" label={t('prep.readyDispatch')} value={fmtNumber(b?.qcPassed, locale)} note={t('prep.readyDispatchNote')} />
        <StatCard loading={!b} icon="error" tone="red" label={t('prep.exceptions')} value={fmtNumber(b?.qcExceptions, locale)} note={t('prep.exceptionsNote')} />
        <StatCard
          loading={!b}
          icon="schedule"
          tone="gold"
          label={t('prep.overdue')}
          value={b?.overdue === null || b?.overdue === undefined ? '—' : fmtNumber(b.overdue, locale)}
          note={b && (b.prepTargetHours ? t('prep.overdueNote', { h: b.prepTargetHours }) : <NotConfigured href="/owner/settings?tab=targets" label={t('prep.targetNotSet')} />)}
        />
        <StatCard loading={!b} icon="bolt" tone="navy" label={t('prep.speed')} value={b?.averagePrepHours === null || b?.averagePrepHours === undefined ? '—' : `${b.averagePrepHours} h`} note={b && t('prep.speedNote', { qc: b.averageQcHours === null ? '—' : `${b.averageQcHours} h` })} />
      </div>

      <Panel title={t('prep.flow')} icon="swap_horiz">
        <div className="owner-scroll flex items-stretch gap-2 overflow-x-auto pb-1">
          {flow.map((f, i) => (
            <div key={f.key} className="flex flex-1 items-center gap-2">
              <button
                type="button"
                disabled={f.key === 'OUT'}
                onClick={() => {
                  if (f.key === 'OUT') return;
                  setStage(stage === f.key ? '' : f.key);
                  setPage(1);
                }}
                aria-pressed={stage === f.key}
                className={`owner-step ${stage === f.key ? 'is-on' : ''} disabled:cursor-default`}
              >
                <span className="flex items-center justify-between text-[11px] font-bold uppercase tracking-[0.08em] text-on-surface-variant">
                  {String(i + 1).padStart(2, '0')}
                  <Icon name={f.icon} className="!text-[17px]" />
                </span>
                <span className="font-display text-[24px] font-bold text-on-surface">{b ? f.n : '·'}</span>
                <span className="text-[13px] font-semibold text-on-surface">{f.label}</span>
              </button>
              {i < flow.length - 1 && <Icon name="chevron_right" className="hidden shrink-0 !text-[20px] text-on-surface-variant md:block" />}
            </div>
          ))}
        </div>
      </Panel>

      {b && b.exceptions.length > 0 && (
        <div className="grid gap-3 lg:grid-cols-2">
          {b.exceptions.slice(0, 4).map((e) => (
            <div key={e.id} className={`owner-alert-card ${e.severity === 'HIGH' || e.severity === 'CRITICAL' ? 'border-error/30' : ''}`}>
              <div className="flex flex-wrap items-center gap-2">
                <StatusPill status={e.severity} />
                <span className="text-[12px] font-bold uppercase tracking-[0.06em] text-on-surface-variant">{tx(`exceptionTypes.${e.type}`, e.type)}</span>
                {e.orderNumber && (
                  <button type="button" onClick={() => setOpen(e.orderId)} className="text-[13px] font-semibold text-brand-blue">
                    {e.orderNumber}
                  </button>
                )}
                <span className="ml-auto text-[12px] text-on-surface-variant">{fmtDateTime(e.raisedAt, locale)}</span>
              </div>
              <p className="font-semibold text-on-surface">{e.title}</p>
              <div className="flex items-center justify-between">
                <StatusPill status={e.status} />
                <Link href="/owner/risks" className="text-[13px] font-semibold text-brand-blue">
                  {t('prep.review')} →
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      <Panel bodyClass="p-0">
        <div className="flex flex-col gap-3 border-b border-border/70 p-4 lg:flex-row lg:items-center">
          <PillTabs
            value={stage}
            onChange={(v) => {
              setStage(v);
              setPage(1);
            }}
            label={t('prep.stages')}
            items={[
              { value: '', label: t('prep.all') },
              { value: 'PLACED', label: t('prep.awaiting'), count: b?.awaiting },
              { value: 'PICKED', label: t('prep.readyQc'), count: b?.picked },
              { value: 'QC_PASSED', label: t('prep.readyDispatch'), count: b?.qcPassed },
            ]}
          />
          <SearchBox value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder={t('prep.search')} className="lg:ml-auto lg:max-w-xs" />
          {b?.prepTargetHours && (
            <button type="button" onClick={() => { setOverdue(!overdue); setPage(1); }} aria-pressed={overdue} className={`owner-period ${overdue ? 'is-on' : ''} !h-11 border border-border/70`}>
              <Icon name="schedule" className="!text-[16px]" /> {t('prep.onlyOverdue')}
            </button>
          )}
        </div>
        <DataState query={list} isEmpty={(d) => d.items.length === 0} emptyText={t('prep.empty')} emptyIcon="check_circle" rows={6}>
          {(d) => (
            <>
              <div className="owner-scroll overflow-x-auto">
                <table className="owner-table min-w-[860px]">
                  <thead>
                    <tr>
                      <th>{t('desk.colOrder')}</th>
                      <th>{t('prep.colCustomer')}</th>
                      <th className="text-right">{t('prep.colUnits')}</th>
                      <th>{t('prep.colStage')}</th>
                      <th>{t('prep.colTime')}</th>
                      <th>{t('prep.colStaff')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.items.map((o) => (
                      <tr key={o.id} className={`owner-row ${open === o.id ? 'is-on' : ''}`} onClick={() => setOpen(o.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setOpen(o.id)}>
                        <td>
                          <p className="flex items-center gap-1.5 font-semibold text-brand-blue">
                            {o.number} {o.exception && <Icon name="error" className="!text-[15px] text-error" />}
                          </p>
                          <p className="text-[12px] text-on-surface-variant">{fmtDateTime(o.placedAt, locale)}</p>
                        </td>
                        <td>
                          <p className="font-semibold text-on-surface">{o.customer}</p>
                          <p className="text-[12px] text-on-surface-variant">{o.branch}</p>
                        </td>
                        <td className="text-right tabular">
                          <b className="text-on-surface">{fmtNumber(o.units, locale)}</b>
                          <p className="text-[12px] text-on-surface-variant">{t('prep.skus', { n: o.lines })}</p>
                        </td>
                        <td>
                          <StatusPill status={o.status} />
                        </td>
                        <td>
                          <span className={o.overdue ? 'font-semibold text-error' : 'text-on-surface'}>{hoursText(o.stageHours, t)}</span>
                          {o.overdue && <Pill tone="red" className="ml-2">{t('prep.late')}</Pill>}
                        </td>
                        <td className="text-[13px]">
                          <p className="text-on-surface">
                            <span className="text-on-surface-variant">{t('prep.picker')}:</span> {o.picker ?? '—'}
                          </p>
                          <p className="text-on-surface">
                            <span className="text-on-surface-variant">{t('prep.qc')}:</span> {o.qc ?? '—'}
                          </p>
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
      <p className="flex items-start gap-2 text-[12.5px] text-on-surface-variant">
        <Icon name="verified_user" className="mt-0.5 !text-[16px] text-brand-blue" /> {t('prep.policy')}
      </p>
      <OrderDrawer orderId={open} onClose={() => setOpen(null)} />
    </OwnerPage>
  );
}
