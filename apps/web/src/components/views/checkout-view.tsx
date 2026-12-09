'use client';
/* eslint-disable @next/next/no-img-element */
import {
  formatLkr,
  isValidDistrict,
  normalizeSriLankanPhone,
  SRI_LANKA_DISTRICTS,
  SRI_LANKA_PROVINCES,
  type CheckoutDto,
  type DeliveryOptionDto,
  type PaymentMethod,
  type PaymentRedirectDto,
  type PlaceOrderResultDto,
} from '@bossone/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useT } from '@/i18n/provider';
import { MobileActionBar } from '../mobile-action-bar';
import type { TKey } from '@/i18n/translate';
import { apiFetch, ApiError } from '@/lib/api';
import { SUPPORT, telHref } from '@/lib/support';
import { PageSkeleton } from '../customer-gate';
import { useShop } from '../shop-context';
import { Portal, useOverlay } from '../overlay';
import { Icon } from '../ui';

const PAYMENT_INFO: Record<PaymentMethod, { icon: string; title: TKey; sub: TKey; text: TKey; foot: TKey }> = {
  ONLINE_CARD: { icon: 'credit_card', title: 'checkout.payOnline', sub: 'checkout.payOnlineSub', text: 'checkout.payOnlineText', foot: 'checkout.payOnlineFoot' },
  CASH_ON_DELIVERY: { icon: 'payments', title: 'checkout.payCod', sub: 'checkout.payCodSub', text: 'checkout.payCodText', foot: 'checkout.payCodFoot' },
};

