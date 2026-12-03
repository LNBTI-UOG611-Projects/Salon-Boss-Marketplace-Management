'use client';
/* eslint-disable @next/next/no-img-element */

import type { CategoryVisibilityDto, WholesaleProductDto, WholesaleSummaryDto, WholesaleVariantDto } from '@bossone/shared';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Icon } from '../../icons';
import { useDebounced } from '../../pager';
import { fmtMoney, fmtNumber, qs, useOwnerAction, useOwnerQuery } from '../data';
import { useOwnerT, type OwnerKey } from '../i18n';
import { Btn, DataState, EmptyNote, FilterSelect, InlineError, OwnerPage, PageNav, Panel, Pill, PillTabs, ReasonDialog, SearchBox, SlideOver, StatCard, TextField, useFlash } from '../ui';

type View = 'ALL' | 'STOREFRONT' | 'HIDDEN' | 'OVERRIDES' | 'UNPRICED';
interface ProductPage {
  items: WholesaleProductDto[];
  total: number;
  page: number;
  pageSize: number;
  summary: WholesaleSummaryDto;
}

/** Wide screens show the editor beside the list; smaller screens open it as a slide-over. */
function useWide() {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia('(min-width: 1280px)');
      m.addEventListener('change', cb);
      return () => m.removeEventListener('change', cb);
    },
    () => window.matchMedia('(min-width: 1280px)').matches,
    () => true,
  );
}

