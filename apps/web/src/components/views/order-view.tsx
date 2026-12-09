'use client';
/* eslint-disable @next/next/no-img-element */
import { formatLkr, type OrderDto, type PaymentRedirectDto, type ReorderResultDto } from '@bossone/shared';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { useT } from '@/i18n/provider';
import { apiDownload, apiFetch } from '@/lib/api';
import { SUPPORT, telHref } from '@/lib/support';
import { PageSkeleton } from '../customer-gate';
import { InspectionPanel } from '../orders/inspection-panel';
import { ReturnPanel } from '../orders/return-panel';
import { formatDateTime, OrderTimeline, PAYMENT_METHOD_KEY, PaymentPill, StatusPill } from '../orders/order-bits';
import { useShop } from '../shop-context';
import { Icon, Modal } from '../ui';
import { Breadcrumbs } from './page-states';

/** Sends the browser to the PayHere payment page. */
function goToPayment(payment: PaymentRedirectDto) {
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = payment.action;
  for (const [name, value] of Object.entries(payment.fields)) {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = name;
    input.value = value;
    form.appendChild(input);
  }
  document.body.appendChild(form);
  form.submit();
}

/** H06 - Order details & tracking. Refreshes itself while the order is on its way. */
export function OrderView({ id, initial = null }: { id: string; initial?: OrderDto | null }) {
  const { t, locale } = useT();
  const router = useRouter();
  const params = useSearchParams();
  const { toast, reloadCart } = useShop();
  const [order, setOrder] = useState<OrderDto | null>(initial);
  const [picking, setPicking] = useState(false);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const placed = params.get('placed') === '1';
  const paymentReturn = params.get('payment');
  const requestedReturn = params.get('returnTo');
  const backHref = requestedReturn?.startsWith('/orders') && !requestedReturn.startsWith('//') ? requestedReturn : '/orders';

  const load = useCallback(async () => {
    try {
      setOrder(await apiFetch<OrderDto>(`/orders/${id}`));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  // Live tracking: check for updates every 30 s while the order is moving and the tab is visible.
  // Straight after an online payment, check every 4 s until the payment is confirmed.
  const waitingForPayment = paymentReturn === 'return' && order?.paymentMethod === 'ONLINE_CARD' && order.paymentStatus !== 'PAID';
  useEffect(() => {
    if (!order || order.status === 'DELIVERED' || order.status === 'CANCELLED') return;
    const every = waitingForPayment ? 4000 : 30000;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, every);
    return () => window.clearInterval(timer);
  }, [order, waitingForPayment, load]);

  if (error && !order) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="glass-card rounded-2xl p-8">
          <Icon name="search_off" className="!text-[40px] text-outline" />
          <p className="mt-3 text-title-md text-on-surface">{error}</p>
          <Link href="/orders" className="mt-5 inline-flex h-11 items-center rounded-xl bg-brand-blue px-5 text-label-lg text-on-brand-blue">{t('orders.backToOrders')}</Link>
        </div>
      </div>
    );
  }
  if (!order) return <PageSkeleton rows={2} />;

  const a = order.address;
  const cancelled = order.status === 'CANCELLED';

  async function requestCancel() {
    if (reason.trim().length < 3) return toast(t('orders.cancelReasonNeeded'), 'error');
    setBusy(true);
    try {
      setOrder(await apiFetch<OrderDto>(`/orders/${id}/cancellation-request`, { method: 'POST', body: JSON.stringify({ reason: reason.trim() }) }));
      setCancelOpen(false);
      setReason('');
      toast(t('orders.cancelRequested'), 'info');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function withdrawCancel() {
    setBusy(true);
    try {
      setOrder(await apiFetch<OrderDto>(`/orders/${id}/cancellation-request`, { method: 'DELETE' }));
      toast(t('orders.cancelWithdrawn'), 'info');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function download(kind: 'invoice' | 'receipt') {
    if (!order) return;
    setBusy(true);
    try {
      await apiDownload(`/account/invoices/${order.id}/pdf?kind=${kind}`, `${order.number}-${kind}.pdf`);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  /** Buy again: the whole order, or the chosen lines. Today's price, stock and order rules apply. */
  async function buyAgain(itemIds?: string[]) {
    setBusy(true);
    try {
      const r = await apiFetch<ReorderResultDto>(`/orders/${id}/reorder`, { method: 'POST', body: JSON.stringify(itemIds ? { itemIds } : {}) });
      await reloadCart();
      setPicking(false);
      setChosen(new Set());
      if (r.added > 0) toast(t('orders.reorderAdded', { n: r.added }), 'success');
      if (r.skipped.length > 0) toast(t('orders.reorderSkipped', { list: r.skipped.map((x) => `${x.name} (${x.reason})`).join(', ') }), r.added > 0 ? 'info' : 'error');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function payNow() {
    setBusy(true);
    try {
      goToPayment(await apiFetch<PaymentRedirectDto>(`/orders/${id}/pay`, { method: 'POST' }));
    } catch (e) {
      toast((e as Error).message, 'error');
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-[1180px] px-4 pb-6 pt-6 md:px-6">
      <Breadcrumbs separator=">" items={[{ label: t('nav.myOrders'), href: '/orders' }, { label: t('orders.details') }]} />

      {placed && (
        <div className="celebrate glass-card mt-5 flex items-center gap-4 rounded-2xl border-success/40 p-4" role="status">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-success text-white"><Icon name="check" /></span>
          <div>
            <p className="text-title-md text-on-surface">{t('orders.placedTitle')}</p>
            <p className="text-body-md text-on-surface-variant">{t('orders.placedText', { number: order.number })}</p>
          </div>
        </div>
      )}
      {paymentReturn === 'return' && (
        <div className="glass-card mt-5 flex items-center gap-3 rounded-2xl p-4" role="status">
          <Icon name={order.paymentStatus === 'PAID' ? 'check_circle' : 'progress_activity'} className={order.paymentStatus === 'PAID' ? 'text-success' : 'animate-spin text-brand-blue'} />
          <p className="text-body-md text-on-surface">{order.paymentStatus === 'PAID' ? t('orders.paymentConfirmed') : t('orders.paymentChecking')}</p>
        </div>
      )}
      {(paymentReturn === 'cancelled' || order.paymentStatus === 'FAILED') && order.canPayOnline && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warning/40 bg-warning/10 p-4" role="alert">
          <p className="text-body-md text-on-surface">{t('orders.paymentNotDone')}</p>
          <button type="button" disabled={busy} onClick={() => void payNow()} className="btn-press inline-flex h-11 items-center gap-2 rounded-xl bg-brand-blue px-4 text-label-lg text-on-brand-blue disabled:opacity-60">
            <Icon name="credit_card" className="!text-[18px]" /> {t('orders.payNow')}
          </button>
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-[34px] font-bold text-on-surface md:text-[40px]">{t('orders.yourOrder')}</h1>
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(order.number);
                toast(t('orders.numberCopied'), 'info');
              } catch {
                // clipboard blocked
              }
            }}
            className="glass-card inline-flex items-center gap-2 rounded-xl px-3 py-1.5 font-display text-title-md text-brand-blue"
            aria-label={t('orders.copyNumber')}
          >
            #{order.number} <Icon name="content_copy" className="!text-[16px]" />
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-body-md text-on-surface-variant">
          <span className="inline-flex items-center gap-1.5"><Icon name="schedule" className="!text-[18px]" /> {t('orders.placedOn', { date: formatDateTime(order.placedAt, locale) })}</span>
          <StatusPill status={order.status} />
        </div>
      </div>

      {/* Progress */}
      <section className="glass-card mt-6 rounded-[28px] p-5 md:p-8" aria-labelledby="progress-title">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="progress-title" className="font-display text-[26px] text-on-surface">{t('orders.progressTitle')}</h2>
            <p className="text-body-md text-on-surface-variant">{cancelled ? t('orders.cancelledText', { reason: order.cancelReason ?? '' }) : t(`orders.now.${order.status}` as never)}</p>
          </div>
          {!cancelled && order.status !== 'DELIVERED' && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-blue-soft px-3 py-1.5 text-label-md text-brand-blue dark:bg-surface-container">
              <Icon name="refresh" className="!text-[16px]" /> {t('orders.liveUpdates')}
            </span>
          )}
        </div>
        {cancelled ? (
          <div className="mt-6 flex items-center gap-3 rounded-2xl bg-error-container p-4 text-on-error-container">
            <Icon name="cancel" /> {t('orders.cancelledOn', { date: formatDateTime(order.cancelledAt ?? order.placedAt, locale) })}
          </div>
        ) : (
          <div className="mt-6 sm:mt-8">
            <div>
              <OrderTimeline status={order.status} events={order.events} />
            </div>
          </div>
        )}
        {order.status === 'OUT_FOR_DELIVERY' && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-brand-blue-soft/60 p-4 dark:bg-surface-container">
            <p className="flex items-center gap-3 text-body-md text-on-surface">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-container-lowest text-brand-blue"><Icon name="local_shipping" /></span>
              {order.events.filter((e) => e.status === 'OUT_FOR_DELIVERY').at(-1)?.note ?? t('orders.onTheWay')}
            </p>
            {SUPPORT.phone && (
              <a href={telHref(SUPPORT.phone)} className="inline-flex h-10 items-center gap-2 rounded-xl bg-surface-container-lowest px-4 text-label-lg text-brand-blue">
                <Icon name="call" className="!text-[16px]" /> {SUPPORT.phone}
              </a>
            )}
          </div>
        )}
      </section>

      {(order.canInspect || order.inspection) && (
        <div className="mt-6">
          <InspectionPanel order={order} onChange={setOrder} />
        </div>
      )}
      {order.inspection?.status === 'SUBMITTED' && (
        <div className="mt-6">
          <ReturnPanel order={order} />
        </div>
      )}
      {order.status === 'OUT_FOR_DELIVERY' && !order.arrivedAt && !order.inspection && (
        <p className="mt-4 flex items-start gap-2 rounded-2xl border border-gold/40 bg-gold/10 px-4 py-3 text-body-sm text-on-surface">
          <Icon name="fact_check" className="!text-[18px] text-[#9a6b00] dark:text-gold" /> {t('inspect.when')}
        </p>
      )}

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          {/* Delivering to */}
          <section className="glass-card rounded-[28px] p-5 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-display text-[22px] text-on-surface">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-blue text-on-brand-blue"><Icon name="location_on" className="!text-[18px]" /></span>
                {t('orders.deliveringTo')}
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-brand-blue-soft px-3 py-1 text-label-sm text-brand-blue dark:bg-surface-container">
                <Icon name="lock" className="!text-[13px]" /> {t('orders.addressLocked')}
              </span>
            </div>
            <div className="mt-4 grid gap-4 rounded-2xl bg-brand-blue-soft/50 p-4 md:grid-cols-2 dark:bg-surface-container">
              <div>
                <p className="text-label-sm uppercase tracking-[0.06em] text-on-surface-variant">{t('orders.recipient')}</p>
                <p className="mt-1 text-title-sm text-on-surface">{a.label}</p>
                <p className="text-body-md text-on-surface-variant">{a.recipientName}</p>
                <p className="mt-1 flex items-center gap-1 text-body-md text-on-surface-variant"><Icon name="smartphone" className="!text-[15px]" /> {a.phone}</p>
              </div>
              <div>
                <p className="text-label-sm uppercase tracking-[0.06em] text-on-surface-variant">{t('orders.address')}</p>
                <p className="mt-1 text-body-md text-on-surface">{[a.line1, a.line2].filter(Boolean).join(', ')}</p>
                <p className="text-body-md text-on-surface-variant">{[a.city, a.district, a.province, a.postalCode].filter(Boolean).join(', ')}</p>
                {a.notes && (
                  <p className="mt-2 flex items-start gap-2 rounded-xl bg-surface-container-lowest p-2.5 text-body-sm text-on-surface">
                    <Icon name="error" className="mt-0.5 !text-[15px] text-gold" /> {a.notes}
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* Products */}
          <section className="glass-card rounded-[28px] p-5 md:p-6">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="font-display text-[22px] text-on-surface">{t('orders.productsTitle')}</h2>
                <p className="text-body-md text-on-surface-variant">{t('cart.countLine', { items: order.itemCount, units: order.unitCount })}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-brand-blue-soft px-3 py-1 text-label-sm text-brand-blue dark:bg-surface-container">{t('orders.priceLocked')}</span>
                {!picking ? (
                  <>
                    <button type="button" disabled={busy} onClick={() => setPicking(true)} className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-label-md text-brand-blue ring-1 ring-brand-blue/30 hover:bg-brand-blue-soft disabled:opacity-60">
                      <Icon name="checklist" className="!text-[16px]" /> {t('orders.chooseItems')}
                    </button>
                    <button type="button" disabled={busy} onClick={() => void buyAgain()} className="btn-press bg-gold inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-label-md text-on-gold disabled:opacity-60">
                      <Icon name="replay" className="!text-[16px]" /> {t('orders.buyAgainAll')}
                    </button>
                  </>
                ) : (
                  <>
                    <button type="button" onClick={() => { setPicking(false); setChosen(new Set()); }} className="inline-flex h-9 items-center rounded-xl px-3 text-label-md text-on-surface hover:bg-surface-container">
                      {t('orders.cancelChoose')}
                    </button>
                    <button type="button" disabled={busy || chosen.size === 0} onClick={() => void buyAgain([...chosen])} className="btn-press bg-gold inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-label-md text-on-gold disabled:opacity-50">
                      <Icon name="add_shopping_cart" className="!text-[16px]" /> {t('orders.addChosen', { n: chosen.size })}
                    </button>
                  </>
                )}
              </div>
            </div>
            <p className="mt-2 text-body-sm text-on-surface-variant">{t('orders.buyAgainNote')}</p>
            <ul className="mt-4 space-y-3">
              {order.lines.map((l) => (
                <li key={l.id} className={`flex gap-3 rounded-2xl p-3 transition-colors sm:gap-4 ${picking && chosen.has(l.id) ? 'bg-gold/15 ring-1 ring-gold/60' : 'bg-brand-blue-soft/50 dark:bg-surface-container'}`}>
                  {picking && (
                    <input
                      type="checkbox"
                      checked={chosen.has(l.id)}
                      onChange={(e) => setChosen((c) => { const n = new Set(c); if (e.target.checked) n.add(l.id); else n.delete(l.id); return n; })}
                      aria-label={t('orders.choose', { name: l.productName })}
                      className="mt-1 h-5 w-5 shrink-0 accent-[var(--c-gold)]"
                    />
                  )}
                  <span className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-surface-container-lowest sm:h-20 sm:w-20">
                    {l.imageUrl && <img src={l.imageUrl} alt="" className="h-full w-full object-cover" />}
                  </span>
                  {/* Phones: details on top, quantity and prices on one row below (no squeezed columns). */}
                  <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-label-sm uppercase tracking-[0.06em] text-brand-blue">{l.brandName ?? t('cart.salonSupply')}</p>
                    {l.productId ? (
                      <Link href={`/products/${l.productId}`} className="font-display text-[15px] font-semibold leading-5 text-on-surface hover:text-brand-blue sm:text-title-md">{l.productName}</Link>
                    ) : (
                      <p className="font-display text-[15px] font-semibold leading-5 text-on-surface sm:text-title-md">{l.productName}</p>
                    )}
                    <p className="text-body-sm text-on-surface-variant">
                      {l.packLabel ?? l.variantName} · {t('product.sku')}: <span className="font-mono">{l.sku}</span>
                    </p>
                    <p className="hidden text-body-sm text-on-surface-variant sm:block">{t('checkout.qty', { qty: l.quantity })}</p>
                  </div>
                  <div className="flex items-end justify-between gap-3 sm:block sm:text-right">
                    <p className="min-w-0 text-body-sm text-on-surface-variant tabular">
                      <span className="inline-block whitespace-nowrap sm:hidden">{t('checkout.qty', { qty: l.quantity })} ·&nbsp;</span>
                      <span className="inline-block whitespace-nowrap">{t('checkout.unit', { price: formatLkr(l.unitPrice) })}</span>
                    </p>
                    <p className="shrink-0 whitespace-nowrap font-display text-title-md font-bold text-on-surface tabular">{formatLkr(l.lineTotal)}</p>
                  </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {/* Payment */}
          <section className="glass-card rounded-[28px] p-5 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-[22px] text-on-surface">{t('orders.paymentTitle')}</h2>
              <PaymentPill status={order.paymentStatus} method={order.paymentMethod} />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-3">
              <div className="rounded-2xl bg-brand-blue-soft/50 p-3 sm:p-4 dark:bg-surface-container">
                <p className="text-label-sm uppercase text-on-surface-variant">{t('orders.method')}</p>
                <p className="mt-1 text-title-sm text-on-surface">{t(PAYMENT_METHOD_KEY[order.paymentMethod])}</p>
              </div>
              <div className="order-last col-span-2 rounded-2xl bg-brand-blue-soft/50 p-3 sm:p-4 md:order-none md:col-span-1 dark:bg-surface-container">
                <p className="text-label-sm uppercase text-on-surface-variant">{t('orders.reference')}</p>
                <p className="mt-1 font-mono text-title-sm text-brand-blue">{order.paymentRef ?? order.number}</p>
                {order.paidAt && <p className="text-body-sm text-on-surface-variant">{formatDateTime(order.paidAt, locale)}</p>}
              </div>
              <div className="rounded-2xl bg-brand-blue-soft/50 p-3 sm:p-4 dark:bg-surface-container">
                <p className="text-label-sm uppercase text-on-surface-variant">{order.paymentStatus === 'PAID' ? t('orders.paid') : t('orders.toPay')}</p>
                <p className="mt-1 font-display text-title-lg font-bold text-on-surface tabular">{formatLkr(order.paymentStatus === 'PAID' ? order.total : Number(order.codDue) > 0 ? order.codDue : order.total)}</p>
              </div>
            </div>
            {order.paymentMethod === 'CASH_ON_DELIVERY' && Number(order.codCollected) > 0 && order.paymentStatus !== 'PAID' && (
              <div className="mt-3 rounded-2xl border border-gold/50 bg-gold/10 p-4">
                <p className="text-label-lg text-on-surface">{t('orders.codPartial', { collected: formatLkr(order.codCollected), due: formatLkr(order.codDue) })}</p>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-container">
                  <div className="h-full rounded-full bg-gold" style={{ width: `${Math.min(100, (Number(order.codCollected) / Number(order.total)) * 100)}%` }} />
                </div>
              </div>
            )}
            <p className="mt-3 text-body-sm text-on-surface-variant">{order.paymentMethod === 'CASH_ON_DELIVERY' ? t('orders.codRule') : t('orders.onlineRule')}</p>
            {!cancelled && (
              <div className="mt-4 flex flex-wrap justify-end gap-2">
                <button type="button" disabled={busy} onClick={() => void download('invoice')} className="inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-label-lg text-brand-blue ring-1 ring-brand-blue/30 hover:bg-brand-blue-soft disabled:opacity-60">
                  <Icon name="picture_as_pdf" className="!text-[18px]" /> {t('orders.invoicePdf')}
                </button>
                {order.paymentStatus === 'PAID' && (
                  <button type="button" disabled={busy} onClick={() => void download('receipt')} className="inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-label-lg text-brand-blue ring-1 ring-brand-blue/30 hover:bg-brand-blue-soft disabled:opacity-60">
                    <Icon name="receipt" className="!text-[18px]" /> {t('orders.receiptPdf')}
                  </button>
                )}
              </div>
            )}
          </section>
        </div>

        {/* Summary + support */}
        <aside className="h-fit space-y-6 lg:sticky lg:top-24">
          <section className="glass-card rounded-[28px] p-6">
            <h2 className="font-display text-[24px] text-on-surface">{t('cart.summaryTitle')}</h2>
            <dl className="mt-4 space-y-3 text-body-md">
              <div className="flex justify-between gap-3">
                <dt className="text-on-surface-variant">{t('cart.subtotalUnits', { units: order.unitCount })}</dt>
                <dd className="font-semibold text-on-surface tabular">{formatLkr(order.subtotal)}</dd>
              </div>
              {Number(order.discount) > 0 && (
                <div className="flex justify-between gap-3">
                  <dt className="text-on-surface-variant">{t('checkout.loyaltyDiscount')}</dt>
                  <dd className="font-semibold text-success tabular">−{formatLkr(order.discount)}</dd>
                </div>
              )}
              <div className="flex justify-between gap-3">
                <dt className="text-on-surface-variant">{t('cart.delivery')}</dt>
                <dd className={`font-semibold tabular ${Number(order.deliveryFee) === 0 ? 'text-success' : 'text-on-surface'}`}>
                  {Number(order.deliveryFee) === 0 ? t('cart.free') : formatLkr(order.deliveryFee)}
                </dd>
              </div>
            </dl>
            <div className="total-gold mt-4 rounded-2xl bg-brand-blue-soft/60 p-4 dark:bg-surface-container">
              <p className="text-label-sm uppercase tracking-[0.06em] text-on-surface-variant">{t('orders.finalTotal')}</p>
              <p className="font-display text-[30px] font-bold text-brand-blue tabular">{formatLkr(order.total)}</p>
            </div>
          </section>

          <section className="glass-card rounded-[28px] p-6">
            <h2 className="font-display text-[22px] text-on-surface">{t('orders.supportTitle')}</h2>
            <p className="mt-1 text-body-md text-on-surface-variant">{t('orders.supportText', { number: order.number })}</p>
            <Link href={`/support/orders?order=${order.id}`} className="btn-press mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-brand-blue text-label-lg text-on-brand-blue">
              <Icon name="chat" className="!text-[18px]" /> {t('orders.getHelp')}
            </Link>
            {SUPPORT.phone && (
              <a href={telHref(SUPPORT.phone)} className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-brand-blue-soft text-label-lg text-brand-blue dark:bg-surface-container">
                <Icon name="call" className="!text-[18px]" /> {SUPPORT.phone}
              </a>
            )}
            <CancellationBox order={order} busy={busy} onRequest={() => setCancelOpen(true)} onWithdraw={() => void withdrawCancel()} />
          </section>
        </aside>
      </div>

      <div className="glass-card mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
        <Link href={backHref} className="inline-flex h-11 items-center gap-2 rounded-xl bg-brand-blue-soft px-4 text-label-lg text-brand-blue dark:bg-surface-container">
          <Icon name="arrow_back" className="!text-[18px]" /> {t('orders.backToOrders')}
        </Link>
        <button type="button" onClick={() => router.push('/')} className="btn-press inline-flex h-11 items-center gap-2 rounded-xl bg-navy-deep px-5 text-label-lg text-on-navy dark:bg-brand-blue">
          {t('cart.continueShopping')} <Icon name="arrow_forward" className="!text-[18px]" />
        </button>
      </div>

      <Modal open={cancelOpen} title={t('orders.cancelRequestTitle')} onClose={() => setCancelOpen(false)}>
        <p className="text-body-md text-on-surface-variant">{t('orders.cancelRequestText')}</p>
        <label htmlFor="cancel-reason" className="mt-4 block text-label-lg text-on-surface">{t('orders.cancelReason')} *</label>
        <textarea
          id="cancel-reason"
          value={reason}
          maxLength={300}
          onChange={(e) => setReason(e.target.value)}
          className="mt-1.5 min-h-20 w-full rounded-xl border border-border bg-input px-3 py-2 text-body-md text-on-surface focus:border-brand-blue focus:outline-none"
        />
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => setCancelOpen(false)} className="h-11 rounded-xl px-4 text-label-lg text-on-surface hover:bg-surface-container">
            {t('orders.keepOrder')}
          </button>
          <button type="button" disabled={busy || reason.trim().length < 3} onClick={() => void requestCancel()} className="h-11 rounded-xl bg-error px-4 text-label-lg text-on-error disabled:opacity-60">
            {t('orders.sendCancelRequest')}
          </button>
        </div>
      </Modal>
    </div>
  );
}

/** Cancellation request status (H10): customers ask, the accounts team decides. */
function CancellationBox({ order, busy, onRequest, onWithdraw }: { order: OrderDto; busy: boolean; onRequest: () => void; onWithdraw: () => void }) {
  const { t, locale } = useT();
  const c = order.cancellation;
  const pending = c?.status === 'PENDING';
  return (
    <div className="mt-4 space-y-3">
      {c && c.status !== 'WITHDRAWN' && (
        <div
          role="status"
          className={`rounded-2xl p-3.5 text-body-sm ${pending ? 'border border-gold/60 bg-gold/10' : c.status === 'REJECTED' ? 'bg-surface-container-low' : 'bg-error-container text-on-error-container'}`}
        >
          <p className="flex items-center gap-2 text-label-lg text-on-surface">
            <Icon name={pending ? 'hourglass_top' : c.status === 'REJECTED' ? 'do_not_disturb_on' : 'cancel'} className="!text-[18px]" />
            {t(`orders.cancel.${c.status}` as never)}
          </p>
          <p className="mt-1 text-on-surface-variant">{t('orders.cancelYourReason', { reason: c.reason })}</p>
          <p className="text-on-surface-variant">{formatDateTime(c.decidedAt ?? c.requestedAt, locale)}</p>
          {c.decisionNote && <p className="mt-1 text-on-surface">“{c.decisionNote}”</p>}
          {pending && (
            <button type="button" disabled={busy} onClick={onWithdraw} className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-label-md text-brand-blue ring-1 ring-brand-blue/30 hover:bg-brand-blue-soft disabled:opacity-60">
              <Icon name="undo" className="!text-[16px]" /> {t('orders.withdrawCancel')}
            </button>
          )}
        </div>
      )}
      {order.canRequestCancel ? (
        <button type="button" onClick={onRequest} className="flex w-full items-center justify-center gap-2 rounded-xl py-2 text-label-lg text-error hover:bg-error-container">
          <Icon name="cancel" className="!text-[18px]" /> {t('orders.requestCancel')}
        </button>
      ) : (
        !pending &&
        order.status !== 'CANCELLED' &&
        order.status !== 'DELIVERED' && (
          <p className="flex items-start gap-2 rounded-xl bg-surface-container-low p-3 text-body-sm text-on-surface-variant">
            <Icon name="block" className="mt-0.5 !text-[16px]" /> {t('orders.cannotCancel')}
          </p>
        )
      )}
    </div>
  );
}
