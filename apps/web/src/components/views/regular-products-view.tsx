'use client';
/* eslint-disable @next/next/no-img-element */
import {
  formatLkr,
  lineTotal,
  MAX_REGULAR_PRODUCTS,
  orderVariant,
  suggestedQuantity,
  type Paginated,
  type ProductDto,
  type ProductFacetsDto,
  type RegularItemDto,
  type RegularListDto,
  type ReorderResultDto,
} from '@bossone/shared';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '@/i18n/provider';
import { apiFetch } from '@/lib/api';
import { Breadcrumbs, minOrderLines, ProductThumb, QtyStepper, ShoppingTabs, StockPill, unitKey } from '../account/shopping-bits';
import { PageSkeleton } from '../customer-gate';
import { Portal, useAnchoredMenu, useOutsidePress, useOverlay } from '../overlay';
import { useDebounced } from '../pager';
import { useShop } from '../shop-context';
import { Icon } from '../ui';
import { CompactSearch } from '../compact-search';
import { ResponsiveFilterSheet } from '../responsive-filter-sheet';
import { FilterChip, LoadFailed, SelectWell } from './orders-view';
import { qtyRules } from '@/lib/wholesale';

type Segment = 'all' | 'available' | 'unavailable';

/**
 * My Regular Products (design H13): the products a salon reorders, each with its usual quantity.
 * Quantities are saved as they change; "Add" puts one product in the cart and "Add Available to Cart"
 * adds every product that can be ordered now.
 */