/** Catalogue & Pricing (design "Main-2", section 4): wholesale settings and storefront visibility. */
export function OwnerCatalogue() {
  const { t, locale } = useOwnerT();
  const wide = useWide();
  const [view, setView] = useState<View>('ALL');
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(1);
  const search = useDebounced(q, 300);
  const list = useOwnerQuery<ProductPage>(`/owner/wholesale/products${qs({ q: search, category, view: view === 'ALL' ? '' : view, page })}`);
  const cats = useOwnerQuery<CategoryVisibilityDto[]>('/owner/wholesale/categories');
  const [selected, setSelected] = useState<WholesaleProductDto | null>(null);
  const [moqDialog, setMoqDialog] = useState(false);
  const [catDialog, setCatDialog] = useState(false);
  const act = useOwnerAction();
  const flash = useFlash();
  const s = list.data?.summary;
  const [moqValue, setMoqValue] = useState('');

  // Keep the open product in step with the latest list.
  useEffect(() => {
    if (!selected || !list.data) return;
    const fresh = list.data.items.find((p) => p.id === selected.id);
    if (fresh) setSelected(fresh);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.data]);

  const onSaved = (p: WholesaleProductDto) => {
    setSelected(p);
    flash.flash(t('common.saved'));
    void list.reload();
  };

  const editor = selected ? <ProductEditor key={selected.id} product={selected} defaultMoq={s?.defaultMoq ?? 1} onSaved={onSaved} /> : null;

  return (
    <OwnerPage
      eyebrow={t('catalogue.eyebrow')}
      title={t('catalogue.title')}
      intro={t('catalogue.intro')}
      actions={
        <Btn kind="ghost" icon="category" onClick={() => setCatDialog(true)}>
          {t('catalogue.categoriesBtn')}
        </Btn>
      }
    >
      <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
        <StatCard loading={!s} icon="sell" tone="blue" label={t('catalogue.total')} value={fmtNumber(s?.products, locale)} />
        <StatCard loading={!s} icon="storefront" tone="green" label={t('catalogue.onStorefront')} value={fmtNumber(s?.onStorefront, locale)} note={s && `${t('catalogue.hidden')}: ${s.hidden}`} />
        <StatCard loading={!s} icon="tune" tone="gold" label={t('catalogue.overrides')} value={fmtNumber(s?.overrides, locale)} />
        <StatCard loading={!s} icon="request_quote" tone="red" label={t('catalogue.unpriced')} value={fmtNumber(s?.unpriced, locale)} />
      </div>

      <section className="flex flex-col gap-4 rounded-3xl border border-brand-blue/15 bg-brand-blue/5 p-5 dark:bg-brand-blue/10 lg:flex-row lg:items-center">
        <span className="owner-icon-tile h-11 w-11 shrink-0">
          <Icon name="info" className="!text-[20px]" />
        </span>
        <div className="flex-1">
          <p className="font-display text-[17px] font-bold text-on-surface">{t('catalogue.rulesTitle')}</p>
          <p className="mt-1 text-[13.5px] leading-6 text-on-surface-variant">{t('catalogue.rulesText')}</p>
        </div>
        <div className="flex items-center gap-3 rounded-2xl bg-surface-container-lowest px-4 py-3 shadow-sm">
          <div>
            <p className="text-[11.5px] font-bold uppercase tracking-[0.06em] text-on-surface-variant">{t('catalogue.defaultMoq')}</p>
            <p className="font-display text-[22px] font-bold text-on-surface tabular">{s ? t('common.units', { count: s.defaultMoq }) : '…'}</p>
          </div>
          <Btn kind="soft" className="!min-h-9 !px-3 !text-[13px]" onClick={() => (setMoqValue(String(s?.defaultMoq ?? 1)), setMoqDialog(true))}>
            {t('catalogue.changeDefault')}
          </Btn>
        </div>
      </section>

      <div className={`grid gap-6 ${wide ? 'grid-cols-[minmax(0,1.8fr)_minmax(340px,1fr)]' : ''}`}>
        <Panel bodyClass="p-0">
          <div className="space-y-3 border-b border-border/70 p-4">
            <PillTabs
              value={view}
              onChange={(v) => (setView(v), setPage(1))}
              items={(['ALL', 'STOREFRONT', 'HIDDEN', 'OVERRIDES', 'UNPRICED'] as const).map((v) => ({ value: v, label: t(`catalogue.view${v === 'ALL' ? 'All' : v}` as OwnerKey) }))}
            />
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
              <SearchBox value={q} onChange={(v) => (setQ(v), setPage(1))} placeholder={t('catalogue.search')} />
              <FilterSelect label={t('catalogue.allCategories')} value={category} onChange={(v) => (setCategory(v), setPage(1))} options={[{ value: '', label: t('catalogue.allCategories') }, ...(cats.data ?? []).map((c) => ({ value: c.slug, label: c.name }))]} />
            </div>
          </div>
          <DataState query={list} isEmpty={(d) => d.items.length === 0} emptyText={t('catalogue.empty')} emptyIcon="sell">
            {(d) => (
              <>
                <div className="overflow-x-auto">
                  <table className="owner-table min-w-[640px]">
                    <thead>
                      <tr>
                        <th>{t('catalogue.colProduct')}</th>
                        <th>{t('catalogue.colBrand')}</th>
                        <th className="text-right">{t('catalogue.colPrice')}</th>
                        <th className="text-right">{t('catalogue.colMoq')}</th>
                        <th>{t('catalogue.colVisibility')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.items.map((p) => {
                        const v = p.variants[0];
                        return (
                          <tr key={p.id} className={`is-click ${selected?.id === p.id ? 'is-on' : ''}`} onClick={() => setSelected(p)}>
                            <td>
                              <div className="flex items-center gap-3">
                                <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-surface-container">
                                  {p.imageUrl ? <img src={p.imageUrl} alt="" className="h-full w-full object-cover" loading="lazy" /> : <Icon name="image" className="!text-[18px] text-on-surface-variant" />}
                                </span>
                                <div className="min-w-0">
                                  <p className="line-clamp-2 font-semibold text-on-surface">{p.name}</p>
                                  <p className="text-[12px] text-on-surface-variant">{p.sku}</p>
                                </div>
                              </div>
                            </td>
                            <td>
                              <p className="text-on-surface">{p.brand ?? '—'}</p>
                              <p className="text-[12px] text-on-surface-variant">{p.category ?? '—'}</p>
                            </td>
                            <td className="text-right font-semibold tabular">{v?.price ? `LKR ${fmtMoney(v.price, locale)}` : <span className="text-error">—</span>}</td>
                            <td className="text-right tabular">
                              {v ? v.moq : '—'}
                              {p.variants.some((x) => x.moqOverride !== null) && <Icon name="tune" className="ml-1 !text-[13px] text-[#b07d00]" />}
                            </td>
                            <td>
                              <VisibilityPill p={p} />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <PageNav page={d.page} pageSize={d.pageSize} total={d.total} onPage={setPage} />
              </>
            )}
          </DataState>
        </Panel>

        {wide && <div className="sticky top-[88px] self-start">{editor ?? <Panel><EmptyNote icon="tune" text={t('catalogue.selectProduct')} /></Panel>}</div>}
      </div>

      {!wide && (
        <SlideOver open={!!selected} onClose={() => setSelected(null)} icon="sell" title={selected?.name ?? ''} subtitle={selected ? `${selected.sku} · ${selected.brand ?? ''}` : undefined}>
          {editor}
        </SlideOver>
      )}

      <ReasonDialog
        open={moqDialog}
        title={t('catalogue.defaultTitle')}
        text={t('catalogue.defaultHint')}
        confirmLabel={t('common.save')}
        busy={act.busy}
        error={act.error}
        onClose={() => (setMoqDialog(false), act.setError(null))}
        onConfirm={async (reason) => {
          const r = await act.send('/owner/wholesale/default-moq', 'PUT', { value: Number(moqValue), reason });
          if (r) {
            setMoqDialog(false);
            flash.flash(t('common.saved'));
            void list.reload();
          }
        }}
      >
        <TextField label={t('catalogue.defaultMoq')} type="number" min={0} step={1} value={moqValue} onChange={(e) => setMoqValue(e.target.value)} />
      </ReasonDialog>

      <CategoriesDialog open={catDialog} onClose={() => setCatDialog(false)} cats={cats} onChanged={() => void list.reload()} />
      {flash.node}
    </OwnerPage>
  );
}

function VisibilityPill({ p }: { p: WholesaleProductDto }) {
  const { t } = useOwnerT();
  if (p.onStorefront) return <Pill tone="green" dot>{t('catalogue.visible')}</Pill>;
  if (!p.customerVisible) return <Pill tone="grey" dot>{t('catalogue.hiddenProduct')}</Pill>;
  if (!p.categoryVisible) return <Pill tone="grey" dot>{t('catalogue.hiddenCategory')}</Pill>;
  if (p.status !== 'ACTIVE') return <Pill tone="gold" dot>{t('catalogue.notApproved')}</Pill>;
  return <Pill tone="red" dot>{t('catalogue.unpriced')}</Pill>;
}

function ProductEditor({ product, defaultMoq, onSaved }: { product: WholesaleProductDto; defaultMoq: number; onSaved: (p: WholesaleProductDto) => void }) {
  const { t } = useOwnerT();
  const act = useOwnerAction();
  const [dialog, setDialog] = useState(false);
  return (
    <Panel title={product.name} icon="sell">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <VisibilityPill p={product} />
          <span className="text-[12.5px] text-on-surface-variant">
            {product.sku} · {product.category ?? '—'}
          </span>
        </div>
        <div className="rounded-2xl bg-surface-container-low/80 p-4 dark:bg-white/[0.04]">
          <p className="text-[13px] text-on-surface-variant">{t('catalogue.visibilityHint')}</p>
          <Btn kind={product.customerVisible ? 'ghost' : 'primary'} icon={product.customerVisible ? 'visibility_off' : 'visibility'} className="mt-3" onClick={() => setDialog(true)}>
            {product.customerVisible ? t('catalogue.hideFromStore') : t('catalogue.showOnStore')}
          </Btn>
        </div>
        {product.variants.map((v) => (
          <VariantForm key={v.id} variant={v} defaultMoq={defaultMoq} onSaved={onSaved} />
        ))}
        <p className="flex items-center gap-2 text-[12.5px] text-on-surface-variant">
          <Icon name="lock" className="!text-[14px]" /> {t('catalogue.historicalNote')}
        </p>
      </div>
      <ReasonDialog
        open={dialog}
        title={product.customerVisible ? t('catalogue.hideFromStore') : t('catalogue.showOnStore')}
        text={t('catalogue.visibilityHint')}
        confirmLabel={t('common.confirm')}
        busy={act.busy}
        error={act.error}
        onClose={() => (setDialog(false), act.setError(null))}
        onConfirm={async (reason) => {
          const p = await act.send<WholesaleProductDto>(`/owner/wholesale/products/${product.id}/visibility`, 'PUT', { visible: !product.customerVisible, reason });
          if (p) {
            setDialog(false);
            onSaved(p);
          }
        }}
      />
    </Panel>
  );
}

function VariantForm({ variant: v, defaultMoq, onSaved }: { variant: WholesaleVariantDto; defaultMoq: number; onSaved: (p: WholesaleProductDto) => void }) {
  const { t, locale } = useOwnerT();
  const act = useOwnerAction();
  const initial = {
    price: v.price ?? '',
    unitsPerPack: v.unitsPerPack ? String(v.unitsPerPack) : '',
    packLabel: v.packLabel ?? '',
    useDefault: v.moqOverride === null,
    moq: String(v.moqOverride ?? defaultMoq),
    orderIncrement: String(v.orderIncrement),
  };
  const [f, setF] = useState(initial);
  const [reason, setReason] = useState('');
  const set = (k: keyof typeof f, value: string | boolean) => setF((x) => ({ ...x, [k]: value }));

  const body: Record<string, unknown> = {};
  if (f.price !== initial.price && f.price !== '') body.price = Number(f.price);
  if (f.unitsPerPack !== initial.unitsPerPack) body.unitsPerPack = f.unitsPerPack === '' ? null : Number(f.unitsPerPack);
  if (f.packLabel !== initial.packLabel) body.packLabel = f.packLabel || null;
  if (f.useDefault !== initial.useDefault || (!f.useDefault && f.moq !== initial.moq)) body.moqOverride = f.useDefault ? null : Number(f.moq);
  if (f.orderIncrement !== initial.orderIncrement) body.orderIncrement = Number(f.orderIncrement);
  const changed = Object.keys(body).length > 0;

  const price = Number(f.price || 0);
  const pack = Number(f.unitsPerPack || 0);
  const effectiveMoq = f.useDefault ? defaultMoq : Number(f.moq || 0);

  const save = async () => {
    if (!changed) return act.setError(t('catalogue.noChanges'));
    if (reason.trim().length < 3) return act.setError(t('common.reasonRequired'));
    const p = await act.send<WholesaleProductDto>(`/owner/wholesale/variants/${v.id}`, 'PUT', { ...body, reason: reason.trim() });
    if (p) {
      setReason('');
      onSaved(p);
    }
  };

  return (
    <form
      className="space-y-3 rounded-2xl border border-border p-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="font-semibold text-on-surface">
          {t('catalogue.variant')}: {v.name} <span className="text-[12px] font-normal text-on-surface-variant">({v.sku})</span>
        </p>
        <Pill tone="blue">
          {t('catalogue.sellable')}: {fmtNumber(v.sellable, locale)}
        </Pill>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label={`${t('catalogue.price')} · ${pack >= 2 ? t('catalogue.perPack', { count: pack }) : t('catalogue.perUnit')}`} type="number" min={0.01} step={0.01} value={f.price} onChange={(e) => set('price', e.target.value)} />
        <TextField label={t('catalogue.unitsPerPack')} type="number" min={2} step={1} placeholder={t('catalogue.singleUnits')} value={f.unitsPerPack} onChange={(e) => set('unitsPerPack', e.target.value)} />
        <TextField label={t('catalogue.packLabel')} value={f.packLabel} maxLength={60} onChange={(e) => set('packLabel', e.target.value)} />
        <TextField label={t('catalogue.orderIncrement')} type="number" min={1} step={1} value={f.orderIncrement} onChange={(e) => set('orderIncrement', e.target.value)} />
      </div>
      <div className="rounded-xl bg-surface-container-low/80 p-3 dark:bg-white/[0.04]">
        <label className="flex items-center gap-2 text-[13.5px] font-semibold text-on-surface">
          <input type="checkbox" checked={f.useDefault} onChange={(e) => set('useDefault', e.target.checked)} className="h-4 w-4 accent-[#1756a9]" />
          {t('catalogue.useDefault', { count: defaultMoq })}
        </label>
        {!f.useDefault && <TextField label={t('catalogue.moqOverride')} type="number" min={0} step={1} value={f.moq} onChange={(e) => set('moq', e.target.value)} className="mt-2" />}
        {effectiveMoq === 0 && <p className="mt-2 text-[12.5px] font-semibold text-success">{t('catalogue.moqZero')}</p>}
      </div>
      {price > 0 && (
        <p className="rounded-xl bg-brand-blue/5 px-3 py-2 text-[12.5px] text-on-surface dark:bg-brand-blue/10">
          {pack >= 2 ? t('catalogue.unitPriceIs', { unit: fmtMoney(price / pack, locale), pack, total: fmtMoney(price, locale) }) : t('catalogue.unitOnly', { unit: fmtMoney(price, locale) })}
        </p>
      )}
      <label className="block">
        <span className="text-[13px] font-semibold text-on-surface">{t('common.reason')}</span>
        <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} className="field-well mt-1.5 h-11 w-full rounded-xl px-3.5 text-[14px] text-on-surface focus:outline-none" />
      </label>
      <InlineError message={act.error} />
      <Btn type="submit" kind="primary" icon="save" busy={act.busy} disabled={!changed}>
        {t('catalogue.saveVariant')}
      </Btn>
    </form>
  );
}

function CategoriesDialog({ open, onClose, cats, onChanged }: { open: boolean; onClose: () => void; cats: ReturnType<typeof useOwnerQuery<CategoryVisibilityDto[]>>; onChanged: () => void }) {
  const { t } = useOwnerT();
  const act = useOwnerAction();
  const [target, setTarget] = useState<CategoryVisibilityDto | null>(null);
  return (
    <>
      <SlideOver open={open} onClose={onClose} icon="category" title={t('catalogue.categoriesTitle')} subtitle={t('catalogue.categoriesHint')}>
        <DataState query={cats}>
          {(list) => (
            <ul className="space-y-2">
              {list.map((c) => (
                <li key={c.id} className="flex items-center gap-3 rounded-2xl border border-border px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-on-surface">{c.name}</p>
                    <p className="text-[12px] text-on-surface-variant">
                      {c.group ?? '—'} · {t('inventory.products', { count: c.products })}
                    </p>
                  </div>
                  <button type="button" role="switch" aria-checked={c.customerVisible} aria-label={c.name} onClick={() => setTarget(c)} className={`pref-switch relative h-7 w-12 shrink-0 rounded-full transition ${c.customerVisible ? 'bg-brand-blue' : 'bg-outline-variant'}`}>
                    <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${c.customerVisible ? 'left-6' : 'left-1'}`} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </DataState>
      </SlideOver>
      <ReasonDialog
        open={!!target}
        title={target ? `${target.name}: ${target.customerVisible ? t('catalogue.hideFromStore') : t('catalogue.showOnStore')}` : ''}
        confirmLabel={t('common.confirm')}
        busy={act.busy}
        error={act.error}
        onClose={() => (setTarget(null), act.setError(null))}
        onConfirm={async (reason) => {
          if (!target) return;
          const r = await act.send<CategoryVisibilityDto[]>(`/owner/wholesale/categories/${target.id}/visibility`, 'PUT', { visible: !target.customerVisible, reason });
          if (r) {
            cats.setData(r);
            setTarget(null);
            onChanged();
          }
        }}
      />
    </>
  );
}
