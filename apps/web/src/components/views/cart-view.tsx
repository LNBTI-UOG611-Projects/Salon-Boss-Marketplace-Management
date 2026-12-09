'use client';
/* eslint-disable @next/next/no-img-element */
import { formatLkr, type CartDto, type CheckoutDto } from '@bossone/shared';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useT } from '@/i18n/provider';
import { MobileActionBar } from '../mobile-action-bar';
import type { TKey } from '@/i18n/translate';
import { apiFetch } from '@/lib/api';
import { priceBasisLabel, stockLabel, qtyRules, moqLabel, stepLabel } from '@/lib/wholesale';
import { PageSkeleton } from '../customer-gate';
import { useShop } from '../shop-context';
import { QtyStepper } from '../shop-widgets';
import { Icon, Modal } from '../ui';
import { Breadcrumbs } from './page-states';

/** H03 - Shopping cart: lines with MOQ checks, volume prices, delivery fee and the order summary. */
export function CartView({ initialSummary = null }: { initialSummary?: CheckoutDto | null } = {}) {
  const { t } = useT();
  const { cart, setCartQuantity, removeCartItem, saveForLater, clearCart } = useShop();
  const [summary, setSummary] = useState<CheckoutDto | null>(initialSummary);
  const [confirmClear, setConfirmClear] = useState(false);

  // Delivery fee and totals come from the server (same rules as checkout). Refreshed when the cart changes.
  useEffect(() => {
    if (!cart || cart.items.length === 0) {
      setSummary(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const data = await apiFetch<CheckoutDto>('/checkout');
        if (!cancelled) setSummary(data);
      } catch {
        if (!cancelled) setSummary(null);
      }
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [cart]);

  if (!cart) return <PageSkeleton />;

  if (cart.items.length === 0) {
    return (
      <div className="mx-auto max-w-[1280px] px-4 py-8 md:px-6">
        <Breadcrumbs items={[{ label: t('nav.myPicks'), href: '/' }, { label: t('cart.title') }]} />
        <div className="glass-card mx-auto mt-10 max-w-xl rounded-[28px] p-10 text-center">
          <span className="clay-blob mx-auto flex h-24 w-24 items-center justify-center rounded-[32px] bg-brand-blue-soft text-brand-blue">
            <Icon name="shopping_bag" className="!text-[44px]" />
          </span>
          <h1 className="mt-5 font-display text-[28px] font-bold text-on-surface">{t('shop.cartEmptyTitle')}</h1>
          <p className="mt-2 text-body-lg text-on-surface-variant">{t('shop.cartEmptyText')}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Link href="/" className="btn-press inline-flex h-12 items-center gap-2 rounded-2xl bg-brand-blue px-6 text-title-sm text-on-brand-blue">
              <Icon name="sparkle" className="!text-[18px]" /> {t('nav.myPicks')}
            </Link>
            <Link href="/products" className="inline-flex h-12 items-center rounded-2xl border border-border bg-surface-container-lowest px-6 text-title-sm text-on-surface">
              {t('nav.shopAll')}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const problems = cart.items.filter((l) => l.problem);
  const fee = summary ? Number(summary.deliveryFee) : null;
  const total = summary ? summary.total : null;
  const freeFrom = summary ? Number(summary.freeDeliveryFrom) : null;
  const progress = freeFrom ? Math.min(100, (Number(cart.subtotal) / freeFrom) * 100) : 0;

  return (
    <div className="mx-auto max-w-[1280px] px-4 pb-6 pt-6 md:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Breadcrumbs items={[{ label: t('nav.myPicks'), href: '/' }, { label: t('cart.title') }]} />
        <Link href="/" className="inline-flex items-center gap-1.5 text-label-lg text-brand-blue hover:underline">
          <Icon name="arrow_back" className="!text-[18px]" /> {t('cart.continueShopping')}
        </Link>
      </div>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full bg-brand-blue-soft px-4 py-1.5 text-label-md uppercase tracking-[0.08em] text-brand-blue">
            <span className="pulse-dot h-2 w-2 rounded-full bg-brand-blue" />
            {freeFrom ? t('cart.freeDeliveryFrom', { amount: formatLkr(freeFrom) }) : t('cart.islandwide')}
          </span>
          <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="font-display text-[34px] font-bold leading-tight text-on-surface md:text-[40px]">{t('cart.title')}</h1>
              <p className="mt-1 max-w-xl text-body-lg text-on-surface-variant">{t('cart.subtitle')}</p>
            </div>
            <span className="glass-card inline-flex items-center gap-2 rounded-full px-4 py-2 text-label-lg text-on-surface">
              <Icon name={problems.length ? 'error' : 'verified_user'} className={`!text-[18px] ${problems.length ? 'text-warning' : 'text-brand-blue'}`} />
              {t('cart.countLine', { items: cart.count, units: cart.units })} · {problems.length ? t('cart.needsAttention') : t('cart.ready')}
            </span>
          </div>

          {problems.length === 0 ? (
            <div className="mt-6 flex items-start gap-3 rounded-2xl bg-brand-blue-soft/70 p-4 dark:bg-surface-container">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-container-lowest text-brand-blue">
                <Icon name="check_circle" />
              </span>
              <div>
                <p className="text-title-sm text-on-surface">{t('cart.moqOkTitle')}</p>
                <p className="text-body-md text-on-surface-variant">{t('cart.moqOkText')}</p>
              </div>
            </div>
          ) : (
            <div role="alert" className="mt-6 flex items-start gap-3 rounded-2xl border border-warning/40 bg-warning/10 p-4">
              <Icon name="error" className="mt-0.5 text-warning" />
              <div>
                <p className="text-title-sm text-on-surface">{t('cart.problemTitle')}</p>
                <ul className="mt-1 list-disc pl-5 text-body-md text-on-surface-variant">
                  {problems.map((l) => (
                    <li key={l.id}>
                      {l.product.name}: {l.problem}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          <div className="mt-6 hidden grid-cols-[1fr_120px_150px_120px] gap-4 px-4 text-label-md uppercase tracking-[0.06em] text-on-surface-variant md:grid">
            <span>{t('cart.colProduct')}</span>
            <span className="text-right">{t('cart.colUnit')}</span>
            <span className="text-center">{t('cart.colQty')}</span>
            <span className="text-right">{t('cart.colTotal')}</span>
          </div>

          <ul className="mt-3 space-y-3">
            {cart.items.map((line) => (
              <CartLine
                key={line.id}
                line={line}
                onQty={(n) => void setCartQuantity(line.id, n)}
                onRemove={() => void removeCartItem(line.id)}
                onSave={() => void saveForLater(line.id, line.product.name)}
              />
            ))}
          </ul>

          <div className="mt-5 flex flex-wrap items-center gap-2">
            <Link href="/" className="inline-flex h-11 items-center gap-2 rounded-xl bg-brand-blue-soft px-4 text-label-lg text-brand-blue dark:bg-surface-container">
              <Icon name="arrow_back" className="!text-[18px]" /> {t('cart.continueShopping')}
            </Link>
            <Link href="/products" className="inline-flex h-11 items-center rounded-xl border border-border bg-surface-container-lowest px-4 text-label-lg text-brand-blue">
              {t('nav.shopAll')}
            </Link>
            <button type="button" onClick={() => setConfirmClear(true)} className="ml-auto inline-flex h-11 items-center gap-2 rounded-xl px-3 text-label-lg text-on-surface-variant hover:text-error">
              <Icon name="remove_shopping_cart" className="!text-[18px]" /> {t('cart.clear')}
            </button>
          </div>

          <ul className="glass-card mt-6 grid gap-4 rounded-2xl p-5 sm:grid-cols-3">
            {(
              [
                ['verified', 'cart.trust1Title', 'cart.trust1Text'],
                ['inventory_2', 'cart.trust2Title', 'cart.trust2Text'],
                ['receipt_long', 'cart.trust3Title', 'cart.trust3Text'],
              ] as [string, TKey, TKey][]
            ).map(([icon, title, text]) => (
              <li key={icon} className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-blue-soft text-brand-blue"><Icon name={icon} className="!text-[18px]" /></span>
                <span>
                  <span className="block text-label-lg text-on-surface">{t(title)}</span>
                  <span className="block text-body-sm text-on-surface-variant">{t(text)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        {/* Order summary */}
        <aside className="h-fit lg:sticky lg:top-24">
          <div className="glass-card rounded-[28px] p-6">
            <h2 className="font-display text-[24px] text-on-surface">{t('cart.summaryTitle')}</h2>
            <p className="text-body-md text-on-surface-variant">{t('cart.countLine', { items: cart.count, units: cart.units })}</p>
            <dl className="mt-5 space-y-3 border-t border-border pt-5 text-body-lg">
              <div className="flex justify-between gap-3">
                <dt className="text-on-surface-variant">{t('cart.subtotal')}</dt>
                <dd className="font-semibold text-on-surface tabular">{formatLkr(cart.subtotal)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-on-surface-variant">{t('cart.delivery')}</dt>
                <dd className={`font-semibold tabular ${fee === 0 ? 'text-success' : 'text-on-surface'}`}>
                  {fee === null ? '…' : fee === 0 ? t('cart.free') : formatLkr(fee)}
                </dd>
              </div>
            </dl>
            {summary && Number(summary.toFreeDelivery) > 0 && (
              <div className="mt-4 rounded-2xl bg-brand-blue-soft/70 p-3 dark:bg-surface-container">
                <p className="flex items-center gap-2 text-body-sm text-on-surface">
                  <Icon name="local_shipping" className="!text-[18px] text-brand-blue" />
                  {t('cart.addForFree', { amount: formatLkr(summary.toFreeDelivery) })}
                </p>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-container-lowest">
                  <div className="h-full rounded-full bg-brand-blue transition-[width] duration-700" style={{ width: `${progress}%` }} />
                </div>
              </div>
            )}
            {summary && Number(summary.toFreeDelivery) === 0 && fee === 0 && (
              <p className="mt-4 flex items-center gap-2 rounded-2xl bg-success/10 p-3 text-body-sm text-success">
                <Icon name="local_shipping" className="!text-[18px]" /> {t('cart.freeQualified')}
              </p>
            )}
            <div className="mt-5 flex items-end justify-between border-t border-border pt-5">
              <span className="font-display text-title-lg text-on-surface">{t('cart.estimatedTotal')}</span>
              <span className="font-display text-[28px] font-bold text-brand-blue tabular">{total ? formatLkr(total) : formatLkr(cart.subtotal)}</span>
            </div>
            <p className="mt-1 text-body-sm text-on-surface-variant">{t('cart.totalNote')}</p>
            {problems.length > 0 ? (
              <button disabled className="mt-5 flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-surface-container text-title-md text-on-surface-variant">
                {t('cart.fixToContinue')}
              </button>
            ) : (
              <Link href="/checkout" className="btn-press mt-5 flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-navy-deep text-title-md text-on-navy shadow-[0_14px_28px_-14px_rgb(15_32_66/0.9)] dark:bg-brand-blue">
                {t('cart.proceed')} <Icon name="arrow_forward" className="!text-[20px]" />
              </Link>
            )}
            <p className="mt-2 text-center text-body-sm text-on-surface-variant">{t('cart.proceedNote')}</p>
            <ul className="mt-5 space-y-2 rounded-2xl bg-brand-blue-soft/60 p-4 text-body-sm text-on-surface dark:bg-surface-container">
              {(['cart.assure1', 'cart.assure2', 'cart.assure3'] as TKey[]).map((key, i) => (
                <li key={key} className="flex items-center gap-2">
                  <Icon name={['lock', 'local_shipping', 'receipt_long'][i]} className="!text-[16px] text-brand-blue" /> {t(key)}
                </li>
              ))}
            </ul>
            <p className="mt-4 flex flex-wrap items-center justify-between gap-2 text-body-md text-on-surface-variant">
              {t('cart.needHelp')}
              <Link href="/help-desk" className="inline-flex items-center gap-1 font-semibold text-brand-blue hover:underline">
                <Icon name="call" className="!text-[16px]" /> {t('nav.customerHelp')}
              </Link>
            </p>
          </div>
        </aside>
      </div>

      <Modal open={confirmClear} title={t('cart.clearTitle')} onClose={() => setConfirmClear(false)}>
        <p className="text-body-md text-on-surface-variant">{t('cart.clearText')}</p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => setConfirmClear(false)} className="h-11 rounded-xl px-4 text-label-lg text-on-surface hover:bg-surface-container">
            {t('common.cancel')}
          </button>
          <button
            type="button"
            onClick={async () => {
              setConfirmClear(false);
              await clearCart();
            }}
            className="h-11 rounded-xl bg-error px-4 text-label-lg text-on-error"
          >
            {t('cart.clear')}
          </button>
        </div>
      </Modal>

      <MobileActionBar label={t('cart.estimatedTotal')} amount={total ? formatLkr(total) : formatLkr(cart.subtotal)}>
        {problems.length > 0 ? (
          <button disabled className="flex h-12 w-full items-center justify-center rounded-2xl bg-surface-container px-3 text-label-lg text-on-surface-variant">
            {t('cart.fixToContinue')}
          </button>
        ) : (
          <Link href="/checkout" className="btn-press flex h-12 w-full items-center justify-center gap-1.5 rounded-2xl bg-navy-deep px-3 text-label-lg text-on-navy dark:bg-brand-blue">
            {t('cart.proceedShort')} <Icon name="arrow_forward" className="!text-[18px]" />
          </Link>
        )}
      </MobileActionBar>
    </div>
  );
}

function CartLine({
  line,
  onQty,
  onRemove,
  onSave,
}: {
  line: CartDto['items'][number];
  onQty: (n: number) => void;
  onRemove: () => void;
  onSave: () => void;
}) {
  const { t } = useT();
  const v = line.variant;
  const tierApplied = v.price !== null && Number(line.unitPrice) < Number(v.price);
  return (
    <li className="glass-card relative rounded-2xl p-4">
      {tierApplied && (
        <span className="absolute -top-2.5 right-4 rounded-full bg-gold px-3 py-0.5 text-label-sm text-on-gold">{t('cart.tierApplied')}</span>
      )}
      {/* Phones: product on top, then quantity (left) and line total (right) on one row. */}
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 md:grid-cols-[1fr_120px_150px_120px] md:gap-4">
        <div className="col-span-2 flex min-w-0 gap-3 md:col-span-1 md:gap-4">
          <Link href={`/products/${line.product.id}`} className="h-16 w-16 shrink-0 md:h-20 md:w-20 overflow-hidden rounded-xl bg-brand-blue-soft/60">
            {line.product.imageUrl && <img src={line.product.imageUrl} alt="" className="h-full w-full object-cover" />}
          </Link>
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2 text-label-sm uppercase tracking-[0.06em] text-on-surface-variant">
              {line.product.brandName ?? t('cart.salonSupply')}
              <span className="rounded-full bg-brand-blue-soft px-2 py-0.5 normal-case tracking-normal text-brand-blue dark:bg-surface-container">
                {[moqLabel(t, v), stepLabel(t, v)].filter(Boolean).join(' · ')}
              </span>
            </p>
            <Link href={`/products/${line.product.id}`} className="mt-1 line-clamp-2 font-display text-[15px] font-semibold leading-5 md:text-title-md md:leading-normal text-on-surface hover:text-brand-blue">
              {line.product.name}
            </Link>
            <p className="text-body-sm text-on-surface-variant">
              {v.packLabel ?? v.name} · {stockLabel(t, { available: v.available, inStock: v.available > 0, unitsPerPack: v.unitsPerPack })}
            </p>
            <p className="text-body-sm font-semibold text-on-surface tabular md:hidden">
              {formatLkr(line.unitPrice)} <span className="font-normal text-on-surface-variant">{priceBasisLabel(t, v)}</span>
            </p>
            {line.problem && <p className="mt-1 text-body-sm text-error">{line.problem}</p>}
          </div>
        </div>
        <div className="hidden md:block md:text-right">
          <span className="text-body-md text-on-surface tabular">
            {formatLkr(line.unitPrice)}
            <span className="block text-body-sm text-on-surface-variant">{priceBasisLabel(t, v)}</span>
          </span>
        </div>
        <div className="flex md:justify-center">
          <QtyStepper value={line.quantity} {...qtyRules(v)} onChange={onQty} />
        </div>
        <div className="flex flex-col items-end md:block md:text-right">
          <span className="font-display text-title-lg font-bold text-brand-blue tabular">{formatLkr(line.lineTotal)}</span>
          <span className="mt-1 flex gap-3 md:justify-end">
            <button type="button" onClick={onSave} className="inline-flex items-center gap-1 text-label-md text-on-surface-variant hover:text-brand-blue">
              <Icon name="bookmark" className="!text-[15px]" /> {t('cart.save')}
            </button>
            <button type="button" onClick={onRemove} className="inline-flex items-center gap-1 text-label-md text-on-surface-variant hover:text-error">
              <Icon name="delete" className="!text-[15px]" /> {t('common.remove')}
            </button>
          </span>
        </div>
      </div>
    </li>
  );
}
