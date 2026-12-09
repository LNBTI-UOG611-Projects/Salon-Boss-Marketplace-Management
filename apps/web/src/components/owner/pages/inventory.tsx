'use client';

import type { ExceptionDto, StockCountDto, StockLocationDto, StockMovementDto, StockRowDto, StockSummaryDto } from '@bossone/shared';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Icon } from '../../icons';
import { useDebounced } from '../../pager';
import { fmtDateTime, fmtNumber, qs, useOwnerAction, useOwnerQuery } from '../data';
import { useOwnerT, type OwnerKey } from '../i18n';
import { CountReview } from '../reviews/count-review';
import { ExceptionReview } from '../reviews/exception-review';
import { Btn, DataState, FilterSelect, OwnerPage, PageNav, Panel, Pill, PillTabs, ReasonDialog, SearchBox, SlideOver, StatCard, StatusPill, TextField, useFlash } from '../ui';

type Tab = 'overview' | 'counts' | 'exceptions' | 'movements' | 'locations';
type Flag = '' | 'LOW_STOCK' | 'OUT_OF_STOCK' | 'AVAILABILITY_MISMATCH' | 'NOT_TRACKED';
interface StockPage {
  summary: StockSummaryDto;
  categories: string[];
  items: StockRowDto[];
  total: number;
  page: number;
  pageSize: number;
}

const FLAG_TONE = { LOW_STOCK: 'gold', OUT_OF_STOCK: 'red', AVAILABILITY_MISMATCH: 'red', NOT_TRACKED: 'grey' } as const;

