'use client';
import {
  formatLkr,
  lineTotal,
  orderVariant,
  suggestedQuantity,
  type WishlistEntryDto,
  type WishlistPageDto,
} from '@bossone/shared';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '@/i18n/provider';
import { apiFetch } from '@/lib/api';
import { compareStore, useCompare } from '@/lib/compare';
import { timeAgo } from '@/lib/time';
import { Breadcrumbs, minOrderLines, ProductThumb, QtyStepper, StockPill, unitKey } from '../account/shopping-bits';
import { PageSkeleton } from '../customer-gate';
import { Portal, useAnchoredMenu, useOutsidePress, useOverlay } from '../overlay';
import { useDebounced } from '../pager';
import { useShop } from '../shop-context';
import { Icon, Modal } from '../ui';
import { CompactSearch } from '../compact-search';
import { ResponsiveFilterSheet } from '../responsive-filter-sheet';
import { FilterChip, LoadFailed, SelectWell } from './orders-view';
import { qtyRules } from '@/lib/wholesale';

type Stock = '' | 'in' | 'out';
type Sort = 'recent' | 'oldest' | 'price_asc' | 'price_desc' | 'name';

/**
 * My Wishlist (design H17): saved products with price, minimum order, a quantity to add, and
 * "Notify me" for products that are out of stock (a notification arrives when they are back).
 */