export function RegularProductsView({ initial = null }: { initial?: RegularListDto | null } = {}) {
  const { t } = useT();
  const { reloadCart, toast, openDrawer } = useShop();
  const [data, setData] = useState<RegularListDto | null>(initial);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim().toLowerCase(), 200);
  const [category, setCategory] = useState('');
  const [brand, setBrand] = useState('');
  const [segment, setSegment] = useState<Segment>('all');
  const [drawer, setDrawer] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);

  useEffect(() => {
    if (initial && reload === 0) return;
    apiFetch<RegularListDto>('/account/regular-products')
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch((e: Error) => setError(e.message));
  }, [reload, initial]);

  const categories = useMemo(() => uniqueBy(data?.items.map((i) => i.product.category).filter(isSet) ?? []), [data]);
  const brands = useMemo(() => uniqueBy(data?.items.map((i) => i.product.brand).filter(isSet) ?? []), [data]);

  const matches = useCallback(
    (i: RegularItemDto) =>
      (!q || i.product.name.toLowerCase().includes(q) || i.product.sku.toLowerCase().includes(q) || (i.product.brand?.name.toLowerCase().includes(q) ?? false)) &&
      (!category || i.product.category?.slug === category) &&
      (!brand || i.product.brand?.slug === brand),
    [q, category, brand],
  );

  if (!data) {
    if (error) return <LoadFailed message={error} onRetry={() => setReload((n) => n + 1)} />;
    return <PageSkeleton rows={5} />;
  }

  const filtered = data.items.filter(matches);
  const counts = {
    all: filtered.length,
    available: filtered.filter((i) => i.available).length,
    unavailable: filtered.filter((i) => !i.available).length,
  };
  const shown = filtered.filter((i) => segment === 'all' || (segment === 'available' ? i.available : !i.available));
  const filtersOn = !!q || !!category || !!brand || segment !== 'all';
  const resetFilters = () => {
    setSearch('');
    setCategory('');
    setBrand('');
    setSegment('all');
  };

  function patchItem(productId: string, next: Partial<RegularItemDto> | null) {
    setData((d) => {
      if (!d) return d;
      const items = next === null ? d.items.filter((i) => i.product.id !== productId) : d.items.map((i) => (i.product.id === productId ? { ...i, ...next } : i));
      const available = items.filter((i) => i.available).length;
      return { items, counts: { all: items.length, available, unavailable: items.length - available } };
    });
  }

  async function addAvailable() {
    setBulkBusy(true);
    try {
      const r = await apiFetch<ReorderResultDto>('/account/regular-products/add-to-cart', { method: 'POST' });
      await reloadCart();
      if (r.added === 0) toast(t('regular.addedNone'), 'error');
      else if (r.skipped.length) toast(t('regular.addedPartial', { count: r.added, names: r.skipped.map((s) => s.name).join(', ') }));
      else toast(t('regular.addedAll', { count: r.added }), 'success');
      if (r.added > 0) openDrawer('cart');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBulkBusy(false);
    }
  }

  return (
    <div className="pb-14">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <Breadcrumbs current={t('regular.title')} />
        <ShoppingTabs />
      </div>

      <header className="mt-5 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="page-title">{t('regular.title')}</h1>
            <span className="chip-in inline-flex items-center gap-1.5 rounded-full bg-brand-blue-soft px-3 py-1 text-[12.5px] font-semibold text-brand-blue">
              <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-brand-blue" />
              {t('regular.summary', { count: data.counts.all, available: data.counts.available })}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => setDrawer(true)}
            disabled={data.counts.all >= MAX_REGULAR_PRODUCTS}
            className="btn-press inline-flex h-12 items-center gap-2 rounded-xl bg-brand-blue px-5 text-label-lg text-on-brand-blue shadow-[0_12px_24px_-14px_rgb(23_86_169/0.9)] disabled:opacity-50"
          >
            <Icon name="add" className="!text-[20px]" /> {t('regular.addProducts')}
          </button>
          <button
            type="button"
            onClick={addAvailable}
            disabled={bulkBusy || data.counts.available === 0}
            title={data.counts.available === 0 ? t('regular.nothingAvailable') : undefined}
            className="ghost-btn btn-press inline-flex h-12 items-center gap-2 rounded-xl px-5 text-label-lg disabled:opacity-50"
          >
            <Icon name={bulkBusy ? 'progress_activity' : 'add_shopping_cart'} className={`!text-[20px] ${bulkBusy ? 'animate-spin' : ''}`} />
            {t('regular.addAvailable')}
          </button>
        </div>
      </header>

      {data.counts.all > 0 && (
        <section className="mt-4 border-b border-border pb-3" aria-label={t('history.filters')}>
          <div className="flex flex-wrap items-center gap-2">
            <CompactSearch value={search} onChange={setSearch} label={t('regular.search')} placeholder={t('regular.search')} closeLabel={t('common.close')} clearLabel={t('common.clear')} />
            <ResponsiveFilterSheet title={t('shopAll.filters')} activeCount={Number(!!category) + Number(!!brand) + Number(segment !== 'all')} reset={resetFilters}>
              <SelectWell icon="category" label={t('regular.allCategories')} value={category} onChange={setCategory}>
                <option value="">{t('regular.allCategories')}</option>
                {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
              </SelectWell>
              <SelectWell icon="sell" label={t('regular.allBrands')} value={brand} onChange={setBrand}>
                <option value="">{t('regular.allBrands')}</option>
                {brands.map((b) => <option key={b.slug} value={b.slug}>{b.name}</option>)}
              </SelectWell>
              <SelectWell icon="inventory" label={t('wishlist.stockLabel')} value={segment === 'all' ? '' : segment === 'available' ? 'in' : 'out'} onChange={(v) => setSegment(v === '' ? 'all' : v === 'in' ? 'available' : 'unavailable')}>
                <option value="">{t('regular.tabAll')}</option>
                <option value="in">{t('regular.tabAvailable')}</option>
                <option value="out">{t('regular.tabUnavailable')}</option>
              </SelectWell>
            </ResponsiveFilterSheet>
          </div>
          {filtersOn && (
            <div className="mt-3 flex flex-wrap items-center gap-2 px-1 text-[13px]">
              {search.trim() && <FilterChip label={t('history.chipSearch', { q: search.trim() })} onRemove={() => setSearch('')} />}
              {category && <FilterChip label={categories.find((c) => c.slug === category)?.name ?? category} onRemove={() => setCategory('')} />}
              {brand && <FilterChip label={brands.find((b) => b.slug === brand)?.name ?? brand} onRemove={() => setBrand('')} />}
              {segment !== 'all' && <FilterChip label={segment === 'available' ? t('regular.tabAvailable') : t('regular.tabUnavailable')} onRemove={() => setSegment('all')} />}
              <button type="button" onClick={resetFilters} className="font-semibold text-brand-blue underline-offset-4 hover:underline">
                {t('regular.resetFilters')}
              </button>
            </div>
          )}
        </section>
      )}

      {error && (
        <p role="alert" className="mt-4 flex items-center gap-2 rounded-xl bg-error-container px-4 py-3 text-body-md text-on-error-container">
          <Icon name="error" /> {error}
        </p>
      )}

      {data.counts.all === 0 ? (
        <div className="surface-card rise-in mt-6 flex flex-col items-center rounded-3xl px-6 py-14 text-center">
          <span className="float-y flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-blue-soft text-brand-blue">
            <Icon name="inventory_2" className="!text-[32px]" />
          </span>
          <p className="mt-4 text-title-lg text-on-surface">{t('regular.emptyTitle')}</p>
          <p className="mt-1 max-w-md text-body-md text-on-surface-variant">{t('regular.emptyText')}</p>
          <button type="button" onClick={() => setDrawer(true)} className="btn-press mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-brand-blue px-5 text-label-lg text-on-brand-blue">
            <Icon name="add" className="!text-[18px]" /> {t('regular.addProducts')}
          </button>
        </div>
      ) : (
        <>
          <div className="mt-6 hidden grid-cols-[minmax(0,2.5fr)_0.9fr_1.1fr_auto_1fr_176px] gap-4 px-5 text-[11.5px] font-bold uppercase tracking-[0.08em] text-on-surface-variant lg:grid" aria-hidden="true">
            <span>{t('regular.colProduct')}</span>
            <span>{t('regular.colPrice')}</span>
            <span>{t('regular.colMin')}</span>
            <span className="w-[116px] text-center">{t('regular.colQty')}</span>
            <span>{t('regular.colTotal')}</span>
            <span className="text-right">{t('regular.colAction')}</span>
          </div>
          {shown.length === 0 ? (
            <div className="surface-card mt-3 flex flex-col items-center rounded-3xl px-6 py-10 text-center">
              <Icon name="search_off" className="!text-[32px] text-outline" />
              <p className="mt-2 text-title-md text-on-surface">{t('regular.noMatch')}</p>
              <button type="button" onClick={resetFilters} className="mt-3 font-semibold text-brand-blue hover:underline">{t('regular.resetFilters')}</button>
            </div>
          ) : (
            <ul className="mt-3 grid gap-3">
              {shown.map((item, i) => (
                <RegularRow key={item.product.id} item={item} index={i} onChange={patchItem} onFailed={() => setReload((n) => n + 1)} />
              ))}
            </ul>
          )}
        </>
      )}

      {drawer && (
        <AddRegularDrawer
          existing={new Set(data.items.map((i) => i.product.id))}
          room={MAX_REGULAR_PRODUCTS - data.counts.all}
          onClose={() => setDrawer(false)}
          onAdded={(list, added) => {
            setData(list);
            setDrawer(false);
            toast(added === 1 ? t('regular.addedOneToList') : t('regular.addedToList', { count: added }), 'success');
          }}
        />
      )}
    </div>
  );
}