/** Inventory oversight (design "Main-1", section 5). The Owner watches and decides; no stock editing here. */
export function OwnerInventory() {
  const { t, locale } = useOwnerT();
  const params = useSearchParams();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>((params.get('tab') as Tab) || 'overview');
  const [q, setQ] = useState('');
  const [flag, setFlag] = useState<Flag>('');
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(1);
  const search = useDebounced(q, 300);
  const stock = useOwnerQuery<StockPage>(`/owner/stock${qs({ q: search, flag, category, page })}`);
  const pending = useOwnerQuery<StockCountDto[]>('/owner/stock/counts?status=SUBMITTED');
  const s = stock.data?.summary;
  const [row, setRow] = useState<StockRowDto | null>(null);

  const changeTab = (next: Tab) => {
    setTab(next);
    router.replace(next === 'overview' ? '/owner/inventory' : `/owner/inventory?tab=${next}`, { scroll: false });
  };

  return (
    <OwnerPage
      eyebrow={t('inventory.eyebrow')}
      title={t('inventory.title')}
      intro={t('inventory.intro')}
      actions={
        <Btn kind="gold" icon="fact_check" onClick={() => changeTab('counts')}>
          {t('inventory.tabCounts')} {pending.data && pending.data.length > 0 && <span className="rounded-full bg-navy px-2 text-[11px] text-white">{pending.data.length}</span>}
        </Btn>
      }
    >
      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-3 xl:grid-cols-5">
        <StatCard loading={!s} icon="warehouse" tone="navy" label={t('inventory.physical')} value={fmtNumber(s?.physical, locale)} note={s && t('inventory.trackedNote', { count: s.tracked })} />
        <StatCard loading={!s} icon="check_circle" tone="blue" label={t('inventory.available')} value={fmtNumber(s?.available, locale)} note={t('inventory.availableNote')} />
        <StatCard loading={!s} icon="lock" tone="gold" label={t('inventory.reserved')} value={fmtNumber(s?.reserved, locale)} note={t('inventory.reservedNote')} />
        <StatCard loading={!s} icon="error" tone="red" label={t('inventory.damaged')} value={fmtNumber((s?.damaged ?? 0) + (s?.quarantined ?? 0), locale)} note={s && t('inventory.damagedNote', { damaged: s.damaged, quarantined: s.quarantined })} />
        <StatCard loading={!s} icon="inventory_2" tone="violet" label={t('inventory.low')} value={fmtNumber((s?.lowStock ?? 0) + (s?.outOfStock ?? 0), locale)} note={s && t('inventory.lowNote', { out: s.outOfStock, low: s.lowStock })} />
      </div>

      <section className="owner-rule rise-in flex flex-col gap-3 lg:flex-row lg:items-center">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/12">
          <Icon name="account_balance" className="!text-[20px]" />
        </span>
        <div className="flex-1">
          <p className="text-[12px] font-bold uppercase tracking-[0.08em] text-[#ffe08a]">{t('inventory.ruleTitle')}</p>
          <p className="mt-1.5">
            <code>{s ? `${fmtNumber(s.available, locale)} = ${fmtNumber(s.physical, locale)} − ${fmtNumber(s.reserved, locale)} − ${fmtNumber(s.damaged, locale)} − ${fmtNumber(s.quarantined, locale)}` : t('inventory.rule')}</code>
          </p>
          <p className="mt-2 text-[13px] text-white/75">{t('inventory.ruleText')}</p>
        </div>
      </section>

      <PillTabs
        value={tab}
        onChange={changeTab}
        items={[
          { value: 'overview', label: t('inventory.tabOverview'), icon: 'warehouse', count: s?.tracked },
          { value: 'counts', label: t('inventory.tabCounts'), icon: 'fact_check', count: pending.data?.length },
          { value: 'exceptions', label: t('inventory.tabExceptions'), icon: 'shield' },
          { value: 'movements', label: t('inventory.tabMovements'), icon: 'swap_vert' },
          { value: 'locations', label: t('inventory.tabLocations'), icon: 'location_on' },
        ]}
      />

      {tab === 'overview' && (
        <Panel bodyClass="p-0">
          <div className="space-y-3 border-b border-border/70 p-4">
            <div className="grid gap-2 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
              <SearchBox value={q} onChange={(v) => (setQ(v), setPage(1))} placeholder={t('inventory.search')} />
              <FilterSelect label={t('catalogue.allCategories')} value={category} onChange={(v) => (setCategory(v), setPage(1))} options={[{ value: '', label: t('catalogue.allCategories') }, ...(stock.data?.categories ?? []).map((c) => ({ value: c, label: c }))]} />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(['', 'LOW_STOCK', 'OUT_OF_STOCK', 'AVAILABILITY_MISMATCH', 'NOT_TRACKED'] as const).map((f) => (
                <button key={f || 'all'} type="button" onClick={() => (setFlag(f), setPage(1))} className={`btn-press rounded-full px-3 py-1.5 text-[12.5px] font-semibold transition ${flag === f ? 'bg-brand-blue text-white' : 'bg-surface-container text-on-surface-variant hover:text-on-surface'}`}>
                  {t(f ? (`inventory.flag${f}` as OwnerKey) : 'inventory.flagAll')}
                </button>
              ))}
            </div>
          </div>
          <DataState query={stock} isEmpty={(d) => d.items.length === 0} emptyText={t('catalogue.empty')} emptyIcon="warehouse">
            {(d) => (
              <>
                <div className="overflow-x-auto">
                  <table className="owner-table min-w-[860px]">
                    <thead>
                      <tr>
                        <th>{t('inventory.colProduct')}</th>
                        <th>{t('catalogue.colBrand')}</th>
                        <th className="text-right">{t('inventory.colPhysical')}</th>
                        <th className="text-right">{t('inventory.colReserved')}</th>
                        <th className="text-right">{t('inventory.colAvailable')}</th>
                        <th className="text-right">{t('inventory.colDamaged')}</th>
                        <th>{t('inventory.colFlags')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.items.map((r) => (
                        <tr key={r.variantId} className={`is-click ${row?.variantId === r.variantId ? 'is-on' : ''}`} onClick={() => setRow(r)}>
                          <td>
                            <p className="font-semibold text-on-surface">{r.productName}</p>
                            <p className="text-[12px] text-on-surface-variant">
                              {r.sku} · {r.variantName}
                            </p>
                          </td>
                          <td>
                            <p className="text-on-surface">{r.brand ?? '—'}</p>
                            <p className="text-[12px] text-on-surface-variant">{r.category ?? '—'}</p>
                          </td>
                          <td className="text-right font-semibold tabular">{r.tracked ? fmtNumber(r.physical, locale) : '—'}</td>
                          <td className="text-right tabular text-[#b07d00] dark:text-gold">{fmtNumber(r.reserved, locale)}</td>
                          <td className={`text-right font-bold tabular ${r.available === 0 && r.tracked ? 'text-error' : 'text-brand-blue'}`}>{r.tracked ? fmtNumber(r.available, locale) : '—'}</td>
                          <td className="text-right tabular text-on-surface-variant">{r.tracked ? `${r.damaged} / ${r.quarantined}` : '—'}</td>
                          <td>
                            <div className="flex flex-wrap gap-1">
                              {r.flags.length === 0 ? <Pill tone="green" dot>OK</Pill> : r.flags.map((f) => <Pill key={f} tone={FLAG_TONE[f]}>{t(`inventory.flag${f}` as OwnerKey)}</Pill>)}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <PageNav page={d.page} pageSize={d.pageSize} total={d.total} onPage={setPage} />
              </>
            )}
          </DataState>
        </Panel>
      )}
      {tab === 'counts' && <CountsTab onChanged={() => (void pending.reload(), void stock.reload())} />}
      {tab === 'exceptions' && <ExceptionsTab onChanged={() => void stock.reload()} />}
      {tab === 'movements' && <MovementsTab />}
      {tab === 'locations' && <LocationsTab />}

      <StockDetail row={row} onClose={() => setRow(null)} />
    </OwnerPage>
  );
}

function StockDetail({ row, onClose }: { row: StockRowDto | null; onClose: () => void }) {
  const { t, tx, locale } = useOwnerT();
  const detail = useOwnerQuery<{ row: StockRowDto | null; movements: StockMovementDto[] }>(row ? `/owner/stock/variants/${row.variantId}` : null);
  const r = detail.data?.row ?? row;
  const total = Math.max(1, r?.physical ?? 1);
  return (
    <SlideOver open={!!row} onClose={onClose} icon="inventory_2" title={r ? r.sku : ''} subtitle={r ? `${r.productName} · ${r.variantName}` : undefined}>
      {r && (
        <div className="space-y-5">
          {!r.tracked ? (
            <p className="rounded-2xl bg-surface-container px-4 py-3 text-[13.5px] text-on-surface-variant">{t('inventory.notTrackedHint')}</p>
          ) : (
            <>
              <section>
                <h3 className="mb-2 font-display text-[16px] font-bold text-on-surface">{t('inventory.breakdown')}</h3>
                <div className="owner-seg" aria-hidden>
                  <span className="bg-brand-blue" style={{ width: `${(r.available / total) * 100}%` }} />
                  <span className="bg-[#f2b705]" style={{ width: `${(r.reserved / total) * 100}%` }} />
                  <span className="bg-error" style={{ width: `${(r.damaged / total) * 100}%` }} />
                  <span className="bg-[#8b6cf0]" style={{ width: `${(r.quarantined / total) * 100}%` }} />
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  {(
                    [
                      ['dashboard.available', r.available, 'text-brand-blue'],
                      ['dashboard.reserved', r.reserved, 'text-[#b07d00] dark:text-gold'],
                      ['dashboard.damaged', r.damaged, 'text-error'],
                      ['dashboard.quarantined', r.quarantined, 'text-[#5b3cc4] dark:text-[#cbbcff]'],
                    ] as const
                  ).map(([k, n, c]) => (
                    <div key={k} className="rounded-2xl bg-surface-container-low/80 p-3 dark:bg-white/[0.04]">
                      <p className="text-[11.5px] font-bold uppercase tracking-[0.06em] text-on-surface-variant">{t(k)}</p>
                      <p className={`font-display text-[22px] font-bold tabular ${c}`}>{t('common.units', { count: fmtNumber(n, locale) })}</p>
                    </div>
                  ))}
                </div>
              </section>
              {r.flags.includes('AVAILABILITY_MISMATCH') && <p className="rounded-2xl bg-error-container px-4 py-3 text-[13.5px] text-on-error-container">{t('inventory.mismatchHint', { sellable: r.sellable, available: r.available })}</p>}
              <div className="grid grid-cols-2 gap-3 text-[13px]">
                <p>
                  <span className="text-on-surface-variant">{t('inventory.location')}:</span> <span className="font-semibold text-on-surface">{r.location ?? '—'}</span>
                </p>
                <p>
                  <span className="text-on-surface-variant">{t('inventory.lowAt')}:</span> <span className="font-semibold text-on-surface">{r.lowStockAt ?? t('common.notConfigured')}</span>
                </p>
              </div>
            </>
          )}
          <section>
            <h3 className="mb-2 font-display text-[16px] font-bold text-on-surface">{t('inventory.recentMovements')}</h3>
            <DataState query={detail} rows={3} isEmpty={(d) => d.movements.length === 0} emptyText={t('inventory.noMovements')}>
              {(d) => <MovementList items={d.movements} tx={tx} locale={locale} />}
            </DataState>
          </section>
        </div>
      )}
    </SlideOver>
  );
}

function MovementList({ items, tx, locale, showProduct = false }: { items: StockMovementDto[]; tx: (k: string, f?: string) => string; locale: string; showProduct?: boolean }) {
  const delta = (n: number) => (n > 0 ? `+${n}` : String(n));
  return (
    <ul className="owner-timeline">
      {items.map((m) => (
        <li key={m.id}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-[13.5px] font-semibold text-on-surface">
              {tx(`inventory.kind_${m.kind}`, m.kind)}{' '}
              {m.physicalDelta !== 0 && <span className={m.physicalDelta < 0 ? 'text-error' : 'text-success'}>({delta(m.physicalDelta)})</span>}
              {m.damagedDelta !== 0 && <span className="text-error"> dmg {delta(m.damagedDelta)}</span>}
              {m.quarantinedDelta !== 0 && <span className="text-[#5b3cc4]"> q {delta(m.quarantinedDelta)}</span>}
            </p>
            <span className="text-[12px] text-on-surface-variant">{fmtDateTime(m.createdAt, locale)}</span>
          </div>
          <p className="text-[12.5px] text-on-surface-variant">{[showProduct ? `${m.sku} · ${m.productName}` : null, m.reference, m.actor, m.reason].filter(Boolean).join(' · ')}</p>
        </li>
      ))}
    </ul>
  );
}

function CountsTab({ onChanged }: { onChanged: () => void }) {
  const { t, tx, locale } = useOwnerT();
  const [status, setStatus] = useState('SUBMITTED');
  const q = useOwnerQuery<StockCountDto[]>(`/owner/stock/counts${qs({ status })}`);
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Panel bodyClass="p-0" title={t('inventory.tabCounts')} icon="fact_check" action={<FilterSelect label="status" className="w-56" value={status} onChange={setStatus} options={[{ value: '', label: t('common.all') }, ...(['SUBMITTED', 'APPROVED', 'CORRECTION_REQUESTED', 'REJECTED'] as const).map((s) => ({ value: s, label: tx(`status.${s}`) }))]} />}>
      <DataState query={q} isEmpty={(d) => d.length === 0} emptyText={t('inventory.countsEmpty')} emptyIcon="fact_check">
        {(d) => (
          <div className="overflow-x-auto">
            <table className="owner-table min-w-[720px]">
              <thead>
                <tr>
                  <th>{t('inventory.colCount')}</th>
                  <th>{t('inventory.colSubmittedBy')}</th>
                  <th className="text-right">{t('inventory.colLines')}</th>
                  <th className="text-right">{t('inventory.colDiff')}</th>
                  <th>{t('staff.colStatus')}</th>
                </tr>
              </thead>
              <tbody>
                {d.map((c) => (
                  <tr key={c.id} className="is-click" onClick={() => setOpen(c.id)}>
                    <td className="font-semibold text-brand-blue">{c.reference}</td>
                    <td>
                      <p className="text-on-surface">{c.submittedBy}</p>
                      <p className="text-[12px] text-on-surface-variant">{fmtDateTime(c.submittedAt, locale)}</p>
                    </td>
                    <td className="text-right tabular">{c.lines.length}</td>
                    <td className={`text-right font-bold tabular ${c.totalDifference < 0 ? 'text-error' : c.totalDifference > 0 ? 'text-success' : ''}`}>{c.totalDifference > 0 ? `+${c.totalDifference}` : c.totalDifference}</td>
                    <td>
                      <StatusPill status={c.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </DataState>
      <CountReview id={open} onClose={() => setOpen(null)} onChanged={() => (void q.reload(), onChanged())} />
    </Panel>
  );
}

function ExceptionsTab({ onChanged }: { onChanged: () => void }) {
  const { t, tx, locale } = useOwnerT();
  const [status, setStatus] = useState('UNRESOLVED');
  const q = useOwnerQuery<ExceptionDto[]>(`/owner/exceptions${qs({ area: 'STOCK', status })}`);
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Panel bodyClass="p-0" title={t('inventory.tabExceptions')} icon="shield" action={<FilterSelect label="status" className="w-56" value={status} onChange={setStatus} options={[{ value: 'UNRESOLVED', label: tx('status.OPEN') }, { value: 'OWNER_DECISION_REQUIRED', label: tx('status.OWNER_DECISION_REQUIRED') }, { value: 'RESOLVED', label: tx('status.RESOLVED') }, { value: '', label: t('common.all') }]} />}>
      <DataState query={q} isEmpty={(d) => d.length === 0} emptyText={t('inventory.exceptionsEmpty')} emptyIcon="shield">
        {(d) => (
          <ul className="divide-y divide-border/70">
            {d.map((e) => (
              <li key={e.id}>
                <button type="button" onClick={() => setOpen(e.id)} className="flex w-full items-center gap-4 px-5 py-4 text-left transition hover:bg-brand-blue/5">
                  <span className="owner-icon-tile h-10 w-10 shrink-0">
                    <Icon name="shield" className="!text-[18px]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-on-surface">
                      <span className="text-brand-blue">{e.reference}</span> · {e.title}
                    </p>
                    <p className="text-[12.5px] text-on-surface-variant">
                      {[e.product?.sku, e.difference !== null ? `${t('exception.difference')} ${e.difference}` : null, fmtDateTime(e.detectedAt, locale)].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <StatusPill status={e.severity} />
                  <StatusPill status={e.status} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </DataState>
      <ExceptionReview id={open} onClose={() => setOpen(null)} onChanged={() => (void q.reload(), onChanged())} />
    </Panel>
  );
}

function MovementsTab() {
  const { t, tx, locale } = useOwnerT();
  const q = useOwnerQuery<StockMovementDto[]>('/owner/stock/movements');
  return (
    <Panel title={t('inventory.recentMovements')} icon="swap_vert">
      <DataState query={q} isEmpty={(d) => d.length === 0} emptyText={t('inventory.noMovements')} emptyIcon="swap_vert">
        {(d) => <MovementList items={d} tx={tx} locale={locale} showProduct />}
      </DataState>
    </Panel>
  );
}

function LocationsTab() {
  const { t } = useOwnerT();
  const q = useOwnerQuery<StockLocationDto[]>('/owner/stock/locations');
  const act = useOwnerAction();
  const flash = useFlash();
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ code: '', name: '', note: '' });
  const [toggle, setToggle] = useState<StockLocationDto | null>(null);
  return (
    <Panel
      title={t('inventory.tabLocations')}
      icon="location_on"
      action={
        <Btn kind="primary" icon="add" className="!min-h-9 !px-3 !text-[13px]" onClick={() => setAdding(true)}>
          {t('inventory.addLocation')}
        </Btn>
      }
    >
      <p className="mb-4 text-[13.5px] text-on-surface-variant">{t('inventory.locationsIntro')}</p>
      <DataState query={q} isEmpty={(d) => d.length === 0} emptyText={t('inventory.locationsEmpty')} emptyIcon="location_on">
        {(d) => (
          <ul className="grid gap-3 md:grid-cols-2">
            {d.map((l) => (
              <li key={l.id} className={`owner-dept flex items-start gap-3 ${l.isActive ? '' : 'opacity-60'}`}>
                <span className="owner-icon-tile h-10 w-10 shrink-0">
                  <Icon name="warehouse" className="!text-[18px]" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-on-surface">
                    {l.name} <span className="text-[12px] text-on-surface-variant">({l.code})</span>
                  </p>
                  <p className="text-[12.5px] text-on-surface-variant">
                    {t('inventory.products', { count: l.variants })}
                    {l.note ? ` · ${l.note}` : ''}
                  </p>
                  {!l.isActive && <Pill tone="grey" className="mt-1">{t('inventory.inactive')}</Pill>}
                </div>
                <Btn kind="ghost" className="!min-h-9 !px-3 !text-[12.5px]" onClick={() => setToggle(l)}>
                  {l.isActive ? t('inventory.deactivate') : t('inventory.activate')}
                </Btn>
              </li>
            ))}
          </ul>
        )}
      </DataState>
      <ReasonDialog
        open={adding}
        title={t('inventory.addLocation')}
        confirmLabel={t('common.save')}
        requireReason={false}
        busy={act.busy}
        error={act.error}
        onClose={() => (setAdding(false), act.setError(null))}
        onConfirm={async () => {
          const r = await act.send('/owner/stock/locations', 'POST', { code: form.code, name: form.name, note: form.note || undefined });
          if (r) {
            setAdding(false);
            setForm({ code: '', name: '', note: '' });
            flash.flash(t('common.saved'));
            void q.reload();
          }
        }}
      >
        <TextField label={t('inventory.code')} value={form.code} maxLength={20} placeholder="CMB-MAIN" onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))} />
        <TextField label={t('inventory.name')} value={form.name} maxLength={120} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
        <TextField label={t('inventory.noteLabel')} value={form.note} maxLength={500} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} />
      </ReasonDialog>
      <ReasonDialog
        open={!!toggle}
        title={toggle ? `${toggle.name}: ${toggle.isActive ? t('inventory.deactivate') : t('inventory.activate')}` : ''}
        confirmLabel={t('common.confirm')}
        requireReason={false}
        busy={act.busy}
        error={act.error}
        onClose={() => (setToggle(null), act.setError(null))}
        onConfirm={async () => {
          if (!toggle) return;
          const r = await act.send(`/owner/stock/locations/${toggle.id}`, 'PATCH', { isActive: !toggle.isActive });
          if (r) {
            setToggle(null);
            void q.reload();
          }
        }}
      />
      {flash.node}
    </Panel>
  );
}
