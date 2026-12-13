'use client';
/* eslint-disable @next/next/no-img-element */
import {
  formatLkr,
  lineTotal,
  LOW_STOCK_QTY,
  MAX_COMPARE,
  orderVariant,
  type Paginated,
  type ProductDto,
  type ProductFacetsDto,
  type ProductVariantDto,
  minimumQuantity,
} from '@bossone/shared';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '@/i18n/provider';
import { apiFetch } from '@/lib/api';
import { compareStore, useCompare, type CompareItem } from '@/lib/compare';
import { QtyStepper } from '../account/shopping-bits';
import { Portal, useOverlay } from '../overlay';
import { useDebounced } from '../pager';
import { useShop } from '../shop-context';
import { Icon } from '../ui';
import { qtyRules, canOrderNow } from '@/lib/wholesale';

type Loaded = Record<string, ProductDto | 'missing'>;

interface Row {
  key: string;
  label: string;
  /** Plain values, used for "highlight differences". */
  values: (string | null)[];
  render?: (p: ProductDto, v: ProductVariantDto | null, i: number) => React.ReactNode;
  strong?: boolean;
}

/**
 * Product comparison (design H16): up to three products side by side with their details, wholesale
 * price, minimum order, stock and a quick "add to cart" for each. The picks live in the compare
 * tray, so they follow the customer around the shop; /compare?ids=a,b,c opens a shared comparison.
 */