/* ---------------- One saved product ---------------- */

function RegularRow({
  item,
  index,
  onChange,
  onFailed,
}: {
  item: RegularItemDto;
  index: number;
  onChange: (id: string, next: Partial<RegularItemDto> | null) => void;
  onFailed: () => void;
}) {
  const { t } = useT();
  const { addToCart, toast, toggleWishlist, wishlistIds } = useShop();
  const p = item.product;
  const v = orderVariant(p);
  const rules = v ? qtyRules(v) : { min: 1, step: 1, max: 1 };
  const qty = suggestedQuantity(item.quantity, v?.moq ?? 1, undefined, v?.orderIncrement);
  const [adding, setAdding] = useState(false);
  const [menu, setMenu] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [min1, min2] = minOrderLines(t, v);
  const unit = t(unitKey(v));

  useEffect(() => () => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
  }, []);

  function setQty(n: number) {
    const before = item.quantity;
    onChange(p.id, { quantity: n });
    if (saveTimer.current) clearTimeout(saveTimer.current);
    // Saves once the customer stops clicking, so a run of + clicks is one request.
    saveTimer.current = setTimeout(() => {
      apiFetch(`/account/regular-products/${p.id}`, { method: 'PATCH', body: JSON.stringify({ quantity: n }) }).catch((e: Error) => {
        onChange(p.id, { quantity: before });
        toast(e.message, 'error');
      });
    }, 600);
  }

  async function add() {
    if (!v) return;
    setAdding(true);
    try {
      await addToCart(v.id, qty, p.name);
    } finally {
      setAdding(false);
    }
  }

  async function remove() {
    setMenu(false);
    onChange(p.id, null);
    try {
      await apiFetch(`/account/regular-products/${p.id}`, { method: 'DELETE' });
      toast(t('regular.removed', { name: p.name }), 'success');
    } catch (e) {
      toast((e as Error).message, 'error');
      onFailed(); // reload the list so the product shows again
    }
  }

  const total = v?.price ? lineTotal(v.price, v.tiers, qty) : null;
  const saved = wishlistIds.has(p.id);

  return (
    <li
      className={`list-row rise-in relative grid grid-cols-[64px_minmax(0,1fr)] gap-x-4 gap-y-3 rounded-2xl p-4 lg:grid-cols-[minmax(0,2.5fr)_0.9fr_1.1fr_auto_1fr_176px] lg:items-center lg:gap-4 lg:px-5 ${item.available ? '' : 'is-off'}`}
      style={{ animationDelay: `${Math.min(index, 10) * 45}ms` }}
    >
      <div className="col-span-2 flex min-w-0 gap-4 lg:col-span-1">
        <ProductThumb product={p} />
        <div className="min-w-0">
          {p.brand && <p className="truncate text-[11.5px] font-bold uppercase tracking-[0.08em] text-on-surface-variant">{p.brand.name}</p>}
          <Link href={`/products/${p.id}`} className="line-clamp-2 text-[15px] font-semibold leading-snug text-on-surface hover:text-brand-blue">
            {p.name}
          </Link>
          <p className="mt-0.5 truncate text-[12.5px] text-on-surface-variant">
            {[v?.packLabel ?? v?.name, `SKU: ${v?.sku ?? p.sku}`].filter(Boolean).join(' • ')}
          </p>
          <div className="mt-1.5"><StockPill product={p} available={item.available} /></div>
        </div>
      </div>

      <div className="col-span-2 grid [&>*]:min-w-0 grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3 lg:contents">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-on-surface-variant lg:hidden">{t('regular.colPrice')}</p>
          <p className="text-[16px] font-bold text-on-surface tabular">{v?.price ? formatLkr(v.price, 'Rs.') : '—'}</p>
          <p className="text-[12px] text-on-surface-variant">{v?.unitsPerPack ? t('regular.perPack') : t('regular.perUnit')}</p>
        </div>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-on-surface-variant lg:hidden">{t('regular.colMin')}</p>
          <p className="text-[13.5px] font-semibold text-on-surface">{min1}</p>
          <p className="text-[12px] text-on-surface-variant">{min2}</p>
        </div>
        <div className="hidden flex-col items-start sm:flex lg:items-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-on-surface-variant lg:hidden">{t('regular.colQty')}</p>
          <QtyStepper
            value={qty}
            min={rules.min}
            step={rules.step}
            max={item.available && v ? rules.max : undefined}
            onChange={setQty}
            disabled={!v}
            label={t('regular.qtyLabel', { name: p.name })}
          />
          <span className="mt-0.5 text-[11.5px] text-on-surface-variant">{unit}</span>
        </div>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-on-surface-variant lg:hidden">{t('regular.colTotal')}</p>
          {item.available && total !== null ? (
            <>
              <p className="text-[16px] font-bold text-brand-blue tabular">{formatLkr(total, 'Rs.')}</p>
              <p className="text-[12px] text-on-surface-variant">{t('regular.estTotal')}</p>
            </>
          ) : (
            <p className="text-[13px] italic text-on-surface-variant">{t('regular.currentlyUnavailable')}</p>
          )}
        </div>
      </div>

      <div className="col-span-2 flex items-center justify-end gap-1.5 lg:col-span-1">
        {/* Phones: quantity sits beside the Add button. */}
        <div className="mr-auto sm:hidden">
          <QtyStepper value={qty} min={rules.min} step={rules.step} max={item.available && v ? rules.max : undefined} onChange={setQty} disabled={!v} label={t('regular.qtyLabel', { name: p.name })} />
        </div>
        {item.available ? (
          <button
            type="button"
            onClick={add}
            disabled={adding}
            className="btn-press inline-flex h-10 items-center gap-1.5 rounded-xl bg-brand-blue px-4 text-[14px] font-semibold text-on-brand-blue disabled:opacity-60"
          >
            <Icon name={adding ? 'progress_activity' : 'add_shopping_cart'} className={`!text-[18px] ${adding ? 'animate-spin' : ''}`} /> {t('regular.add')}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => toggleWishlist(p.id, p.name)}
            aria-pressed={saved}
            className="ghost-btn btn-press inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-[13.5px] font-semibold"
          >
            <Icon name="bookmark" filled={saved} className="!text-[18px]" /> {saved ? t('regular.savedForLater') : t('regular.saveForLater')}
          </button>
        )}
        <RowMenu open={menu} setOpen={setMenu} name={p.name} productId={p.id} onRemove={remove} />
      </div>
    </li>
  );
}

