import { createHash, timingSafeEqual } from 'node:crypto';

/**
 * PayHere Checkout API (https://support.payhere.lk/api-&-mobile-sdk/checkout-api).
 * The browser posts a signed form to PayHere; PayHere then calls our notify URL with the result.
 */

export const PAYHERE_CHECKOUT_URL = {
  live: 'https://www.payhere.lk/pay/checkout',
  sandbox: 'https://sandbox.payhere.lk/pay/checkout',
};

/** status_code values PayHere sends to notify_url. */
export const PAYHERE_STATUS = { SUCCESS: '2', PENDING: '0', CANCELLED: '-1', FAILED: '-2', CHARGEDBACK: '-3' } as const;

const md5Upper = (s: string) => createHash('md5').update(s).digest('hex').toUpperCase();

/** "70426.5" -> "70426.50" (PayHere wants exactly 2 decimals, no thousands separator). */
export function formatAmount(amount: number | string): string {
  return Number(amount).toFixed(2);
}

/** hash = UPPER(md5(merchant_id + order_id + amount + currency + UPPER(md5(secret)))) */
export function checkoutHash(merchantId: string, orderId: string, amount: number | string, currency: string, secret: string): string {
  return md5Upper(merchantId + orderId + formatAmount(amount) + currency + md5Upper(secret));
}

export interface PayHereNotification {
  merchant_id?: string;
  order_id?: string;
  payment_id?: string;
  payhere_amount?: string;
  payhere_currency?: string;
  status_code?: string;
  md5sig?: string;
  method?: string;
  status_message?: string;
}

/** md5sig = UPPER(md5(merchant_id + order_id + payhere_amount + payhere_currency + status_code + UPPER(md5(secret)))) */
export function notificationIsGenuine(n: PayHereNotification, merchantId: string, secret: string): boolean {
  if (!n.md5sig || n.merchant_id !== merchantId) return false;
  const expected = md5Upper(
    (n.merchant_id ?? '') + (n.order_id ?? '') + (n.payhere_amount ?? '') + (n.payhere_currency ?? '') + (n.status_code ?? '') + md5Upper(secret),
  );
  const a = Buffer.from(expected);
  const b = Buffer.from(n.md5sig.toUpperCase());
  return a.length === b.length && timingSafeEqual(a, b);
}

export interface CheckoutCustomer {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  address: string;
  city: string;
}

/** The form fields the browser posts to PayHere. */
export function checkoutFields(opts: {
  merchantId: string;
  secret: string;
  orderId: string;
  orderLabel: string;
  amount: number | string;
  returnUrl: string;
  cancelUrl: string;
  notifyUrl: string;
  customer: CheckoutCustomer;
}): Record<string, string> {
  const currency = 'LKR';
  return {
    merchant_id: opts.merchantId,
    return_url: opts.returnUrl,
    cancel_url: opts.cancelUrl,
    notify_url: opts.notifyUrl,
    order_id: opts.orderId,
    items: opts.orderLabel,
    currency,
    amount: formatAmount(opts.amount),
    first_name: opts.customer.firstName,
    last_name: opts.customer.lastName,
    email: opts.customer.email,
    phone: opts.customer.phone,
    address: opts.customer.address,
    city: opts.customer.city,
    country: 'Sri Lanka',
    hash: checkoutHash(opts.merchantId, opts.orderId, opts.amount, currency, opts.secret),
  };
}