export function WishlistView({ initial = null }: { initial?: WishlistPageDto | null } = {}) {
  const { t, locale } = useT();
  const { toast, loadWishlist, wishlistIds } = useShop();
  const [data, setData] = useState<WishlistPageDto | null>(initial);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim().toLowerCase(), 200);
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState('');
  const [stock, setStock] = useState<Stock>('');
  const [sort, setSort] = useState<Sort>('recent');
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const synced = useRef(wishlistIds);

  useEffect(() => {
    if (initial && reload === 0) return;
    apiFetch<WishlistPageDto>('/wishlist/details')
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch((e: Error) => setError(e.message));
  }, [reload, initial]);

  // Saved or removed somewhere else (a heart on a card, the drawer): reload the page list.
  useEffect(() => {
    if (synced.current === wishlistIds) return;
    synced.current = wishlistIds;
    if (data && (data.items.length !== wishlistIds.size || data.items.some((i) => !wishlistIds.has(i.product.id)))) setReload((n) => n + 1);
  }, [wishlistIds, data]);

  const brands = useMemo(() => options(data?.items.map((i) => i.product.brand) ?? []), [data]);
  const categories = useMemo(() => options(data?.items.map((i) => i.product.category) ?? []), [data]);

  if (!data) {
    if (error) return <LoadFailed message={error} onRetry={() => setReload((n) => n + 1)} />;
    return <PageSkeleton rows={5} />;
  }

  const shown = data.items
    .filter(
      (i) =>
        (!q || i.product.name.toLowerCase().includes(q) || i.product.sku.toLowerCase().includes(q) || (i.product.brand?.name.toLowerCase().includes(q) ?? false)) &&
        (!brand || i.product.brand?.slug === brand) &&
        (!category || i.product.category?.slug === category) &&
        (!stock || (stock === 'in' ? i.available : !i.available)),
    )
    .sort(sorter(sort));
  const unavailable = data.items.filter((i) => !i.available).length;
  const filtersOn = !!q || !!brand || !!category || !!stock;
  const reset = () => {
    setSearch('');
    setBrand('');
    setCategory('');
    setStock('');
  };

  async function clearAll() {
    setClearing(true);
    try {
      await apiFetch('/wishlist', { method: 'DELETE' });
      setData({ items: [] });
      await loadWishlist();
      setConfirmClear(false);
      toast(t('wishlist.cleared'), 'info');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setClearing(false);
    }
  }

  return (
    <div className="pb-6">
      <Breadcrumbs current={t('wishlist.title')} />
      <header className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="page-title">{t('wishlist.title')}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="chip-in inline-flex items-center gap-1.5 rounded-full bg-brand-blue-soft px-3 py-1.5 text-[12px] font-bold uppercase tracking-[0.06em] text-brand-blue">
            <Icon name="bookmark" filled className="!text-[15px]" /> {t('wishlist.count', { count: data.items.length })}
          </span>
          {data.items.length > 0 && (
            <button type="button" onClick={() => setConfirmClear(true)} className="ghost-btn btn-press inline-flex h-10 items-center gap-1.5 rounded-xl px-3.5 text-[13.5px] font-semibold">
              <Icon name="delete" className="!text-[17px]" /> {t('wishlist.clear')}
            </button>
          )}
        </div>
      </header>

      {data.items.length > 0 && (
        <section className="mt-3 border-b border-border pb-3" aria-label={t('history.filters')}>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <CompactSearch value={search} onChange={setSearch} label={t('wishlist.search')} placeholder={t('wishlist.search')} closeLabel={t('common.close')} clearLabel={t('common.clear')} />
            <ResponsiveFilterSheet title={t('shopAll.filters')} activeCount={Number(!!brand) + Number(!!category) + Number(!!stock)} reset={() => { setBrand(''); setCategory(''); setStock(''); }}>
              <SelectWell icon="sell" label={t('regular.allBrands')} value={brand} onChange={setBrand}>
                <option value="">{t('regular.allBrands')}</option>
                {brands.map((b) => <option key={b.slug} value={b.slug}>{b.name}</option>)}
              </SelectWell>
              <SelectWell icon="category" label={t('regular.allCategories')} value={category} onChange={setCategory}>
                <option value="">{t('regular.allCategories')}</option>
                {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
              </SelectWell>
              <SelectWell icon="inventory" label={t('wishlist.stockLabel')} value={stock} onChange={(v) => setStock(v as Stock)}>
                <option value="">{t('wishlist.stockAll')}</option>
                <option value="in">{t('wishlist.stockIn')}</option>
                <option value="out">{t('wishlist.stockOut')}</option>
              </SelectWell>
            </ResponsiveFilterSheet>
            <SelectWell icon="swap_vert" label={t('buyAgain.sortLabel')} value={sort} onChange={(v) => setSort(v as Sort)}>
              <option value="recent">{t('wishlist.sortRecent')}</option>
              <option value="oldest">{t('wishlist.sortOldest')}</option>
              <option value="price_asc">{t('buyAgain.sortPriceAsc')}</option>
              <option value="price_desc">{t('buyAgain.sortPriceDesc')}</option>
              <option value="name">{t('buyAgain.sortName')}</option>
            </SelectWell>
          </div>
          {filtersOn && (
            <div className="mt-3 flex flex-wrap items-center gap-2 px-1 text-[13px]">
              <span className="text-[11.5px] font-bold uppercase tracking-[0.08em] text-on-surface-variant">{t('wishlist.activeFilters')}</span>
              {q && <FilterChip label={t('history.chipSearch', { q: search.trim() })} onRemove={() => setSearch('')} />}
              {brand && <FilterChip label={t('wishlist.chipBrand', { name: brands.find((b) => b.slug === brand)?.name ?? brand })} onRemove={() => setBrand('')} />}
              {category && <FilterChip label={categories.find((c) => c.slug === category)?.name ?? category} onRemove={() => setCategory('')} />}
              {stock && <FilterChip label={stock === 'in' ? t('wishlist.stockIn') : t('wishlist.stockOut')} onRemove={() => setStock('')} />}
              <button type="button" onClick={reset} className="font-semibold text-brand-blue underline-offset-4 hover:underline">{t('wishlist.clearFilters')}</button>
            </div>
          )}
        </section>
      )}

      {data.items.length === 0 ? (
        <div className="surface-card rise-in mt-6 flex flex-col items-center rounded-3xl px-6 py-14 text-center">
          <span className="float-y flex h-16 w-16 items-center justify-center rounded-2xl bg-[#ffe4ee] text-[#e0457b] dark:bg-[#e0457b]/15">
            <Icon name="favorite" filled className="!text-[32px]" />
          </span>
          <p className="mt-4 text-title-lg text-on-surface">{t('wishlist.emptyTitle')}</p>
          <p className="mt-1 max-w-md text-body-md text-on-surface-variant">{t('wishlist.emptyText')}</p>
          <Link href="/products" className="btn-press mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-brand-blue px-5 text-label-lg text-on-brand-blue">
            <Icon name="storefront" className="!text-[18px]" /> {t('nav.shopAll')}
          </Link>
        </div>
      ) : (
        <>
          <div className="mt-6 hidden grid-cols-[minmax(0,2.4fr)_0.9fr_1.1fr_auto_1fr_130px] gap-4 rounded-2xl bg-brand-blue-soft/70 px-5 py-3 text-[11.5px] font-bold uppercase tracking-[0.08em] text-on-surface-variant lg:grid" aria-hidden="true">
            <span>{t('wishlist.colProduct')}</span>
            <span>{t('wishlist.colPrice')}</span>
            <span>{t('regular.colMin')}</span>
            <span className="w-[116px] text-center">{t('regular.colQty')}</span>
            <span>{t('regular.colTotal')}</span>
            <span className="text-right">{t('regular.colAction')}</span>
          </div>
          {shown.length === 0 ? (
            <div className="surface-card mt-3 flex flex-col items-center rounded-3xl px-6 py-10 text-center">
              <Icon name="search_off" className="!text-[32px] text-outline" />
              <p className="mt-2 text-title-md text-on-surface">{t('wishlist.noMatch')}</p>
              <button type="button" onClick={reset} className="mt-3 font-semibold text-brand-blue hover:underline">{t('wishlist.clearFilters')}</button>
            </div>
          ) : (
            <ul className="mt-3 grid gap-3">
              {shown.map((item, i) => (
                <WishlistRow
                  key={item.product.id}
                  item={item}
                  index={i}
                  locale={locale}
                  onRemoved={() => setData((d) => d && { items: d.items.filter((x) => x.product.id !== item.product.id) })}
                  onNotify={(on) => setData((d) => d && { items: d.items.map((x) => (x.product.id === item.product.id ? { ...x, notifyRestock: on } : x)) })}
                />
              ))}
            </ul>
          )}
          <div className="mt-5 flex flex-col gap-3 px-1 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-center gap-2 text-[14px] text-on-surface-variant">
              <span className="h-2 w-2 rounded-full bg-brand-blue" />
              {t('wishlist.showing', { shown: shown.length, total: data.items.length, unavailable })}
            </p>
            <Link href="/products" className="inline-flex items-center gap-1 text-[14px] font-semibold text-brand-blue hover:underline">
              {t('wishlist.continue')} <Icon name="arrow_forward" className="!text-[17px]" />
            </Link>
          </div>
        </>
      )}

      <Modal open={confirmClear} title={t('wishlist.clearTitle')} onClose={() => !clearing && setConfirmClear(false)}>
        <p className="text-body-md text-on-surface-variant">{t('wishlist.clearText', { count: data.items.length })}</p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => setConfirmClear(false)} disabled={clearing} className="ghost-btn h-11 rounded-xl px-4 text-label-lg">{t('common.cancel')}</button>
          <button type="button" onClick={clearAll} disabled={clearing} className="btn-press inline-flex h-11 items-center gap-2 rounded-xl bg-error px-4 text-label-lg text-on-error disabled:opacity-60">
            {clearing && <Icon name="progress_activity" className="animate-spin !text-[18px]" />} {t('wishlist.clear')}
          </button>
        </div>
      </Modal>
    </div>
  );
}