function RowMenu({ open, setOpen, name, productId, onRemove }: { open: boolean; setOpen: (v: boolean) => void; name: string; productId: string; onRemove: () => void }) {
  const { t } = useT();
  const button = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  useOutsidePress([button, pop], open, () => setOpen(false));
  useOverlay(open, () => setOpen(false), { lockScroll: false });
  const pos = useAnchoredMenu(open, button, () => setOpen(false));


  return (
    <>
      <button
        ref={button}
        type="button"
        onClick={() => setOpen(!open)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t('regular.more', { name })}
        className="hdr-btn flex h-10 w-10 items-center justify-center rounded-xl"
      >
        <Icon name="more_vert" />
      </button>
      {open && pos && (
        <Portal>
          <div ref={pop} role="menu" className="hdr-pop menu-pop fixed z-[85] w-52 rounded-2xl p-1.5" style={{ top: pos.top, right: pos.right }}>
            <Link role="menuitem" href={`/products/${productId}`} onClick={() => setOpen(false)} className="menu-item flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[14px]">
              <Icon name="open_in_new" className="!text-[18px]" /> {t('regular.viewProduct')}
            </Link>
            <button role="menuitem" type="button" onClick={onRemove} className="menu-item flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[14px] text-error">
              <Icon name="delete" className="!text-[18px]" /> {t('regular.remove')}
            </button>
          </div>
        </Portal>
      )}
    </>
  );
}

