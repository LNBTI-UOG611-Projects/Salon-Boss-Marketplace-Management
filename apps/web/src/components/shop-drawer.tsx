'use client';

/* eslint-disable @next/next/no-img-element */
import { formatLkr, primaryVariant } from '@bossone/shared';
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { useT } from '@/i18n/provider';
import { priceBasisLabel, stockLabel, qtyRules, canOrderNow, moqLabel, stepLabel } from '@/lib/wholesale';
import { useShop } from './shop-context';
import { QtyStepper } from './shop-widgets';
import { Icon } from './ui';

/**
 * Slide-over cart and wishlist (design H01, "Your Cart"), opened from the header.
 * "View cart & checkout" leads to the full cart page.
 */
export function ShopDrawer() {
  const { t } = useT();
  const { drawer, openDrawer, cart, wishlist, loadWishlist, setCartQuantity, removeCartItem, addToCart, toggleWishlist } = useShop();
  const panel = useRef<HTMLElement>(null);

  useEffect(() => {
    if (drawer === 'wishlist') void loadWishlist();
  }, [drawer, loadWishlist]);

  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && openDrawer(null);
    window.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panel.current?.focus();
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [drawer, openDrawer]);

  if (!drawer) return null;
  const close = () => openDrawer(null);

  return (
    <div className="fixed inset-0 z-[60]">
      <button aria-label={t('common.close')} className="overlay-in scrim absolute inset-0" onClick={close} />
      <aside
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal
        aria-label={drawer === 'cart' ? t('shop.panelCart') : t('shop.wishlistTab')}
        className="drawer-in drawer-panel absolute right-0 top-0 flex h-full w-full max-w-[420px] flex-col outline-none sm:right-3 sm:top-3 sm:h-[calc(100%-1.5rem)] sm:rounded-3xl"
      >
        <div className="flex items-center justify-between px-5 pb-3 pt-5">
          <h2 className="flex items-center gap-3 font-display text-[22px] text-on-surface">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-blue text-on-brand-blue">
              <Icon name={drawer === 'cart' ? 'shopping_bag' : 'favorite'} className="!text-[18px]" />
            </span>
            {drawer === 'cart' ? t('shop.yourCart') : t('shop.wishlistTab')}
            {drawer === 'cart' && <span className="text-body-md text-on-surface-variant">({t('shop.itemsCount', { count: cart?.count ?? 0 })})</span>}
          </h2>
          <button onClick={close} aria-label={t('common.close')} className="flex h-9 w-9 items-center justify-center rounded-full text-on-surface hover:bg-surface-container">
            <Icon name="close" />
          </button>
        </div>
        <div className="mx-5 mb-3 flex gap-1 rounded-xl bg-surface-container-low p-1">
          {(['cart', 'wishlist'] as const).map((d) => (
            <button
              key={d}
              onClick={() => openDrawer(d)}
              aria-pressed={drawer === d}
              className={`flex-1 rounded-lg px-3 py-1.5 text-label-lg transition ${drawer === d ? 'bg-surface-container-lowest text-brand-blue shadow-card' : 'text-on-surface-variant'}`}
            >
              {d === 'cart' ? t('shop.cartTab', { count: cart?.count ?? 0 }) : t('shop.wishlistTab')}
            </button>
          ))}
        </div>

        {drawer === 'cart' ? (
          <>
            <div className="flex-1 space-y-2.5 overflow-y-auto px-5 pb-4">
              {!cart || cart.items.length === 0 ? (
                <Empty icon="shopping_bag" title={t('shop.cartEmptyTitle')} text={t('shop.cartEmptyText')} />
              ) : (
                cart.items.map((line) => (
                  <div key={line.id} className="flex gap-3 rounded-2xl bg-brand-blue-soft/60 p-3 dark:bg-surface-container">
                    <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-surface-container-lowest">
                      {line.product.imageUrl && <img src={line.product.imageUrl} alt="" className="h-full w-full object-cover" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11px] font-semibold text-brand-blue">{line.product.brandName}</p>
                      <Link href={`/products/${line.product.id}`} onClick={close} className="line-clamp-2 text-label-lg text-on-surface hover:underline">
                        {line.product.name}
                      </Link>
                      <p className="text-[12px] text-on-surface-variant">
                        {formatLkr(line.unitPrice)} {priceBasisLabel(t, line.variant)} · {[moqLabel(t, line.variant), stepLabel(t, line.variant)].filter(Boolean).join(' · ')}
                      </p>
                      {line.problem && <p className="mt-0.5 text-body-sm text-error">{line.problem}</p>}
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <QtyStepper size="sm" value={line.quantity} {...qtyRules(line.variant)} onChange={(n) => void setCartQuantity(line.id, n)} />
                        <span className="text-label-lg text-on-surface tabular">{formatLkr(line.lineTotal)}</span>
                      </div>
                    </div>
                    <button onClick={() => removeCartItem(line.id)} aria-label={t('shop.removeItem', { name: line.product.name })} className="self-start rounded-full p-1 text-on-surface-variant hover:bg-error-container hover:text-error">
                      <Icon name="close" className="!text-[18px]" />
                    </button>
                  </div>
                ))
              )}
            </div>
            {cart && cart.items.length > 0 && (
              <div className="border-t border-border px-5 pb-5 pt-4">
                <div className="flex items-center justify-between text-body-md text-on-surface-variant">
                  <span>{t('shop.subtotal', { count: cart.units })}</span>
                  <span className="tabular">{formatLkr(cart.subtotal)}</span>
                </div>
                <p className="mt-1 text-[12px] text-on-surface-variant">{t('shop.deliveryAtCheckout')}</p>
                <div className="mt-3 flex items-end justify-between">
                  <span className="text-title-md text-on-surface">{t('shop.netTotal')}</span>
                  <span className="font-display text-[26px] font-bold text-brand-blue tabular">{formatLkr(cart.subtotal)}</span>
                </div>
                <Link href="/cart" onClick={close} className="btn-press mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-brand-blue text-title-md text-on-brand-blue shadow-[0_12px_24px_-12px_rgb(23_86_169/0.9)]">
                  <Icon name="lock" className="!text-[18px]" /> {t('shop.viewCartCheckout')}
                </Link>
                <button onClick={close} className="mt-2 w-full py-2 text-label-lg text-on-surface-variant hover:text-on-surface">
                  {t('shop.continueBrowsing')}
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="flex-1 space-y-2.5 overflow-y-auto px-5 pb-5">
            {!wishlist || wishlist.items.length === 0 ? (
              <Empty icon="favorite" title={t('shop.wishlistEmptyTitle')} text={t('shop.wishlistEmptyText')} />
            ) : (
              wishlist.items.map((p) => {
                const v = primaryVariant(p);
                return (
                  <div key={p.id} className="flex gap-3 rounded-2xl bg-brand-blue-soft/60 p-3 dark:bg-surface-container">
                    <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-surface-container-lowest">
                      {p.imageUrls[0] && <img src={p.imageUrls[0]} alt="" className="h-full w-full object-cover" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11px] font-semibold text-brand-blue">{p.brand?.name ?? p.typeLabel}</p>
                      <Link href={`/products/${p.id}`} onClick={close} className="line-clamp-2 text-label-lg text-on-surface hover:underline">
                        {p.name}
                      </Link>
                      <p className="text-[12px] text-on-surface-variant">{v?.price ? `${formatLkr(v.price)} ${priceBasisLabel(t, v)} · ` : ''}{v ? stockLabel(t, v) : t('product.outOfStock')}</p>
                      <div className="mt-2 flex gap-2">
                        {v && canOrderNow(v) && (
                          <button onClick={() => addToCart(v.id, qtyRules(v).min, p.name)} className="btn-press rounded-lg bg-brand-blue px-3 py-1.5 text-label-md text-on-brand-blue">
                            {t('product.addMoq', { count: qtyRules(v).min })}
                          </button>
                        )}
                        <button onClick={() => toggleWishlist(p.id, p.name)} className="rounded-lg px-3 py-1.5 text-label-md text-on-surface-variant hover:bg-surface-container">
                          {t('common.remove')}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            {wishlist && wishlist.items.length > 0 && (
              <Link
                href="/account/wishlist"
                onClick={close}
                className="btn-press mt-2 flex h-11 items-center justify-center gap-2 rounded-xl bg-navy text-label-lg text-white dark:bg-[#2f78db]"
              >
                <Icon name="favorite" filled className="!text-[18px]" /> {t('wishlist.openFull')}
              </Link>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}

function Empty({ icon, title, text }: { icon: string; title: string; text: string }) {
  return (
    <div className="flex flex-col items-center py-16 text-center">
      <span className="clay-blob flex h-20 w-20 items-center justify-center rounded-[28px] bg-brand-blue-soft text-brand-blue">
        <Icon name={icon} className="!text-[36px]" />
      </span>
      <p className="mt-4 text-title-md text-on-surface">{title}</p>
      <p className="mt-1 text-body-md text-on-surface-variant">{text}</p>
    </div>
  );
}