/** A random id for this checkout; the API uses it to ignore a second submit of the same order. */
function newToken(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  // Older browsers / plain-http LAN addresses.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/** Sends the browser to the PayHere payment page with the signed form from the API. */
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

/** H04 - Checkout: delivery branch, payment method, review, place order. */
export function CheckoutView({ initial = null }: { initial?: CheckoutDto | null } = {}) {
  const { t } = useT();
  const router = useRouter();
  const { cart, reloadCart, toast } = useShop();
  const [data, setData] = useState<CheckoutDto | null>(initial);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [addressId, setAddressId] = useState<string | null>(initial?.addresses[0]?.id ?? null);
  const [payment, setPayment] = useState<PaymentMethod | null>(initial?.payments.find((p) => p.available)?.method ?? null);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const token = useRef<string>(newToken());

  const load = useCallback(async () => {
    try {
      const next = await apiFetch<CheckoutDto>('/checkout');
      setData(next);
      setLoadError(null);
      setAddressId((current) => (current && next.addresses.some((a) => a.id === current) ? current : (next.addresses[0]?.id ?? null)));
      setPayment((current) => {
        const ok = next.payments.filter((p) => p.available);
        return current && ok.some((p) => p.method === current) ? current : (ok[0]?.method ?? null);
      });
    } catch (e) {
      setLoadError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loadError) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="glass-card rounded-2xl p-8">
          <Icon name="cloud_off" className="!text-[40px] text-outline" />
          <p className="mt-3 text-title-md text-on-surface">{loadError}</p>
          <button type="button" onClick={() => void load()} className="mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-brand-blue px-5 text-label-lg text-on-brand-blue">
            <Icon name="refresh" className="!text-[18px]" /> {t('errors.tryAgain')}
          </button>
        </div>
      </div>
    );
  }
  if (!data || !cart) return <PageSkeleton rows={2} />;

  if (data.itemCount === 0) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="glass-card rounded-2xl p-8">
          <Icon name="shopping_bag" className="!text-[40px] text-brand-blue" />
          <p className="mt-3 text-title-md text-on-surface">{t('shop.cartEmptyTitle')}</p>
          <Link href="/" className="mt-5 inline-flex h-11 items-center rounded-xl bg-brand-blue px-5 text-label-lg text-on-brand-blue">{t('nav.myPicks')}</Link>
        </div>
      </div>
    );
  }

  const address = data.addresses.find((a) => a.id === addressId) ?? null;
  const canPlace = data.ready && !!address && !!payment && !busy;
  const fee = Number(data.deliveryFee);

  async function place() {
    if (!address || !payment) return;
    setBusy(true);
    setError(null);
    try {
      const result = await apiFetch<PlaceOrderResultDto>('/orders', {
        method: 'POST',
        body: JSON.stringify({ addressId: address.id, paymentMethod: payment, notes: notes.trim() || undefined, checkoutToken: token.current }),
      });
      await reloadCart();
      if (result.payment) {
        goToPayment(result.payment);
        return; // the browser is leaving for the payment page
      }
      router.replace(`/orders/${result.order.id}?placed=1`);
    } catch (e) {
      const message = (e as Error).message;
      setError(message);
      toast(message, 'error');
      // Stock or prices changed: show the latest figures. A new token lets the customer try again.
      if (e instanceof ApiError && (e.status === 409 || e.status === 400)) {
        token.current = newToken();
        await Promise.all([reloadCart(), load()]);
      }
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-[1280px] px-4 pb-6 pt-6 md:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="flex flex-wrap items-center gap-2 text-label-md uppercase tracking-[0.08em] text-on-surface-variant">
            {t('checkout.eyebrow')}
            <span className="h-1 w-1 rounded-full bg-outline" />
            <span className="text-brand-blue">{t('checkout.securedAccount')}</span>
          </p>
          <h1 className="mt-1 font-display text-[36px] font-bold text-on-surface md:text-[42px]">{t('checkout.title')}</h1>
          <p className="max-w-xl text-body-lg text-on-surface-variant">{t('checkout.subtitle')}</p>
        </div>
        <nav aria-label={t('checkout.steps')} className="glass-card flex items-center gap-1 rounded-full p-1">
          <Link href="/cart" className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-label-md text-on-surface hover:bg-surface-container">
            <Icon name="shopping_bag" className="!text-[16px]" /> {t('checkout.stepCart', { count: data.itemCount })}
          </Link>
          <Icon name="chevron_right" className="!text-[16px] text-outline" />
          <span aria-current="step" className="inline-flex items-center gap-1.5 rounded-full bg-brand-blue px-3 py-1.5 text-label-md text-on-brand-blue">
            <Icon name="check_circle" className="!text-[16px]" /> {t('checkout.title')}
          </span>
        </nav>
      </div>

      {!data.ready && (
        <div role="alert" className="mt-6 rounded-2xl border border-warning/40 bg-warning/10 p-4 text-body-md text-on-surface">
          <p className="font-semibold">{t('cart.problemTitle')}</p>
          <ul className="mt-1 list-disc pl-5">{data.problems.map((p) => <li key={p}>{p}</li>)}</ul>
          <Link href="/cart" className="mt-2 inline-flex items-center gap-1 font-semibold text-brand-blue hover:underline">
            {t('checkout.editCart')} <Icon name="arrow_forward" className="!text-[16px]" />
          </Link>
        </div>
      )}

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 space-y-6">
          {/* Step 1: delivery */}
          <section className="glass-card rounded-[28px] p-5 md:p-7" aria-labelledby="step-delivery">
            <StepTitle n={1} icon="local_shipping" id="step-delivery" title={t('checkout.deliveryTitle')} text={t('checkout.deliveryText')}>
              <button type="button" onClick={() => setAddOpen(true)} className="inline-flex items-center gap-1.5 rounded-xl bg-brand-blue-soft px-3 py-2 text-label-md text-brand-blue hover:brightness-95 dark:bg-surface-container">
                <Icon name="add" className="!text-[16px]" /> {t('checkout.addBranch')}
              </button>
            </StepTitle>

            {data.addresses.length === 0 ? (
              <div className="mt-5 rounded-2xl border border-dashed border-brand-blue/40 p-6 text-center">
                <p className="text-body-md text-on-surface-variant">{t('checkout.noBranches')}</p>
                <button type="button" onClick={() => setAddOpen(true)} className="mt-3 inline-flex h-11 items-center gap-2 rounded-xl bg-brand-blue px-4 text-label-lg text-on-brand-blue">
                  <Icon name="add" className="!text-[18px]" /> {t('checkout.addBranch')}
                </button>
              </div>
            ) : (
              <BranchPicker addresses={data.addresses} value={addressId} onChange={setAddressId} />
            )}

            {address && (
              <div className="mt-5 rounded-2xl border border-brand-blue/25 bg-brand-blue-soft/50 p-4 dark:bg-surface-container">
                <p className="flex items-center gap-2 text-label-sm uppercase tracking-[0.08em] text-on-surface-variant">
                  <Icon name="location_on" className="!text-[16px] text-brand-blue" /> {t('checkout.deliveringTo')}
                </p>
                <p className="mt-1 font-display text-title-md text-on-surface">{address.label}</p>
                <p className="text-body-md text-on-surface-variant">
                  {[address.line1, address.line2, address.city, address.district, address.postalCode].filter(Boolean).join(', ')}
                </p>
                <p className="text-body-md text-on-surface-variant">{t('checkout.receiver', { name: address.recipientName, phone: address.phone })}</p>
                <label className="mt-4 block text-label-lg text-on-surface" htmlFor="delivery-notes">
                  {t('checkout.instructions')} <span className="font-normal text-on-surface-variant">({t('common.optional')})</span>
                </label>
                <textarea
                  id="delivery-notes"
                  value={notes}
                  maxLength={500}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={address.notes ?? t('checkout.instructionsPlaceholder')}
                  className="mt-2 min-h-20 w-full rounded-xl border border-border bg-input px-3 py-2.5 text-body-md text-on-surface placeholder:text-text-muted focus:border-brand-blue focus:outline-none focus:ring-4 focus:ring-brand-blue/15"
                />
                <p className="mt-3 flex items-center gap-2 text-label-md text-brand-blue">
                  <Icon name="local_shipping" className="!text-[16px]" />
                  {fee === 0 ? t('checkout.freeDelivery') : t('checkout.deliveryFee', { fee: formatLkr(fee), free: formatLkr(data.freeDeliveryFrom) })}
                </p>
              </div>
            )}
          </section>

          {/* Step 2: payment */}
          <section className="glass-card rounded-[28px] p-5 md:p-7" aria-labelledby="step-payment">
            <StepTitle n={2} icon="credit_card" id="step-payment" title={t('checkout.paymentTitle')} text={t('checkout.paymentText')} />
            <div role="radiogroup" aria-labelledby="step-payment" className="mt-5 grid gap-3 md:grid-cols-2">
              {data.payments.filter((p) => PAYMENT_INFO[p.method]).map((p) => {
                const info = PAYMENT_INFO[p.method];
                const on = payment === p.method;
                return (
                  <button
                    key={p.method}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    disabled={!p.available}
                    onClick={() => setPayment(p.method)}
                    className={`pay-card flex flex-col overflow-hidden rounded-2xl border text-left transition ${
                      on ? 'border-navy-deep bg-navy-deep text-on-navy shadow-[0_16px_30px_-18px_rgb(15_32_66/0.9)] dark:border-brand-blue dark:bg-brand-blue' : 'border-border bg-surface-container-lowest text-on-surface hover:border-brand-blue/50'
                    } disabled:cursor-not-allowed disabled:opacity-55`}
                  >
                    <span className="flex items-start justify-between gap-2 p-4 pb-2">
                      <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${on ? 'bg-white/15' : 'bg-brand-blue-soft text-brand-blue'}`}>
                        <Icon name={info.icon} />
                      </span>
                      <span className={`mt-1 flex h-5 w-5 items-center justify-center rounded-full border-2 ${on ? 'border-white bg-white text-navy-deep' : 'border-outline'}`}>
                        {on && <Icon name="check" className="!text-[13px]" />}
                      </span>
                    </span>
                    <span className="px-4">
                      <span className="block font-display text-title-md">{t(info.title)}</span>
                      <span className={`block text-label-sm ${on ? 'text-on-navy-muted' : 'text-on-surface-variant'}`}>{t(info.sub)}</span>
                      <span className={`mt-2 block text-body-sm ${on ? 'text-on-navy-muted' : 'text-on-surface-variant'}`}>{p.available ? t(info.text) : p.reason}</span>
                    </span>
                    <span className={`mt-auto px-4 py-2.5 text-label-sm ${on ? 'bg-white/10' : 'bg-surface-container-low'}`}>{t(info.foot)}</span>
                  </button>
                );
              })}
            </div>
            <p className="mt-4 flex items-start gap-2 rounded-2xl border border-gold/40 bg-gold/10 px-4 py-3 text-body-sm text-on-surface">
              <Icon name="verified_user" className="!text-[18px] text-[#9a6b00] dark:text-gold" />
              <span>{t('checkout.paymentRule')}</span>
            </p>
            <ul className="mt-4 flex flex-wrap gap-2 text-label-md text-on-surface">
              {(['checkout.secure1', 'checkout.secure2', 'checkout.secure3'] as TKey[]).map((key, i) => (
                <li key={key} className="inline-flex items-center gap-1.5 rounded-xl bg-surface-container-low px-3 py-2">
                  <Icon name={['lock', 'receipt_long', 'sms'][i]} className="!text-[16px] text-brand-blue" /> {t(key)}
                </li>
              ))}
            </ul>
          </section>

          {/* Step 3: review */}
          <section className="glass-card rounded-[28px] p-5 md:p-7" aria-labelledby="step-review">
            <StepTitle n={3} icon="receipt_long" id="step-review" title={t('checkout.reviewTitle')} text={t('cart.countLine', { items: cart.count, units: cart.units })}>
              <Link href="/cart" className="inline-flex items-center gap-1 text-label-lg text-brand-blue hover:underline">
                {t('checkout.editCart')} <Icon name="arrow_forward" className="!text-[16px]" />
              </Link>
            </StepTitle>
            <ul className="mt-5 space-y-3">
              {cart.items.map((line) => (
                <li key={line.id} className="flex items-center gap-4 rounded-2xl bg-brand-blue-soft/50 p-3 dark:bg-surface-container">
                  <span className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-surface-container-lowest">
                    {line.product.imageUrl && <img src={line.product.imageUrl} alt="" className="h-full w-full object-cover" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2 text-label-sm uppercase text-on-surface-variant">
                      {line.product.brandName ?? t('cart.salonSupply')}
                      <span className="rounded-full bg-surface-container-lowest px-2 py-0.5 normal-case text-on-surface-variant">{line.variant.sku}</span>
                    </span>
                    <span className="block truncate text-label-lg text-on-surface">{line.product.name}</span>
                    <span className="block text-body-sm text-on-surface-variant">
                      {line.variant.packLabel ?? line.variant.name} · {t('checkout.qty', { qty: line.quantity })}
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="block font-display text-title-md font-bold text-on-surface tabular">{formatLkr(line.lineTotal)}</span>
                    <span className="block text-body-sm text-on-surface-variant tabular">{t('checkout.unit', { price: formatLkr(line.unitPrice) })}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* Summary */}
        <aside className="h-fit space-y-4 lg:sticky lg:top-24">
          <div className="glass-card rounded-[28px] p-6">
            <p className="text-label-sm uppercase tracking-[0.08em] text-on-surface-variant">{t('checkout.summaryEyebrow')}</p>
            <h2 className="font-display text-[26px] text-on-surface">{t('checkout.summaryTitle')}</h2>
            {address && (
              <div className="mt-4 flex items-center gap-3 rounded-2xl border border-border p-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-blue-soft text-brand-blue"><Icon name="storefront" className="!text-[18px]" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-label-sm uppercase text-on-surface-variant">{t('checkout.deliveringTo')}</span>
                  <span className="block truncate text-label-lg text-on-surface">{address.label}</span>
                </span>
                <span className="rounded-lg bg-success/15 px-2 py-0.5 text-label-sm text-success">{t('checkout.selected')}</span>
              </div>
            )}
            <dl className="mt-5 space-y-3 text-body-md">
              <div className="flex justify-between gap-3">
                <dt className="text-on-surface-variant">{t('cart.subtotalUnits', { units: data.unitCount })}</dt>
                <dd className="font-semibold text-on-surface tabular">{formatLkr(data.subtotal)}</dd>
              </div>
              {Number(data.discount) > 0 && (
                <div className="flex justify-between gap-3">
                  <dt className="inline-flex items-center gap-1.5 text-on-surface-variant">
                    <Icon name="sell" className="!text-[16px] text-[#9a6b00] dark:text-gold" /> {t('checkout.loyaltyDiscount')}
                  </dt>
                  <dd className="font-semibold text-success tabular">−{formatLkr(data.discount)}</dd>
                </div>
              )}
              <div className="flex justify-between gap-3">
                <dt className="text-on-surface-variant">{t('cart.delivery')}</dt>
                <dd className={`font-semibold tabular ${fee === 0 ? 'text-success' : 'text-on-surface'}`}>{fee === 0 ? t('cart.free') : formatLkr(fee)}</dd>
              </div>
            </dl>
            <div className="mt-5 flex items-end justify-between border-t border-border pt-5">
              <span className="text-title-md text-on-surface">{t('checkout.finalTotal')}</span>
              <span className="font-display text-[30px] font-bold text-brand-blue tabular">{formatLkr(data.total)}</span>
            </div>
            <p className="mt-1 text-body-sm text-on-surface-variant">{t('checkout.priceLock')}</p>

            {error && <p role="alert" className="mt-4 rounded-xl bg-error-container px-3 py-2 text-body-sm text-on-error-container">{error}</p>}

            <button
              type="button"
              disabled={!canPlace}
              onClick={() => void place()}
              className="btn-press mt-5 flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-navy-deep text-title-md text-on-navy shadow-[0_14px_28px_-14px_rgb(15_32_66/0.9)] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-brand-blue"
            >
              <Icon name={busy ? 'progress_activity' : 'lock'} className={busy ? 'animate-spin' : ''} />
              {busy ? t('checkout.placing') : payment === 'ONLINE_CARD' ? t('checkout.continuePay') : t('checkout.placeOrder')}
            </button>
            <p className="mt-2 text-center text-body-sm text-on-surface-variant">{payment === 'ONLINE_CARD' ? t('checkout.payNote') : t('checkout.placeNote')}</p>

            <ul className="mt-5 space-y-2 rounded-2xl bg-brand-blue-soft/50 p-4 text-body-sm text-on-surface dark:bg-surface-container">
              {(['checkout.assure1', 'checkout.assure2', 'checkout.assure3'] as TKey[]).map((key) => (
                <li key={key} className="flex items-start gap-2">
                  <Icon name="check_circle" className="mt-0.5 !text-[16px] text-brand-blue" /> {t(key)}
                </li>
              ))}
            </ul>
            <p className="mt-4 flex items-center justify-between gap-2 text-body-md text-on-surface-variant">
              <span className="inline-flex items-center gap-1.5"><Icon name="support_agent" className="!text-[18px]" /> {t('cart.needHelp')}</span>
              {SUPPORT.phone ? (
                <a href={telHref(SUPPORT.phone)} className="font-semibold text-brand-blue">{SUPPORT.phone}</a>
              ) : (
                <Link href="/help-desk" className="font-semibold text-brand-blue">{t('nav.customerHelp')}</Link>
              )}
            </p>
          </div>
        </aside>
      </div>

      {addOpen && (
        <AddBranchPanel
          onClose={() => setAddOpen(false)}
          onSaved={async (id) => {
            setAddOpen(false);
            await load();
            setAddressId(id);
            toast(t('checkout.branchSaved'));
          }}
        />
      )}

      <MobileActionBar label={t('checkout.finalTotal')} amount={formatLkr(data.total)}>
        <button
          type="button"
          disabled={!canPlace}
          onClick={() => void place()}
          className="btn-press flex h-12 w-full items-center justify-center gap-1.5 rounded-2xl bg-navy-deep px-3 text-label-lg text-on-navy disabled:cursor-not-allowed disabled:opacity-50 dark:bg-brand-blue"
        >
          <Icon name={busy ? 'progress_activity' : 'lock'} className={`!text-[18px] ${busy ? 'animate-spin' : ''}`} />
          {busy ? t('checkout.placing') : payment === 'ONLINE_CARD' ? t('checkout.payShort') : t('checkout.placeOrder')}
        </button>
      </MobileActionBar>
    </div>
  );
}

function StepTitle({ n, icon, id, title, text, children }: { n: number; icon: string; id: string; title: string; text: string; children?: React.ReactNode }) {
  const { t } = useT();
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-blue-soft text-brand-blue dark:bg-surface-container">
          <Icon name={icon} />
        </span>
        <div>
          <h2 id={id} className="flex flex-wrap items-center gap-2 font-display text-[22px] text-on-surface">
            {title}
            <span className="rounded-full bg-brand-blue-soft px-2 py-0.5 text-label-sm font-semibold text-brand-blue dark:bg-surface-container">{t('checkout.step', { n })}</span>
          </h2>
          <p className="text-body-md text-on-surface-variant">{text}</p>
        </div>
      </div>
      {children}
    </div>
  );
}

/** Horizontal list of saved delivery branches with arrows (H04). */
function BranchPicker({ addresses, value, onChange }: { addresses: DeliveryOptionDto[]; value: string | null; onChange: (id: string) => void }) {
  const { t } = useT();
  const rail = useRef<HTMLDivElement>(null);
  const index = Math.max(0, addresses.findIndex((a) => a.id === value));
  const scroll = (dir: 1 | -1) => rail.current?.scrollBy({ left: dir * 300, behavior: 'smooth' });
  return (
    <div className="mt-5">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-label-md text-on-surface-variant">{t('checkout.showingBranch', { n: index + 1, total: addresses.length })}</span>
        {addresses.length > 1 && (
          <span className="flex gap-1">
            <button type="button" aria-label={t('common.previous')} onClick={() => scroll(-1)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-border hover:bg-surface-container">
              <Icon name="chevron_left" className="!text-[18px]" />
            </button>
            <button type="button" aria-label={t('common.next')} onClick={() => scroll(1)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-border hover:bg-surface-container">
              <Icon name="chevron_right" className="!text-[18px]" />
            </button>
          </span>
        )}
      </div>
      <div ref={rail} role="radiogroup" aria-label={t('checkout.deliveryTitle')} className="no-scrollbar -mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-2">
        {addresses.map((a) => {
          const on = a.id === value;
          return (
            <button
              key={a.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(a.id)}
              className={`flex w-[270px] shrink-0 snap-start flex-col rounded-2xl border p-4 text-left transition ${
                on ? 'border-navy-deep bg-navy-deep text-on-navy shadow-[0_16px_30px_-18px_rgb(15_32_66/0.9)] dark:border-brand-blue dark:bg-brand-blue' : 'border-border bg-surface-container-lowest text-on-surface hover:border-brand-blue/50'
              }`}
            >
              <span className="flex items-start justify-between gap-2">
                <span className="font-display text-title-md">{a.label}</span>
                {on && (
                  <span className="inline-flex items-center gap-1 text-label-sm">
                    <Icon name="check" className="!text-[14px]" /> {t('checkout.selected')}
                  </span>
                )}
              </span>
              {a.isDefault && (
                <span className={`mt-2 w-fit rounded-md px-2 py-0.5 text-label-sm ${on ? 'bg-gold text-on-gold' : 'bg-gold/20 text-on-surface'}`}>{t('checkout.default')}</span>
              )}
              <span className={`mt-3 space-y-1 text-body-sm ${on ? 'text-on-navy-muted' : 'text-on-surface-variant'}`}>
                <span className="flex items-center gap-1.5"><Icon name="person" className="!text-[15px]" /> {a.recipientName}</span>
                <span className="flex items-center gap-1.5"><Icon name="smartphone" className="!text-[15px]" /> {a.phone}</span>
                <span className="flex items-start gap-1.5"><Icon name="location_on" className="mt-0.5 !text-[15px]" /> <span className="line-clamp-2">{[a.line1, a.city].join(', ')}</span></span>
              </span>
              <span className={`mt-4 inline-flex w-fit items-center gap-1 rounded-full px-3 py-1 text-label-md ${on ? 'bg-white/15' : 'bg-brand-blue-soft text-brand-blue'}`}>
                {on ? <><Icon name="check_circle" className="!text-[15px]" /> {t('checkout.deliveringHere')}</> : t('checkout.deliverHere')}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface BranchForm {
  label: string;
  recipientName: string;
  phone: string;
  line1: string;
  line2: string;
  city: string;
  province: string;
  district: string;
  postalCode: string;
  driverNotes: string;
  latitude?: number;
  longitude?: number;
}

const EMPTY_BRANCH: BranchForm = { label: '', recipientName: '', phone: '', line1: '', line2: '', city: '', province: '', district: '', postalCode: '', driverNotes: '' };

/** Side panel to save another delivery branch (H04 "Add another salon branch"). */
function AddBranchPanel({ onClose, onSaved }: { onClose: () => void; onSaved: (id: string) => void | Promise<void> }) {
  const { t } = useT();
  const [form, setForm] = useState<BranchForm>(EMPTY_BRANCH);
  const [errors, setErrors] = useState<Partial<Record<keyof BranchForm, string>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const first = useRef<HTMLInputElement>(null);

  // Escape closes, the page behind stays still; focus the first field once when the panel opens.
  useOverlay(true, () => !busy && onClose());
  useEffect(() => {
    first.current?.focus();
  }, []);

  const set = (k: keyof BranchForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value, ...(k === 'province' ? { district: '' } : {}) }));

  function validate(): boolean {
    const next: typeof errors = {};
    if (form.label.trim().length < 2) next.label = t('validation.required');
    if (form.recipientName.trim().length < 2) next.recipientName = t('validation.required');
    if (!normalizeSriLankanPhone(form.phone)) next.phone = t('validation.phone');
    if (form.line1.trim().length < 3) next.line1 = t('validation.required');
    if (form.city.trim().length < 2) next.city = t('validation.required');
    if (!form.province) next.province = t('validation.required');
    if (!isValidDistrict(form.province, form.district)) next.district = t('validation.required');
    if (form.postalCode && !/^\d{5}$/.test(form.postalCode)) next.postalCode = t('checkout.postalInvalid');
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!validate()) return;
    setBusy(true);
    setError(null);
    try {
      const saved = await apiFetch<{ id: string }>('/addresses', {
        method: 'POST',
        body: JSON.stringify({
          label: form.label.trim(),
          recipientName: form.recipientName.trim(),
          phone: normalizeSriLankanPhone(form.phone),
          line1: form.line1.trim(),
          line2: form.line2.trim() || undefined,
          city: form.city.trim(),
          district: form.district,
          province: form.province,
          postalCode: form.postalCode || undefined,
          driverNotes: form.driverNotes.trim() || undefined,
          latitude: form.latitude,
          longitude: form.longitude,
        }),
      });
      await onSaved(saved.id);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const field = (k: keyof BranchForm, label: string, opts: { required?: boolean; placeholder?: string; hint?: string; inputMode?: 'tel' | 'numeric'; autoFocus?: boolean } = {}) => (
    <div>
      <label htmlFor={`branch-${k}`} className="flex items-center justify-between gap-2 text-label-lg text-on-surface">
        <span>
          {label} {opts.required && <span className="text-error">*</span>}
        </span>
        {opts.hint && <span className="text-label-sm font-normal text-on-surface-variant">{opts.hint}</span>}
      </label>
      <input
        id={`branch-${k}`}
        ref={opts.autoFocus ? first : undefined}
        value={String(form[k] ?? '')}
        onChange={set(k)}
        inputMode={opts.inputMode}
        placeholder={opts.placeholder}
        aria-invalid={!!errors[k]}
        className="mt-1.5 h-12 w-full rounded-xl border border-border bg-input px-3 text-body-md text-on-surface placeholder:text-text-muted focus:border-brand-blue focus:outline-none focus:ring-4 focus:ring-brand-blue/15 aria-[invalid=true]:border-error"
      />
      {errors[k] && <p className="mt-1 text-body-sm text-error">{errors[k]}</p>}
    </div>
  );

  const select = (k: 'province' | 'district', label: string, options: readonly string[], disabled = false) => (
    <div>
      <label htmlFor={`branch-${k}`} className="text-label-lg text-on-surface">
        {label} <span className="text-error">*</span>
      </label>
      <select
        id={`branch-${k}`}
        value={form[k]}
        onChange={set(k)}
        disabled={disabled}
        aria-invalid={!!errors[k]}
        className="mt-1.5 h-12 w-full rounded-xl border border-border bg-input px-3 text-body-md text-on-surface focus:border-brand-blue focus:outline-none focus:ring-4 focus:ring-brand-blue/15 disabled:opacity-60 aria-[invalid=true]:border-error"
      >
        <option value="">{t('checkout.choose')}</option>
        {options.map((o) => (
          <option key={o} value={o}>{o}</option>
        ))}
      </select>
      {errors[k] && <p className="mt-1 text-body-sm text-error">{errors[k]}</p>}
    </div>
  );

  return (
    <Portal>
    <div className="fixed inset-0 z-[90]">
      <button type="button" aria-label={t('common.close')} className="overlay-in scrim absolute inset-0" onClick={onClose} />
      <form
        onSubmit={save}
        role="dialog"
        aria-modal
        aria-labelledby="add-branch-title"
        className="drawer-in absolute right-0 top-0 flex h-full w-full max-w-[460px] flex-col bg-surface-container-lowest shadow-raised"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border px-6 py-5">
          <div>
            <p className="text-label-sm uppercase tracking-[0.08em] text-brand-blue">{t('checkout.branchEyebrow')}</p>
            <h2 id="add-branch-title" className="mt-1 font-display text-[24px] text-on-surface">{t('checkout.addBranchTitle')}</h2>
            <p className="text-body-md text-on-surface-variant">{t('checkout.addBranchText')}</p>
          </div>
          <button type="button" onClick={onClose} aria-label={t('common.close')} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-surface-container">
            <Icon name="close" />
          </button>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          {field('label', t('checkout.branchName'), { required: true, placeholder: t('checkout.branchNamePlaceholder'), autoFocus: true })}
          {field('recipientName', t('checkout.receiverName'), { required: true, hint: t('checkout.receiverHint') })}
          <div>
            <label htmlFor="branch-phone" className="text-label-lg text-on-surface">
              {t('checkout.mobile')} <span className="text-error">*</span>
            </label>
            <div className="mt-1.5 flex h-12 overflow-hidden rounded-xl border border-border bg-input focus-within:border-brand-blue focus-within:ring-4 focus-within:ring-brand-blue/15">
              <span className="flex items-center border-r border-border px-3 text-label-lg text-on-surface-variant">+94</span>
              <input
                id="branch-phone"
                value={form.phone}
                onChange={set('phone')}
                inputMode="tel"
                placeholder="077 123 4567"
                aria-invalid={!!errors.phone}
                className="min-w-0 flex-1 bg-transparent px-3 text-body-md text-on-surface placeholder:text-text-muted focus:outline-none"
              />
            </div>
            {errors.phone && <p className="mt-1 text-body-sm text-error">{errors.phone}</p>}
          </div>
          {field('line1', t('checkout.street'), { required: true, placeholder: 'No. 88, Porutota Road' })}
          {field('line2', t('checkout.street2'))}
          <div className="grid grid-cols-2 gap-3">
            {select('province', t('checkout.province'), SRI_LANKA_PROVINCES)}
            {select('district', t('checkout.district'), SRI_LANKA_DISTRICTS[form.province] ?? [], !form.province)}
          </div>
          <div className="grid grid-cols-2 gap-3">
            {field('city', t('checkout.city'), { required: true })}
            {field('postalCode', t('checkout.postal'), { inputMode: 'numeric', placeholder: '11500' })}
          </div>
          <div className="rounded-2xl border border-border bg-brand-blue-soft/40 p-4 dark:bg-surface-container">
            <div className="flex items-center justify-between gap-2">
              <span className="text-label-lg text-on-surface">{t('checkout.gps')}</span>
              {form.latitude !== undefined && <span className="text-label-sm text-success">{t('checkout.gpsSaved')}</span>}
            </div>
            <p className="mt-1 text-body-sm text-on-surface-variant">{t('checkout.gpsText')}</p>
            <button
              type="button"
              disabled={locating}
              onClick={() => {
                if (!navigator.geolocation) return;
                setLocating(true);
                navigator.geolocation.getCurrentPosition(
                  (pos) => {
                    setForm((f) => ({ ...f, latitude: +pos.coords.latitude.toFixed(6), longitude: +pos.coords.longitude.toFixed(6) }));
                    setLocating(false);
                  },
                  () => setLocating(false),
                  { enableHighAccuracy: true, timeout: 10000 },
                );
              }}
              className="mt-3 inline-flex h-10 items-center gap-2 rounded-xl bg-surface-container-lowest px-3 text-label-md text-brand-blue"
            >
              <Icon name={locating ? 'progress_activity' : 'my_location'} className={`!text-[16px] ${locating ? 'animate-spin' : ''}`} /> {t('checkout.useLocation')}
            </button>
          </div>
          <div>
            <label htmlFor="branch-notes" className="text-label-lg text-on-surface">{t('checkout.instructions')}</label>
            <textarea
              id="branch-notes"
              value={form.driverNotes}
              onChange={set('driverNotes')}
              maxLength={500}
              placeholder={t('checkout.instructionsPlaceholder')}
              className="mt-1.5 min-h-20 w-full rounded-xl border border-border bg-input px-3 py-2.5 text-body-md text-on-surface placeholder:text-text-muted focus:border-brand-blue focus:outline-none focus:ring-4 focus:ring-brand-blue/15"
            />
          </div>
          {error && <p role="alert" className="rounded-xl bg-error-container px-3 py-2 text-body-sm text-on-error-container">{error}</p>}
        </div>
        <div className="flex gap-2 border-t border-border px-6 py-4">
          <button type="submit" disabled={busy} className="btn-press flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-navy-deep text-title-sm text-on-navy disabled:opacity-60 dark:bg-brand-blue">
            <Icon name={busy ? 'progress_activity' : 'save'} className={busy ? 'animate-spin' : ''} /> {t('checkout.saveBranch')}
          </button>
          <button type="button" onClick={onClose} className="h-12 rounded-xl border border-border px-4 text-label-lg text-on-surface">
            {t('common.cancel')}
          </button>
        </div>
      </form>
    </div>
    </Portal>
  );
}