export function CompareView() {
  const { t } = useT();
  const picks = useCompare();
  const [loaded, setLoaded] = useState<Loaded>({});
  const [variantFor, setVariantFor] = useState<Record<string, string>>({});
  const [picker, setPicker] = useState<{ replace: string | null } | null>(null);
  const [onlyDiff, setOnlyDiff] = useState(false);
  const fromLink = useRef(false);

  // A shared link (?ids=) fills the tray once.
  useEffect(() => {
    if (fromLink.current) return;
    fromLink.current = true;
    const ids = new URLSearchParams(window.location.search).get('ids')?.split(',').filter(Boolean).slice(0, MAX_COMPARE) ?? [];
    if (!ids.length || ids.join(',') === compareStore.get().map((x) => x.id).join(',')) return;
    Promise.all(ids.map((id) => apiFetch<ProductDto>(`/products/${id}`).catch(() => null))).then((ps) => {
      const found = ps.filter((p): p is ProductDto => !!p);
      if (found.length) compareStore.set(found.map(toItem));
    });
  }, []);

  // Keep the address shareable.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (picks.length) url.searchParams.set('ids', picks.map((p) => p.id).join(','));
    else url.searchParams.delete('ids');
    window.history.replaceState(window.history.state, '', url);
  }, [picks]);

  // Load the products that are not loaded yet.
  useEffect(() => {
    for (const p of picks) {
      if (loaded[p.id]) continue;
      apiFetch<ProductDto>(`/products/${p.id}`)
        .then((prod) => setLoaded((m) => ({ ...m, [p.id]: prod })))
        .catch(() => setLoaded((m) => ({ ...m, [p.id]: 'missing' })));
    }
  }, [picks, loaded]);

  const slots: (CompareItem | null)[] = [...picks, ...Array(MAX_COMPARE - picks.length).fill(null)];
  const products = picks.map((p) => loaded[p.id]).filter((p): p is ProductDto => !!p && p !== 'missing');
  const variantOf = (p: ProductDto): ProductVariantDto | null =>
    p.variants.find((v) => v.id === variantFor[p.id]) ?? orderVariant(p) ?? p.variants[0] ?? null;

  const sections = useMemo(() => buildSections(t, products, variantOf), [t, products, variantFor]); // eslint-disable-line react-hooks/exhaustive-deps
  const cols = picks.length;

  return (
    <div className="mx-auto max-w-[1280px] px-4 pb-16 pt-6 md:px-6 md:pt-8">
      <nav aria-label={t('accountNav.breadcrumb')} className="hidden items-center gap-1 text-[13px] text-on-surface-variant sm:flex">
        <Link href="/" className="hover:text-brand-blue">{t('accountNav.home')}</Link>
        <Icon name="chevron_right" className="!text-[15px]" />
        <Link href="/products" className="hover:text-brand-blue">{t('nav.shopAll')}</Link>
        <Icon name="chevron_right" className="!text-[15px]" />
        <span aria-current="page" className="font-semibold text-on-surface">{t('compare.title')}</span>
      </nav>

      <header className="mt-3 flex flex-col gap-3 sm:mt-4 sm:gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="page-title text-[25px] sm:text-[32px]">{t('compare.title')}</h1>
          <p className="mt-1 hidden max-w-[620px] text-[15.5px] leading-7 text-on-surface-variant sm:block">{t('compare.subtitle')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span aria-live="polite" className="chip-in inline-flex items-center gap-1.5 rounded-full bg-brand-blue-soft px-3 py-1.5 text-[12.5px] font-semibold text-brand-blue">
            <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-brand-blue" /> {t('compare.selected', { count: cols, max: MAX_COMPARE })}
          </span>
          {cols > 1 && (
            <label className="check-row inline-flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-[13.5px] font-semibold text-on-surface">
              <input type="checkbox" className="sr-only" checked={onlyDiff} onChange={(e) => setOnlyDiff(e.target.checked)} />
              <span className={`check-box ${onlyDiff ? 'is-on' : ''}`} aria-hidden="true">{onlyDiff && <Icon name="check" className="check-draw !text-[15px] text-white" />}</span>
              {t('compare.onlyDiff')}
            </label>
          )}
          {cols > 0 && (
            <button type="button" onClick={() => compareStore.clear()} className="ghost-btn btn-press inline-flex h-10 items-center gap-1.5 rounded-xl px-3.5 text-[13.5px] font-semibold">
              <Icon name="refresh" className="!text-[17px]" /> {t('compare.clear')}
            </button>
          )}
          <button
            type="button"
            onClick={() => setPicker({ replace: null })}
            disabled={cols >= MAX_COMPARE}
            className="btn-press inline-flex h-10 items-center gap-1.5 rounded-xl bg-brand-blue px-4 text-[13.5px] font-semibold text-on-brand-blue disabled:opacity-50"
          >
            <Icon name="add" className="!text-[18px]" /> {t('compare.addProduct')}
          </button>
        </div>
      </header>

      {cols === 0 ? (
        <div className="surface-card rise-in mt-8 flex flex-col items-center rounded-3xl px-6 py-14 text-center">
          <span className="float-y flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-blue-soft text-brand-blue">
            <Icon name="compare_arrows" className="!text-[32px]" />
          </span>
          <p className="mt-4 text-title-lg text-on-surface">{t('compare.emptyTitle')}</p>
          <p className="mt-1 max-w-md text-body-md text-on-surface-variant">{t('compare.emptyText', { max: MAX_COMPARE })}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button type="button" onClick={() => setPicker({ replace: null })} className="btn-press inline-flex h-11 items-center gap-2 rounded-xl bg-brand-blue px-5 text-label-lg text-on-brand-blue">
              <Icon name="add" className="!text-[18px]" /> {t('compare.addProduct')}
            </button>
            <Link href="/products" className="ghost-btn btn-press inline-flex h-11 items-center gap-2 rounded-xl px-5 text-label-lg">
              <Icon name="storefront" className="!text-[18px]" /> {t('nav.shopAll')}
            </Link>
          </div>
        </div>
      ) : (
        <>
        <div className="compare-mobile mt-4 space-y-4 md:hidden" aria-label={t('compare.title')}>
          <section>
            <div
              className={`grid gap-2 ${cols === 1 ? 'grid-cols-1' : cols === 2 ? 'grid-cols-[repeat(2,minmax(165px,1fr))] overflow-x-auto pb-2' : 'grid-cols-[repeat(3,minmax(165px,1fr))] overflow-x-auto pb-2'}`}
              {...(cols > 1 ? { role: 'region', tabIndex: 0, 'aria-label': t('compare.selected', { count: cols, max: MAX_COMPARE }) } : {})}
            >
              {picks.map((item, index) => {
                const product = loaded[item.id];
                return (
                  <article key={item.id} className="flex min-w-0 flex-col rounded-2xl border border-border bg-surface-container-lowest p-2">
                    <ProductHead
                      item={item}
                      product={product}
                      variantId={product && product !== 'missing' ? variantOf(product)?.id ?? null : null}
                      onVariant={(vid) => setVariantFor((current) => ({ ...current, [item.id]: vid }))}
                      onReplace={() => setPicker({ replace: item.id })}
                      index={index}
                      showTopRemove={false}
                    />
                    {product && product !== 'missing' ? <QuickOrder product={product} variant={variantOf(product)} compact /> : product === 'missing' ? null : <div className="skeleton mt-2 h-36 rounded-2xl" />}
                  </article>
                );
              })}
            </div>
          </section>

          {sections.map((section) => {
            const rows = onlyDiff ? section.rows.filter((row) => differs(row.values)) : section.rows;
            if (!rows.length) return null;
            return (
              <section key={section.key} className="overflow-hidden rounded-2xl border border-border bg-surface-container-lowest">
                <h2 className="flex items-center gap-2 border-b border-border bg-brand-blue-soft/60 px-3 py-2.5 text-[12px] font-bold uppercase tracking-[0.06em] text-on-surface">
                  <Icon name={section.icon} className="!text-[17px] text-brand-blue" /> {section.title}
                </h2>
                <div className="divide-y divide-border">
                  {rows.map((row) => (
                    <div key={row.key} className={`px-3 py-3 ${cols > 1 && differs(row.values) ? 'bg-[rgb(var(--c-gold-rgb)/0.07)]' : ''}`}>
                      <h3 className="mb-2 text-[12px] font-semibold text-on-surface-variant">{row.label}</h3>
                      <div
                        className={`grid gap-2 ${cols === 1 ? 'grid-cols-1' : cols === 2 ? 'grid-cols-[repeat(2,minmax(165px,1fr))] overflow-x-auto pb-1' : 'grid-cols-[repeat(3,minmax(165px,1fr))] overflow-x-auto pb-1'}`}
                        {...(cols > 1 ? { role: 'region', tabIndex: 0, 'aria-label': row.label } : {})}
                      >
                        {picks.map((item, index) => {
                          const product = loaded[item.id];
                          const valueIndex = products.findIndex((candidate) => candidate.id === item.id);
                          return (
                            <div key={item.id} className={`min-w-0 rounded-xl bg-surface-container-low px-2.5 py-2 text-[13px] ${cols > 1 ? 'min-w-[165px]' : ''} ${row.strong ? 'font-semibold text-on-surface' : 'text-on-surface'}`}>
                              <span className="mb-1 block truncate text-[10px] font-semibold text-on-surface-variant">{item.name}</span>
                              {!product ? <span className="skeleton block h-4 w-20 rounded" /> : product === 'missing' ? <span className="text-outline">—</span> : row.render ? row.render(product, variantOf(product), index) : row.values[valueIndex] ?? <span className="text-outline">—</span>}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}

        </div>

        <div className="compare-sheet surface-card rise-in mt-6 hidden overflow-hidden rounded-3xl md:block">
          <div className="overflow-x-auto">
            <table className="compare-table w-full min-w-[760px] border-collapse text-left">
              <colgroup>
                <col className="w-[220px]" />
                {slots.map((_, i) => <col key={i} />)}
              </colgroup>
              <thead>
                <tr>
                  <th scope="col" className="sticky-col align-bottom p-5">
                    <p className="text-[11.5px] font-bold uppercase tracking-[0.1em] text-brand-blue">{t('compare.criteriaEyebrow')}</p>
                    <p className="mt-1 font-display text-[22px] font-bold leading-tight text-on-surface">{t('compare.criteria')}</p>
                    <p className="mt-1 text-[13px] text-on-surface-variant">{t('compare.criteriaText')}</p>
                  </th>
                  {slots.map((s, i) => (
                    <th key={s?.id ?? `empty-${i}`} scope="col" className="p-3 align-top font-normal">
                      {s ? (
                        <ProductHead
                          item={s}
                          product={loaded[s.id]}
                          variantId={loaded[s.id] && loaded[s.id] !== 'missing' ? variantOf(loaded[s.id] as ProductDto)?.id ?? null : null}
                          onVariant={(vid) => setVariantFor((m) => ({ ...m, [s.id]: vid }))}
                          onReplace={() => setPicker({ replace: s.id })}
                          index={i}
                        />
                      ) : (
                        <EmptySlot onAdd={() => setPicker({ replace: null })} />
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              {sections.map((sec) => {
                const rows = onlyDiff ? sec.rows.filter((r) => differs(r.values)) : sec.rows;
                if (!rows.length) return null;
                return (
                  <tbody key={sec.key}>
                    <tr className="compare-section">
                      <th colSpan={MAX_COMPARE + 1} scope="colgroup" className="px-5 py-3">
                        <span className="flex items-center gap-2 text-[13px] font-bold uppercase tracking-[0.08em] text-on-surface">
                          <Icon name={sec.icon} className="!text-[18px] text-brand-blue" /> {sec.title}
                        </span>
                      </th>
                    </tr>
                    {rows.map((r) => (
                      <tr key={r.key} className={`compare-row ${cols > 1 && differs(r.values) ? 'is-diff' : ''}`}>
                        <th scope="row" className="sticky-col px-5 py-3 text-[13px] font-semibold text-on-surface-variant">{r.label}</th>
                        {slots.map((s, i) => {
                          const p = s ? loaded[s.id] : null;
                          return (
                            <td key={s?.id ?? `e${i}`} className={`px-4 py-3 text-[14px] ${r.strong ? 'font-semibold text-on-surface' : 'text-on-surface'}`}>
                              {!s ? (
                                <span className="text-outline">—</span>
                              ) : !p ? (
                                <span className="skeleton block h-4 w-24 rounded" />
                              ) : p === 'missing' ? (
                                <span className="text-outline">—</span>
                              ) : r.render ? (
                                r.render(p, variantOf(p), i)
                              ) : (
                                r.values[products.indexOf(p)] ?? <span className="text-outline">—</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                );
              })}
              <tbody>
                <tr className="compare-order">
                  <th scope="row" className="sticky-col px-5 py-5 align-top">
                    <p className="text-[11.5px] font-bold uppercase tracking-[0.1em] text-brand-blue">{t('compare.quickEyebrow')}</p>
                    <p className="mt-1 font-display text-[19px] font-bold text-on-surface">{t('compare.quickTitle')}</p>
                    <p className="mt-1 text-[13px] text-on-surface-variant">{t('compare.quickText')}</p>
                  </th>
                  {slots.map((s, i) => {
                    const p = s ? loaded[s.id] : null;
                    return (
                      <td key={s?.id ?? `q${i}`} className="p-3 align-top">
                        {p && p !== 'missing' ? (
                          <QuickOrder product={p} variant={variantOf(p)} />
                        ) : (
                          <div className="flex h-full min-h-[150px] flex-col items-center justify-center rounded-2xl border border-dashed border-border px-4 text-center text-[12.5px] text-on-surface-variant">
                            <Icon name="add_shopping_cart" className="!text-[26px] text-outline" />
                            <span className="mt-1">{t('compare.quickEmpty')}</span>
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        </>
      )}

      {picker && (
        <PickerDrawer
          replace={picker.replace}
          inList={new Set(picks.map((p) => p.id))}
          full={picks.length >= MAX_COMPARE}
          onClose={() => setPicker(null)}
        />
      )}
    </div>
  );
}

/* ---------------- Column header ---------------- */

function ProductHead({
  item,
  product,
  variantId,
  onVariant,
  onReplace,
  index,
  showTopRemove = true,
}: {
  item: CompareItem;
  product: ProductDto | 'missing' | undefined;
  variantId: string | null;
  onVariant: (id: string) => void;
  onReplace: () => void;
  index: number;
  showTopRemove?: boolean;
}) {
  const { t } = useT();
  const p = product && product !== 'missing' ? product : null;
  const priced = p?.variants.filter((v) => v.price !== null) ?? [];
  return (
    <div className="compare-head rise-in relative flex h-full flex-col rounded-2xl p-3" style={{ animationDelay: `${index * 70}ms` }}>
      {showTopRemove && (
        <button
          type="button"
          onClick={() => compareStore.remove(item.id)}
          aria-label={`${t('compare.remove')}: ${item.name}`}
          className="hdr-btn absolute right-2 top-2 z-[1] flex h-8 w-8 items-center justify-center rounded-lg"
        >
          <Icon name="close" className="!text-[17px]" />
        </button>
      )}
      <Link href={`/products/${item.id}`} className="thumb mx-auto h-28 w-full items-center justify-center overflow-hidden rounded-xl bg-white">
        {item.image ? <img src={item.image} alt="" className="h-full w-full object-contain p-2" /> : <Icon name="inventory_2" className="!text-[34px] text-outline" />}
      </Link>
      {p?.category && <span className="mt-3 self-start rounded-full bg-brand-blue-soft px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.08em] text-brand-blue">{p.category.name}</span>}
      {p?.brand && <p className="mt-2 text-[11.5px] font-bold uppercase tracking-[0.08em] text-on-surface-variant">{p.brand.name}</p>}
      <Link href={`/products/${item.id}`} className="mt-0.5 line-clamp-2 text-[15px] font-bold leading-snug text-on-surface hover:text-brand-blue">
        {item.name}
      </Link>
      {product === 'missing' && <p className="mt-1 text-[12.5px] text-error">{t('compare.missing')}</p>}
      {priced.length > 1 && (
        <label className="mt-2 block">
          <span className="sr-only">{t('compare.variant')}</span>
          <select
            value={variantId ?? ''}
            onChange={(e) => onVariant(e.target.value)}
            className="field-well h-9 w-full rounded-lg px-2 text-[13px] font-semibold text-on-surface outline-none"
          >
            {priced.map((v) => <option key={v.id} value={v.id}>{v.packLabel ?? v.name}</option>)}
          </select>
        </label>
      )}
      <div className="mt-auto flex items-center justify-between gap-2 pt-3 text-[12.5px] font-semibold">
        <button type="button" onClick={onReplace} className="inline-flex items-center gap-1 text-brand-blue hover:underline">
          <Icon name="swap_vert" className="!text-[15px]" /> {t('compare.replace')}
        </button>
        <button type="button" onClick={() => compareStore.remove(item.id)} className="inline-flex items-center gap-1 text-error hover:underline">
          <Icon name="delete" className="!text-[15px]" /> {t('compare.removeShort')}
        </button>
      </div>
    </div>
  );
}

function EmptySlot({ onAdd }: { onAdd: () => void }) {
  const { t } = useT();
  return (
    <div className="flex h-full min-h-[250px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-brand-blue/25 p-4 text-center">
      <span className="float-y flex h-14 w-14 items-center justify-center rounded-full bg-brand-blue-soft text-brand-blue">
        <Icon name="add" className="!text-[26px]" />
      </span>
      <p className="mt-3 font-display text-[16px] font-bold text-on-surface">{t('compare.emptySlot')}</p>
      <p className="mt-1 text-[12.5px] text-on-surface-variant">{t('compare.emptySlotText', { max: MAX_COMPARE })}</p>
      <button type="button" onClick={onAdd} className="btn-press mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-blue px-3 text-[13px] font-semibold text-on-brand-blue">
        <Icon name="add" className="!text-[16px]" /> {t('compare.addProduct')}
      </button>
    </div>
  );
}

/* ---------------- Quick order ---------------- */

function QuickOrder({ product, variant: v, compact = false }: { product: ProductDto; variant: ProductVariantDto | null; compact?: boolean }) {
  const { t } = useT();
  const { addToCart } = useShop();
  const rules = v ? qtyRules(v) : { min: 1, step: 1, max: 1 };
  const [qty, setQty] = useState(rules.min);
  const [busy, setBusy] = useState(false);
  useEffect(() => setQty(rules.min), [v?.id, rules.min]);
  if (!v || v.price === null) return <p className="text-[13px] text-on-surface-variant">{t('compare.notPriced')}</p>;
  const canOrder = canOrderNow(v) && product.status === 'ACTIVE';
  return (
    <div className={`quick-order ${compact ? 'mt-2 rounded-xl p-2' : 'rounded-2xl p-3'}`}>
      {compact ? (
        <>
          <div className="flex items-start justify-between gap-1 text-[11px] font-semibold text-on-surface-variant">
            <span className="min-w-0">{t('compare.rowPrice')}</span>
            <span className="shrink-0 text-right font-bold text-on-surface">{formatLkr(v.price, 'Rs.')}{v.unitsPerPack ? ` / ${t('regular.packs')}` : ` / ${t('regular.units')}`}</span>
          </div>
          <div className="mt-1 flex items-start justify-between gap-1 text-[11px] text-on-surface-variant">
            <span>{t('compare.rowMoq')}</span>
            <span className="text-right font-semibold text-on-surface">{v.moq <= 0 ? t('product.noMinimum') : `${v.moq} ${v.unitsPerPack ? t('regular.packs') : t('regular.units')}`}</span>
          </div>
        </>
      ) : (
        <div className="flex items-center justify-between text-[12px] font-semibold text-on-surface-variant">
          <span>{v.moq <= 0 ? t('product.noMinimum') : t('compare.moqShort', { count: v.moq })}</span>
          <span>{v.unitsPerPack ? t('regular.packs') : t('regular.units')}</span>
        </div>
      )}
      <div className="mt-2 flex justify-center">
        <QtyStepper value={qty} min={rules.min} step={rules.step} max={canOrder ? rules.max : undefined} onChange={setQty} disabled={!canOrder} label={t('regular.qtyLabel', { name: product.name })} />
      </div>
      <p className={`mt-2 flex justify-between ${compact ? 'items-start gap-1 text-[12px]' : 'items-center text-[13px]'}`}>
        <span className="text-on-surface-variant">{t('compare.lineEst')}</span>
        <span className="font-bold text-brand-blue tabular">{formatLkr(lineTotal(v.price, v.tiers, qty), 'Rs.')}</span>
      </p>
      <button
        type="button"
        disabled={!canOrder || busy}
        onClick={async () => {
          setBusy(true);
          try {
            await addToCart(v.id, qty, product.name);
          } finally {
            setBusy(false);
          }
        }}
        className={`btn-press mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-navy font-semibold text-white disabled:opacity-50 dark:bg-[#2f78db] ${compact ? 'min-h-10 px-1.5 text-center text-[12px] leading-tight' : 'h-10 text-[13.5px]'}`}
      >
        <Icon name={busy ? 'progress_activity' : 'add_shopping_cart'} className={`!text-[18px] ${busy ? 'animate-spin' : ''}`} />
        {canOrder ? t('compare.addToCart') : t('regular.currentlyUnavailable')}
      </button>
    </div>
  );
}

/* ---------------- Picker drawer ---------------- */

function PickerDrawer({ replace, inList, full, onClose }: { replace: string | null; inList: Set<string>; full: boolean; onClose: () => void }) {
  const { t } = useT();
  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim(), 300);
  const [category, setCategory] = useState('');
  const [cats, setCats] = useState<ProductFacetsDto['categories']>([]);
  const [results, setResults] = useState<ProductDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLInputElement>(null);
  const req = useRef(0);
  useOverlay(true, onClose);

  useEffect(() => {
    box.current?.focus();
    apiFetch<ProductFacetsDto>('/products/facets')
      .then((f) => setCats([...f.categories].sort((a, b) => b.count - a.count).slice(0, 6)))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const id = ++req.current;
    const params = new URLSearchParams({ pageSize: '16' });
    if (q) params.set('q', q);
    if (category) params.set('category', category);
    apiFetch<Paginated<ProductDto>>(`/products?${params}`)
      .then((r) => id === req.current && (setResults(r.items), setError(null)))
      .catch((e: Error) => id === req.current && setError(e.message));
  }, [q, category]);

  const slot = replace ? [...inList].indexOf(replace) + 1 : Math.min(inList.size + 1, MAX_COMPARE);
  function pick(p: ProductDto) {
    const item = toItem(p);
    if (replace) compareStore.replace(replace, item);
    else compareStore.add(item);
    onClose();
  }

  return (
    <Portal>
      <div className="fixed inset-0 z-[90]" role="dialog" aria-modal="true" aria-labelledby="compare-picker-title">
        <button type="button" className="overlay-in scrim absolute inset-0 " aria-label={t('common.close')} onClick={onClose} />
        <div className="panel-in absolute inset-y-0 right-0 flex w-[min(100vw,440px)] flex-col bg-surface-container-lowest shadow-2xl">
          <div className="panel-head relative px-6 pb-4 pt-6">
            <button type="button" onClick={onClose} className="hdr-btn absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-xl" aria-label={t('common.close')}>
              <Icon name="close" />
            </button>
            <h2 id="compare-picker-title" className="flex items-center gap-2 pr-12 font-display text-[22px] font-bold text-on-surface">
              <Icon name="compare_arrows" className="text-brand-blue" /> {replace ? t('compare.pickerReplace') : t('compare.pickerTitle', { slot })}
            </h2>
            <p className="mt-1 text-[13.5px] text-on-surface-variant">{t('compare.pickerText')}</p>
          </div>
          <div className="space-y-3 border-b border-border px-6 pb-4">
            <label className="field-well flex h-11 items-center gap-2 rounded-xl px-3.5">
              <Icon name="search" className="!text-[19px] text-on-surface-variant" />
              <span className="sr-only">{t('compare.pickerSearch')}</span>
              <input
                ref={box}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('compare.pickerSearch')}
                className="h-full min-w-0 flex-1 bg-transparent text-[15px] text-on-surface outline-none placeholder:text-on-surface-variant"
              />
            </label>
            <div className="no-scrollbar flex gap-2 overflow-x-auto">
              {[{ slug: '', name: t('regular.drawerAll') }, ...cats].map((c) => (
                <button
                  key={c.slug || 'all'}
                  type="button"
                  aria-pressed={category === c.slug}
                  onClick={() => setCategory(c.slug)}
                  className={`shrink-0 rounded-full border px-3 py-1 text-[13px] font-semibold transition ${category === c.slug ? 'border-brand-blue bg-brand-blue text-on-brand-blue' : 'border-border text-on-surface-variant hover:border-brand-blue hover:text-brand-blue'}`}
                >
                  {c.name}
                </button>
              ))}
            </div>
          </div>
          <div className="flex-1 overflow-y-auto px-6 py-4">
            {error && <p role="alert" className="rounded-xl bg-error-container px-3 py-2 text-[13.5px] text-on-error-container">{error}</p>}
            {!results ? (
              <div className="space-y-3">{Array.from({ length: 4 }, (_, i) => <div key={i} className="skeleton h-20 rounded-2xl" />)}</div>
            ) : results.length === 0 ? (
              <p className="py-10 text-center text-body-md text-on-surface-variant">{t('regular.drawerEmpty')}</p>
            ) : (
              <ul className="space-y-2.5">
                {results.map((p) => {
                  const v = orderVariant(p);
                  const already = inList.has(p.id);
                  return (
                    <li key={p.id} className="pick-row flex items-center gap-3 rounded-2xl p-3">
                      <span className="thumb h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white">
                        {p.imageUrls[0] ? <img src={p.imageUrls[0]} alt="" loading="lazy" className="h-full w-full object-contain p-1" /> : <Icon name="inventory_2" className="text-outline" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        {p.brand && <span className="block truncate text-[11px] font-bold uppercase tracking-[0.08em] text-brand-blue">{p.brand.name}</span>}
                        <span className="block line-clamp-2 text-[14px] font-semibold leading-snug text-on-surface">{p.name}</span>
                        {v?.price && (
                          <span className="block text-[12.5px] text-on-surface-variant">
                            <strong className="text-on-surface">{formatLkr(v.price, 'Rs.')}</strong> / {v.packLabel ?? (v.unitsPerPack ? t('regular.packs') : t('regular.units'))}
                          </span>
                        )}
                      </span>
                      <button
                        type="button"
                        disabled={already || (!replace && full)}
                        onClick={() => pick(p)}
                        className="btn-press inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-brand-blue px-3 text-[12.5px] font-semibold text-on-brand-blue disabled:bg-surface-container disabled:text-on-surface-variant"
                      >
                        {already ? <><Icon name="check" className="!text-[15px]" /> {t('compare.inList')}</> : <><Icon name="add" className="!text-[15px]" /> {t('compare.pick')}</>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </Portal>
  );
}

/* ---------------- Rows ---------------- */

function toItem(p: ProductDto): CompareItem {
  return { id: p.id, name: p.name, image: p.imageUrls[0] ?? null };
}

function differs(values: (string | null)[]): boolean {
  return new Set(values.map((v) => (v ?? '').trim().toLowerCase())).size > 1;
}

function buildSections(t: ReturnType<typeof useT>['t'], products: ProductDto[], variantOf: (p: ProductDto) => ProductVariantDto | null) {
  const vs = products.map(variantOf);
  const sellingUnit = (v: ProductVariantDto | null) => (v ? (v.unitsPerPack ? t('compare.packOf', { count: v.unitsPerPack }) : t('compare.singleUnit')) : null);
  const attrKeys = [...new Set(vs.flatMap((v) => Object.keys(v?.attributes ?? {})))].slice(0, 6);
  const priceText = (v: ProductVariantDto | null) => (v?.price ? formatLkr(v.price, 'Rs.') : null);
  const atMoq = (v: ProductVariantDto | null) => (v?.price ? lineTotal(v.price, v.tiers, minimumQuantity(v.moq, v.orderIncrement)) : null);

  const details: Row[] = [
    { key: 'brand', label: t('compare.rowBrand'), values: products.map((p) => p.brand?.name ?? null), strong: true },
    { key: 'category', label: t('compare.rowCategory'), values: products.map((p) => p.category?.name ?? null) },
    { key: 'type', label: t('compare.rowType'), values: products.map((p) => p.typeLabel) },
    { key: 'size', label: t('compare.rowSize'), values: vs.map((v) => v?.packLabel ?? v?.name ?? null), strong: true },
    ...attrKeys.map<Row>((k) => ({ key: `attr-${k}`, label: k.charAt(0).toUpperCase() + k.slice(1), values: vs.map((v) => (v?.attributes?.[k] != null ? String(v.attributes[k]) : null)) })),
    { key: 'summary', label: t('compare.rowSummary'), values: products.map((p) => p.summary ?? null) },
    { key: 'sku', label: t('compare.rowSku'), values: vs.map((v, i) => v?.sku ?? products[i].sku) },
  ];

  const pricing: Row[] = [
    {
      key: 'price',
      label: t('compare.rowPrice'),
      values: vs.map(priceText),
      render: (_p, v) =>
        v?.price ? (
          <span>
            <span className="font-display text-[20px] font-bold text-brand-blue tabular">{formatLkr(v.price, 'Rs.')}</span>
            <span className="text-[12.5px] text-on-surface-variant"> {v.unitsPerPack ? t('regular.perPack') : t('regular.perUnit')}</span>
          </span>
        ) : (
          <span className="text-on-surface-variant">{t('compare.notPriced')}</span>
        ),
    },
    { key: 'unit', label: t('compare.rowUnit'), values: vs.map(sellingUnit) },
    {
      key: 'moq',
      label: t('compare.rowMoq'),
      values: vs.map((v) => (v ? String(v.moq) : null)),
      render: (_p, v) => (v ? <span className="rounded-md bg-brand-blue-soft px-2 py-0.5 text-[12.5px] font-bold text-brand-blue">{v.moq <= 0 ? t('product.noMinimum') : v.unitsPerPack ? t('regular.minPacks', { count: v.moq }) : t('regular.minUnits', { count: v.moq })}</span> : '—'),
    },
    {
      key: 'tiers',
      label: t('compare.rowTiers'),
      values: vs.map((v) => (v?.tiers.length ? v.tiers.map((x) => `${x.minQty}:${x.unitPrice}`).join('|') : null)),
      render: (_p, v) =>
        v?.tiers.length ? (
          <ul className="space-y-0.5 text-[13px]">
            {v.tiers.map((x) => (
              <li key={x.minQty}>
                {t('compare.tierFrom', { count: x.minQty })} <strong className="tabular">{formatLkr(x.unitPrice, 'Rs.')}</strong>
              </li>
            ))}
          </ul>
        ) : (
          <span className="text-[13px] text-on-surface-variant">{t('compare.noTiers')}</span>
        ),
    },
    {
      key: 'atMoq',
      label: t('compare.rowAtMoq'),
      values: vs.map((v) => (atMoq(v) !== null ? String(atMoq(v)) : null)),
      render: (_p, v) => {
        const total = atMoq(v);
        return total !== null && v ? (
          <span>
            <strong className="tabular">{formatLkr(total, 'Rs.')}</strong>{' '}
            <span className="text-[12px] text-on-surface-variant">({t('compare.forQty', { count: minimumQuantity(v.moq, v.orderIncrement) })})</span>
          </span>
        ) : (
          '—'
        );
      },
      strong: true,
    },
  ];

  const stock: Row[] = [
    {
      key: 'availability',
      label: t('compare.rowAvailability'),
      values: vs.map((v) => (v ? (canOrderNow(v) ? 'in' : 'out') : null)),
      render: (_p, v) =>
        v && canOrderNow(v) ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-success-container px-2 py-0.5 text-[12px] font-semibold text-success"><span className="h-1.5 w-1.5 rounded-full bg-success-dot" />{t('regular.available')}</span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full bg-error-container px-2 py-0.5 text-[12px] font-semibold text-on-error-container"><span className="h-1.5 w-1.5 rounded-full bg-error" />{v?.restockNote ? t('regular.restockOn', { note: v.restockNote }) : t('regular.unavailable')}</span>
        ),
    },
    {
      key: 'level',
      label: t('compare.rowLevel'),
      values: vs.map((v) => (v ? (v.available <= 0 ? '0' : v.available <= LOW_STOCK_QTY ? 'low' : 'ok') : null)),
      render: (_p, v) =>
        !v || v.available <= 0 ? (
          <span className="text-on-surface-variant">{t('compare.levelOut')}</span>
        ) : v.available <= LOW_STOCK_QTY ? (
          <span className="font-semibold text-[#9a6a00] dark:text-gold">{t('regular.lowStock', { count: v.available })}</span>
        ) : (
          <span className="inline-flex items-center gap-1"><Icon name="verified" className="!text-[16px] text-brand-blue" /> {t('compare.levelGood')}</span>
        ),
    },
    { key: 'dispatch', label: t('compare.rowDispatch'), values: products.map((p) => p.dispatchNote ?? null) },
  ];

  return [
    { key: 'a', title: t('compare.sectionA'), icon: 'science', rows: details.filter((r) => r.values.some(Boolean)) },
    { key: 'b', title: t('compare.sectionB'), icon: 'payments', rows: pricing },
    { key: 'c', title: t('compare.sectionC'), icon: 'inventory', rows: stock.filter((r) => r.key !== 'dispatch' || r.values.some(Boolean)) },
  ] as { key: string; title: string; icon: string; rows: Row[] }[];
}