function WishlistRow({
  item,
  index,
  locale,
  onRemoved,
  onNotify,
}: {
  item: WishlistEntryDto;
  index: number;
  locale: string;
  onRemoved: () => void;
  onNotify: (on: boolean) => void;
}) {
  const { t } = useT();
  const { addToCart, loadWishlist, toast } = useShop();
  const p = item.product;
  const v = orderVariant(p);
  const rules = v ? qtyRules(v) : { min: 1, step: 1, max: 1 };
  const [qty, setQty] = useState(() => suggestedQuantity(null, v?.moq ?? 1, undefined, v?.orderIncrement));
  const [busy, setBusy] = useState<'cart' | 'remove' | 'notify' | null>(null);
  const [menu, setMenu] = useState(false);
  const [min1, min2] = minOrderLines(t, v);
  const total = v?.price ? lineTotal(v.price, v.tiers, qty) : null;

  async function add() {
    if (!v) return;
    setBusy('cart');
    try {
      await addToCart(v.id, qty, p.name);
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    setMenu(false);
    setBusy('remove');
    try {
      await apiFetch(`/wishlist/${p.id}`, { method: 'DELETE' });
      onRemoved();
      toast(t('shop.removedFromWishlist', { name: p.name }), 'info');
      void loadWishlist(); // keeps the heart icons and the header count in step
    } catch (e) {
      toast((e as Error).message, 'error');
      setBusy(null);
    }
  }

  async function notify() {
    setBusy('notify');
    try {
      const r = await apiFetch<{ notifyRestock: boolean }>(`/wishlist/${p.id}/restock-alert`, { method: 'PUT', body: JSON.stringify({ on: !item.notifyRestock }) });
      onNotify(r.notifyRestock);
      toast(r.notifyRestock ? t('wishlist.notifyOn', { name: p.name }) : t('wishlist.notifyOff'), r.notifyRestock ? 'success' : 'info');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(null);
    }
  }

  return (
    <li
      className={`list-row rise-in grid grid-cols-[64px_minmax(0,1fr)] gap-x-4 gap-y-3 rounded-2xl p-4 lg:grid-cols-[minmax(0,2.4fr)_0.9fr_1.1fr_auto_1fr_130px] lg:items-center lg:gap-4 lg:px-5 ${item.available ? '' : 'is-off'} ${busy === 'remove' ? 'opacity-50' : ''}`}
      style={{ animationDelay: `${Math.min(index, 10) * 45}ms` }}
    >
      <div className="col-span-2 flex min-w-0 gap-4 lg:col-span-1">
        <ProductThumb product={p} />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            {p.category && <span className="rounded-md bg-brand-blue-soft px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.06em] text-brand-blue">{p.category.name}</span>}
            <StockPill product={p} available={item.available} />
            {item.priceChanged && (
              <span className={`rounded-md px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.04em] ${item.priceChanged === 'down' ? 'bg-success-container text-success' : 'bg-gold/30 text-[#7a5200] dark:text-gold'}`}>
                {item.priceChanged === 'down' ? t('wishlist.priceDown') : t('wishlist.priceUp')}
              </span>
            )}
          </div>
          {p.brand && <p className="mt-1 truncate text-[11.5px] font-bold uppercase tracking-[0.08em] text-on-surface-variant">{p.brand.name}</p>}
          <Link href={`/products/${p.id}`} className="line-clamp-2 text-[15px] font-semibold leading-snug text-on-surface hover:text-brand-blue">{p.name}</Link>
          <p className="truncate text-[12.5px] text-on-surface-variant">{v?.packLabel ?? v?.name}</p>
          <p className="text-[12px] text-on-surface-variant">{t('wishlist.savedAgo', { when: timeAgo(item.addedAt, locale) })}</p>
        </div>
      </div>

      <div className="col-span-2 grid [&>*]:min-w-0 grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3 lg:contents">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-on-surface-variant lg:hidden">{t('wishlist.colPrice')}</p>
          <p className="font-display text-[19px] font-bold text-on-surface tabular">{v?.price ? formatLkr(v.price, 'Rs.') : '—'}</p>
          <p className="text-[12px] text-on-surface-variant">
            {v?.unitsPerPack ? t('regular.perPack') : t('regular.perUnit')}
            {item.priceChanged && item.savedPrice && <> · {t('wishlist.was', { price: formatLkr(item.savedPrice, 'Rs.') })}</>}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-on-surface-variant lg:hidden">{t('regular.colMin')}</p>
          <span className="mt-0.5 inline-block rounded-md bg-brand-blue-soft px-2 py-0.5 text-[13px] font-bold text-brand-blue">{min1.replace(/^.*?:\s*/, '')}</span>
          <p className="text-[12px] text-on-surface-variant">{min2}</p>
        </div>
        <div className="hidden flex-col items-start sm:flex lg:items-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-on-surface-variant lg:hidden">{t('regular.colQty')}</p>
          <QtyStepper value={qty} min={rules.min} step={rules.step} max={item.available && v ? rules.max : undefined} onChange={setQty} disabled={!item.available} label={t('regular.qtyLabel', { name: p.name })} />
          <span className={`mt-0.5 text-[11.5px] ${item.available ? 'text-on-surface-variant' : 'font-semibold text-error'}`}>{item.available ? t(unitKey(v)) : t('regular.unavailable')}</span>
        </div>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-on-surface-variant lg:hidden">{t('regular.colTotal')}</p>
          {item.available && total !== null ? (
            <p className="text-[16px] font-bold text-brand-blue tabular">{formatLkr(total, 'Rs.')}</p>
          ) : (
            <p className="text-[13px] italic text-on-surface-variant">{item.notifyRestock ? t('wishlist.willNotify') : t('regular.currentlyUnavailable')}</p>
          )}
        </div>
      </div>

      <div className="col-span-2 flex items-center justify-end gap-1.5 lg:col-span-1">
        {/* Phones: quantity sits beside the actions. */}
        {item.available && (
          <div className="mr-auto sm:hidden">
            <QtyStepper value={qty} min={rules.min} step={rules.step} max={v ? rules.max : undefined} onChange={setQty} label={t('regular.qtyLabel', { name: p.name })} />
          </div>
        )}
        {item.available ? (
          <button
            type="button"
            onClick={add}
            disabled={busy !== null}
            aria-label={`${t('product.addToCart')}: ${p.name}`}
            title={t('product.addToCart')}
            className="btn-press flex h-10 w-10 items-center justify-center rounded-xl bg-brand-blue text-on-brand-blue disabled:opacity-60"
          >
            <Icon name={busy === 'cart' ? 'progress_activity' : 'add_shopping_cart'} className={`!text-[19px] ${busy === 'cart' ? 'animate-spin' : ''}`} />
          </button>
        ) : (
          <button
            type="button"
            onClick={notify}
            disabled={busy !== null}
            aria-pressed={item.notifyRestock}
            aria-label={`${item.notifyRestock ? t('wishlist.notifyCancel') : t('wishlist.notifyMe')}: ${p.name}`}
            title={item.notifyRestock ? t('wishlist.notifyCancel') : t('wishlist.notifyMe')}
            className={`btn-press flex h-10 w-10 items-center justify-center rounded-xl ${item.notifyRestock ? 'bg-brand-blue text-on-brand-blue' : 'bg-brand-blue-soft text-brand-blue'}`}
          >
            <Icon name={busy === 'notify' ? 'progress_activity' : item.notifyRestock ? 'notifications_active' : 'notifications'} className={`!text-[19px] ${busy === 'notify' ? 'animate-spin' : ''}`} />
          </button>
        )}
        <button
          type="button"
          onClick={remove}
          disabled={busy !== null}
          aria-label={`${t('wishlist.remove')}: ${p.name}`}
          title={t('wishlist.remove')}
          className="hdr-btn flex h-10 w-10 items-center justify-center rounded-xl hover:!text-error"
        >
          <Icon name="delete" className="!text-[19px]" />
        </button>
        <RowMenu open={menu} setOpen={setMenu} product={item.product} />
      </div>
    </li>
  );
}

function RowMenu({ open, setOpen, product: p }: { open: boolean; setOpen: (v: boolean) => void; product: WishlistEntryDto['product'] }) {
  const { t } = useT();
  const { toast } = useShop();
  const compare = useCompare();
  const inCompare = compare.some((x) => x.id === p.id);
  const button = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  useOutsidePress([button, pop], open, () => setOpen(false));
  useOverlay(open, () => setOpen(false), { lockScroll: false });
  const pos = useAnchoredMenu(open, button, () => setOpen(false));


  async function addToRegular() {
    setOpen(false);
    try {
      await apiFetch('/account/regular-products', { method: 'POST', body: JSON.stringify({ productIds: [p.id] }) });
      toast(t('wishlist.addedToRegular', { name: p.name }), 'success');
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }

  return (
    <>
      <button ref={button} type="button" onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open} aria-label={t('regular.more', { name: p.name })} className="hdr-btn flex h-10 w-8 items-center justify-center rounded-xl">
        <Icon name="more_vert" />
      </button>
      {open && pos && (
        <Portal>
          <div ref={pop} role="menu" className="hdr-pop menu-pop fixed z-[85] w-60 rounded-2xl p-1.5" style={{ top: pos.top, right: pos.right }}>
            <Link role="menuitem" href={`/products/${p.id}`} onClick={() => setOpen(false)} className="menu-item flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[14px]">
              <Icon name="open_in_new" className="!text-[18px]" /> {t('regular.viewProduct')}
            </Link>
            <button
              role="menuitem"
              type="button"
              onClick={() => {
                setOpen(false);
                if (inCompare) compareStore.remove(p.id);
                else if (!compareStore.add({ id: p.id, name: p.name, image: p.imageUrls[0] ?? null })) toast(t('compare.full', { max: 3 }), 'info');
              }}
              className="menu-item flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[14px]"
            >
              <Icon name="compare_arrows" className="!text-[18px]" /> {inCompare ? t('compare.remove') : t('compare.add')}
            </button>
            <button role="menuitem" type="button" onClick={addToRegular} className="menu-item flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[14px]">
              <Icon name="inventory_2" className="!text-[18px]" /> {t('wishlist.toRegular')}
            </button>
          </div>
        </Portal>
      )}
    </>
  );
}

function options(list: ({ slug: string; name: string } | null)[]) {
  const m = new Map<string, { slug: string; name: string }>();
  for (const x of list) if (x && !m.has(x.slug)) m.set(x.slug, x);
  return [...m.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function priceOf(i: WishlistEntryDto) {
  const v = orderVariant(i.product);
  return v?.price ? Number(v.price) : Number.POSITIVE_INFINITY;
}

function sorter(sort: Sort): (a: WishlistEntryDto, b: WishlistEntryDto) => number {
  switch (sort) {
    case 'oldest':
      return (a, b) => a.addedAt.localeCompare(b.addedAt);
    case 'price_asc':
      return (a, b) => priceOf(a) - priceOf(b);
    case 'price_desc':
      return (a, b) => (Number.isFinite(priceOf(b)) ? priceOf(b) : -1) - (Number.isFinite(priceOf(a)) ? priceOf(a) : -1);
    case 'name':
      return (a, b) => a.product.name.localeCompare(b.product.name);
    default:
      return (a, b) => b.addedAt.localeCompare(a.addedAt);
  }
}