/* ---------------- Drawer: add products to the list ---------------- */

const DRAWER_PAGE = 20;

function AddRegularDrawer({
  existing,
  room,
  onClose,
  onAdded,
}: {
  existing: Set<string>;
  room: number;
  onClose: () => void;
  onAdded: (list: RegularListDto, added: number) => void;
}) {
  const { t } = useT();
  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim(), 300);
  const [category, setCategory] = useState('');
  const [cats, setCats] = useState<ProductFacetsDto['categories']>([]);
  const [results, setResults] = useState<ProductDto[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [picked, setPicked] = useState<Map<string, ProductDto>>(new Map());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const searchBox = useRef<HTMLInputElement>(null);
  const request = useRef(0);

  useOverlay(true, () => !busy && onClose());
  useEffect(() => {
    searchBox.current?.focus();
    apiFetch<ProductFacetsDto>('/products/facets')
      .then((f) => setCats([...f.categories].sort((a, b) => b.count - a.count).slice(0, 8)))
      .catch(() => undefined);
  }, []);

  // A new search or category starts again from the first page.
  useEffect(() => setPage(1), [q, category]);

  useEffect(() => {
    const id = ++request.current;
    setLoading(true);
    const params = new URLSearchParams({ page: String(page), pageSize: String(DRAWER_PAGE) });
    if (q) params.set('q', q);
    if (category) params.set('category', category);
    apiFetch<Paginated<ProductDto>>(`/products?${params}`)
      .then((r) => {
        if (id !== request.current) return;
        setResults((prev) => (page === 1 ? r.items : [...prev, ...r.items.filter((x) => !prev.some((p) => p.id === x.id))]));
        setTotal(r.total);
        setError(null);
      })
      .catch((e: Error) => id === request.current && setError(e.message))
      .finally(() => id === request.current && setLoading(false));
  }, [q, category, page]);

  function toggle(p: ProductDto) {
    const next = new Map(picked);
    if (next.has(p.id)) next.delete(p.id);
    else if (next.size < room) next.set(p.id, p);
    else return setError(t('regular.listFull', { max: MAX_REGULAR_PRODUCTS }));
    setError(null);
    setPicked(next);
  }

  async function submit() {
    if (!picked.size) return;
    setBusy(true);
    setError(null);
    try {
      const list = await apiFetch<RegularListDto>('/account/regular-products', { method: 'POST', body: JSON.stringify({ productIds: [...picked.keys()] }) });
      onAdded(list, picked.size);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <Portal>
      <div className="fixed inset-0 z-[90]" role="dialog" aria-modal="true" aria-labelledby="add-regular-title">
        <button type="button" className="overlay-in scrim absolute inset-0 " aria-label={t('common.close')} onClick={() => !busy && onClose()} />
        <div className="panel-in absolute inset-y-0 right-0 flex w-[min(100vw,480px)] flex-col bg-surface-container-lowest shadow-2xl">
          <div className="panel-head relative px-6 pb-5 pt-6">
            <button type="button" onClick={onClose} disabled={busy} className="hdr-btn absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-xl" aria-label={t('common.close')}>
              <Icon name="close" />
            </button>
            <h2 id="add-regular-title" className="pr-12 font-display text-[24px] font-extrabold leading-tight tracking-[-0.03em] text-on-surface">
              {t('regular.drawerTitle')}
            </h2>
            <p className="mt-2 text-[14.5px] text-on-surface-variant">{t('regular.drawerText')}</p>
          </div>

          <div className="space-y-3 border-b border-border px-6 py-4">
            <label className="field-well flex h-11 items-center gap-2 rounded-xl px-3.5">
              <Icon name="search" className="!text-[19px] text-on-surface-variant" />
              <span className="sr-only">{t('regular.drawerSearch')}</span>
              <input
                ref={searchBox}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('regular.drawerSearch')}
                className="h-full min-w-0 flex-1 bg-transparent text-[15px] text-on-surface outline-none placeholder:text-on-surface-variant"
              />
              {search && (
                <button type="button" onClick={() => setSearch('')} aria-label={t('common.clear')} className="text-on-surface-variant">
                  <Icon name="close" className="!text-[18px]" />
                </button>
              )}
            </label>
            <div className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5">
              {[{ slug: '', name: t('regular.drawerAll') }, ...cats].map((c) => (
                <button
                  key={c.slug || 'all'}
                  type="button"
                  aria-pressed={category === c.slug}
                  onClick={() => setCategory(c.slug)}
                  className={`shrink-0 rounded-full border px-3.5 py-1.5 text-[13.5px] font-semibold transition ${
                    category === c.slug ? 'border-brand-blue bg-brand-blue text-on-brand-blue' : 'border-border text-on-surface-variant hover:border-brand-blue hover:text-brand-blue'
                  }`}
                >
                  {c.name}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-4" aria-busy={loading}>
            {results.length === 0 && loading ? (
              <div className="space-y-3">
                {Array.from({ length: 4 }, (_, i) => <div key={i} className="skeleton h-20 rounded-2xl" />)}
              </div>
            ) : results.length === 0 ? (
              <p className="py-10 text-center text-body-md text-on-surface-variant">{t('regular.drawerEmpty')}</p>
            ) : (
              <ul className="space-y-2.5">
                {results.map((p) => {
                  const already = existing.has(p.id);
                  const on = already || picked.has(p.id);
                  const v = orderVariant(p);
                  return (
                    <li key={p.id}>
                      <label className={`check-row pick-row flex cursor-pointer items-center gap-3 rounded-2xl p-3 ${on ? 'is-on' : ''} ${already ? 'cursor-default' : ''}`}>
                        <input type="checkbox" className="sr-only" checked={on} disabled={already || busy} onChange={() => toggle(p)} />
                        <span className={`check-box ${on ? 'is-on' : ''}`} aria-hidden="true">
                          {on && <Icon name="check" className="check-draw !text-[15px] text-white" />}
                        </span>
                        <span className="thumb h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white">
                          {p.imageUrls[0] ? <img src={p.imageUrls[0]} alt="" loading="lazy" className="h-full w-full object-contain p-1" /> : <Icon name="inventory_2" className="text-outline" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          {p.brand && <span className="block truncate text-[11px] font-bold uppercase tracking-[0.08em] text-on-surface-variant">{p.brand.name}</span>}
                          <span className="block truncate text-[14.5px] font-semibold text-on-surface">{p.name}</span>
                          <span className="block truncate text-[12.5px] text-on-surface-variant">
                            {v ? t('regular.minPrice', { count: v.moq, price: v.price ? formatLkr(v.price, 'Rs.') : '—' }) : ''}
                          </span>
                        </span>
                        {already && (
                          <span className="shrink-0 rounded-lg bg-surface-container px-2 py-1 text-[10.5px] font-bold uppercase tracking-[0.06em] text-on-surface-variant">
                            {t('regular.alreadyAdded')}
                          </span>
                        )}
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
            {results.length > 0 && results.length < total && (
              <button
                type="button"
                onClick={() => setPage((n) => n + 1)}
                disabled={loading}
                className="ghost-btn mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-xl text-label-lg disabled:opacity-60"
              >
                {loading && <Icon name="progress_activity" className="animate-spin !text-[18px]" />} {t('regular.drawerLoadMore')}
              </button>
            )}
          </div>

          {error && (
            <p role="alert" className="mx-6 mb-2 rounded-xl bg-error-container px-3 py-2 text-[13.5px] text-on-error-container">{error}</p>
          )}
          <div className="flex gap-3 border-t border-border px-6 py-4">
            <button type="button" onClick={onClose} disabled={busy} className="ghost-btn h-12 rounded-xl px-5 text-label-lg">
              {t('common.cancel')}
            </button>
            <button
              type="button"
              onClick={submit}
              disabled={busy || picked.size === 0}
              className="btn-press flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-brand-blue px-5 text-label-lg text-on-brand-blue disabled:opacity-50"
            >
              {busy && <Icon name="progress_activity" className="animate-spin !text-[18px]" />}
              {t('regular.addSelected', { count: picked.size })}
            </button>
          </div>
        </div>
      </div>
    </Portal>
  );
}

/* ---------------- helpers ---------------- */

function isSet<T>(x: T | null | undefined): x is T {
  return x !== null && x !== undefined;
}

function uniqueBy<T extends { slug: string; name: string }>(list: T[]): T[] {
  const seen = new Map<string, T>();
  for (const x of list) if (!seen.has(x.slug)) seen.set(x.slug, x);
  return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
}
