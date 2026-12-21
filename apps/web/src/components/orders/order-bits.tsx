'use client';

import { ORDER_FLOW, type OrderEventDto, type OrderStatus, type PaymentMethod, type PaymentStatus } from '@bossone/shared';
import { useT } from '@/i18n/provider';
import type { TKey } from '@/i18n/translate';
import { Icon } from '../ui';

export const STATUS_KEY: Record<OrderStatus, TKey> = {
  PLACED: 'orders.status.PLACED',
  PICKED: 'orders.status.PICKED',
  QC_PASSED: 'orders.status.QC_PASSED',
  OUT_FOR_DELIVERY: 'orders.status.OUT_FOR_DELIVERY',
  DELIVERED: 'orders.status.DELIVERED',
  CANCELLED: 'orders.status.CANCELLED',
};

const STEP_TEXT: Record<Exclude<OrderStatus, 'CANCELLED'>, TKey> = {
  PLACED: 'orders.stepText.PLACED',
  PICKED: 'orders.stepText.PICKED',
  QC_PASSED: 'orders.stepText.QC_PASSED',
  OUT_FOR_DELIVERY: 'orders.stepText.OUT_FOR_DELIVERY',
  DELIVERED: 'orders.stepText.DELIVERED',
};

const STEP_ICON: Record<Exclude<OrderStatus, 'CANCELLED'>, string> = {
  PLACED: 'check',
  PICKED: 'inventory_2',
  QC_PASSED: 'verified',
  OUT_FOR_DELIVERY: 'local_shipping',
  DELIVERED: 'storefront',
};

export const PAYMENT_METHOD_KEY: Record<PaymentMethod, TKey> = {
  ONLINE_CARD: 'checkout.payOnline',
  CASH_ON_DELIVERY: 'checkout.payCod',
};

export const PAYMENT_STATUS_KEY: Record<PaymentStatus, TKey> = {
  PENDING: 'orders.payment.PENDING',
  PAID: 'orders.payment.PAID',
  FAILED: 'orders.payment.FAILED',
  REFUNDED: 'orders.payment.REFUNDED',
};

export function StatusPill({ status, className = '' }: { status: OrderStatus; className?: string }) {
  const { t } = useT();
  const tone =
    status === 'DELIVERED'
      ? 'bg-success/15 text-success'
      : status === 'CANCELLED'
        ? 'bg-error-container text-on-error-container'
        : 'bg-brand-blue text-on-brand-blue';
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-label-md ${tone} ${className}`}>
      <span className={`h-1.5 w-1.5 rounded-full bg-current ${status !== 'DELIVERED' && status !== 'CANCELLED' ? 'pulse-dot' : ''}`} />
      {t(STATUS_KEY[status])}
    </span>
  );
}

export function PaymentPill({ status, method }: { status: PaymentStatus; method?: PaymentMethod }) {
  const { t } = useT();
  const unpaidCod = method === 'CASH_ON_DELIVERY' && status !== 'PAID';
  const tone = status === 'PAID' ? 'bg-success/15 text-success' : !unpaidCod && status === 'FAILED' ? 'bg-error-container text-on-error-container' : 'bg-gold/25 text-on-surface';
  const label = unpaidCod ? t('orders.payment.UNPAID') : t(PAYMENT_STATUS_KEY[status]);
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-label-md ${tone}`}>
      <Icon name={status === 'PAID' ? 'check_circle' : !unpaidCod && status === 'FAILED' ? 'error' : 'schedule'} className="!text-[14px]" /> {label}
    </span>
  );
}

export function formatDateTime(iso: string, locale: string, withTime = true) {
  const tag = locale === 'si' ? 'si-LK' : 'en-LK';
  if (!withTime) return new Date(iso).toLocaleDateString(tag, { day: 'numeric', month: 'short', year: 'numeric' });
  return new Date(iso).toLocaleString(tag, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function formatTime(iso: string, locale: string) {
  return new Date(iso).toLocaleTimeString(locale === 'si' ? 'si-LK' : 'en-LK', { hour: 'numeric', minute: '2-digit' });
}

/** Five-step progress line (H06). Times come from the order's timeline. */
export function OrderTimeline({ status, events }: { status: OrderStatus; events: OrderEventDto[] }) {
  const { t, locale } = useT();
  const reached = status === 'CANCELLED' ? -1 : ORDER_FLOW.indexOf(status);
  const at = (s: OrderStatus) => events.filter((e) => e.status === s).at(-1)?.at ?? null;
  const progress = reached <= 0 ? 0 : (reached / (ORDER_FLOW.length - 1)) * 100;

  return (
    // Five steps fit a phone: smaller circles and labels below 640px, full size above.
    <ol className="relative grid [&>*]:min-w-0 grid-cols-5 gap-1 sm:gap-2" aria-label={t('orders.progressTitle')}>
      <span aria-hidden className="absolute left-[10%] right-[10%] top-[17px] h-1 rounded-full bg-surface-container-high sm:top-6" />
      <span aria-hidden className="timeline-fill absolute left-[10%] top-[17px] h-1 rounded-full bg-brand-blue sm:top-6" style={{ width: `${progress * 0.8}%` }} />
      {ORDER_FLOW.map((step, i) => {
        const done = i <= reached;
        const current = i === reached && status !== 'DELIVERED';
        const time = at(step);
        return (
          <li key={step} className="relative flex flex-col items-center text-center" aria-current={current ? 'step' : undefined}>
            <span
              className={`relative z-[1] flex h-9 w-9 items-center justify-center rounded-full border-[3px] border-surface-container-lowest transition sm:h-12 sm:w-12 sm:border-4 ${
                done ? 'bg-brand-blue text-on-brand-blue' : 'bg-surface-container text-on-surface-variant'
              } ${current ? 'ring-4 ring-brand-blue/25' : ''}`}
            >
              <Icon name={STEP_ICON[step]} className="!text-[16px] sm:!text-[20px]" />
              {current && <span className="ping-ring absolute inset-0 rounded-full" aria-hidden />}
            </span>
            <span className={`mt-2 text-[11px] font-semibold leading-tight sm:mt-3 sm:text-label-lg ${done ? 'text-on-surface' : 'text-on-surface-variant'} ${current ? 'text-brand-blue' : ''}`}>{t(STATUS_KEY[step])}</span>
            <span className="mt-0.5 text-[10.5px] text-on-surface-variant tabular sm:text-body-sm">{time ? formatTime(time, locale) : '—'}</span>
            <span className="hidden text-label-sm uppercase tracking-[0.04em] text-on-surface-variant md:block">{t(STEP_TEXT[step])}</span>
          </li>
        );
      })}
    </ol>
  );
}
