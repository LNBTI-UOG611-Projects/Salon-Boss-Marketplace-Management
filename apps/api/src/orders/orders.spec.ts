import { createHash } from 'node:crypto';
import {
  customerCanRequestCancel,
  DEFAULT_SHOP_SETTINGS,
  evidenceProblem,
  inspectionLineProblem,
  PAYMENT_METHODS,
  deliveryFeeFor,
  money,
  nextStatus,
  orderNumber,
  orderTotals,
  staffCanCancel,
} from '@bossone/shared';
import { checkoutFields, checkoutHash, formatAmount, notificationIsGenuine } from './payhere';

const md5 = (s: string) => createHash('md5').update(s).digest('hex').toUpperCase();

describe('order flow', () => {
  it('moves one step at a time and stops at delivered', () => {
    expect(nextStatus('PLACED')).toBe('PICKED');
    expect(nextStatus('PICKED')).toBe('QC_PASSED');
    expect(nextStatus('QC_PASSED')).toBe('OUT_FOR_DELIVERY');
    expect(nextStatus('OUT_FOR_DELIVERY')).toBe('DELIVERED');
    expect(nextStatus('DELIVERED')).toBeNull();
    expect(nextStatus('CANCELLED')).toBeNull();
  });

  it('lets customers request a cancellation until the order leaves, staff cancel until delivery', () => {
    expect(customerCanRequestCancel('PLACED')).toBe(true);
    expect(customerCanRequestCancel('QC_PASSED')).toBe(true);
    expect(customerCanRequestCancel('OUT_FOR_DELIVERY')).toBe(false);
    expect(customerCanRequestCancel('DELIVERED')).toBe(false);
    expect(customerCanRequestCancel('CANCELLED')).toBe(false);
    expect(staffCanCancel('OUT_FOR_DELIVERY')).toBe(true);
    expect(staffCanCancel('DELIVERED')).toBe(false);
    expect(staffCanCancel('CANCELLED')).toBe(false);
  });

  it('formats order numbers with the year and 5 digits', () => {
    expect(orderNumber(125, '2026-10-26T05:15:00Z')).toBe('BO-2026-00125');
    expect(orderNumber(123456, '2027-01-01T00:00:00Z')).toBe('BO-2027-123456');
  });
});

describe('order totals', () => {
  const settings = { ...DEFAULT_SHOP_SETTINGS, deliveryFee: 750, freeDeliveryFrom: 50000 };

  it('charges delivery under the free-delivery amount', () => {
    expect(orderTotals(12000, settings)).toEqual({ subtotal: 12000, discount: 0, deliveryFee: 750, total: 12750, toFreeDelivery: 38000 });
  });

  it('delivers free from the free-delivery amount', () => {
    expect(orderTotals(50000, settings)).toEqual({ subtotal: 50000, discount: 0, deliveryFee: 0, total: 50000, toFreeDelivery: 0 });
  });

  it('applies a configured loyalty discount to the products only', () => {
    expect(orderTotals(20000, settings, 5)).toEqual({ subtotal: 20000, discount: 1000, deliveryFee: 750, total: 19750, toFreeDelivery: 30000 });
    expect(orderTotals(20000, settings, null).discount).toBe(0);
    expect(orderTotals(20000, settings, 90).discount).toBe(10000); // capped at 50%
  });

  it('charges nothing for an empty cart', () => {
    expect(deliveryFeeFor(0, settings)).toBe(0);
  });

  it('rounds money without floating-point drift', () => {
    expect(money(0.1 + 0.2)).toBe(0.3);
    expect(money(1234.005)).toBe(1234.01);
  });
});

describe('payments', () => {
  it('offers only cash on delivery and online payment', () => {
    expect([...PAYMENT_METHODS]).toEqual(['CASH_ON_DELIVERY', 'ONLINE_CARD']);
  });
});

describe('delivery inspection', () => {
  const ok = { accepted: 8, damaged: 1, missing: 1, incorrect: 0, rejected: 0 };
  it('needs whole numbers that add up to the ordered quantity', () => {
    expect(inspectionLineProblem(ok, 10)).toBeNull();
    expect(inspectionLineProblem(ok, 12)).toBe('The quantities must add up to 12');
    expect(inspectionLineProblem({ ...ok, accepted: -1, damaged: 10 }, 10)).toBe('Enter whole numbers');
    expect(inspectionLineProblem({ ...ok, accepted: 7.5, damaged: 1.5 }, 10)).toBe('Enter whole numbers');
  });

  it('accepts only photos and videos within the size limits', () => {
    expect(evidenceProblem('image/jpeg', 2_000_000)).toBeNull();
    expect(evidenceProblem('video/mp4', 30_000_000)).toBeNull();
    expect(evidenceProblem('image/jpeg', 9 * 1024 * 1024)).toBe('The file must be under 8 MB');
    expect(evidenceProblem('application/pdf', 1000)).not.toBeNull();
    expect(evidenceProblem('image/png', 0)).not.toBeNull();
  });
});

describe('PayHere', () => {
  const merchantId = '1211149';
  const secret = 'test-secret';

  it('formats amounts with exactly two decimals', () => {
    expect(formatAmount(70426.5)).toBe('70426.50');
    expect(formatAmount('1000')).toBe('1000.00');
  });

  it('signs the checkout form as PayHere documents', () => {
    const expected = md5(merchantId + 'BO-2026-00001' + '1000.00' + 'LKR' + md5(secret));
    expect(checkoutHash(merchantId, 'BO-2026-00001', 1000, 'LKR', secret)).toBe(expected);
    const fields = checkoutFields({
      merchantId,
      secret,
      orderId: 'BO-2026-00001',
      orderLabel: 'Order',
      amount: 1000,
      returnUrl: 'r',
      cancelUrl: 'c',
      notifyUrl: 'n',
      customer: { firstName: 'A', lastName: 'B', email: 'a@b.lk', phone: '0771234567', address: 'x', city: 'Colombo' },
    });
    expect(fields.hash).toBe(expected);
    expect(fields.amount).toBe('1000.00');
    expect(fields.currency).toBe('LKR');
  });

  it('accepts a genuine notification and rejects a tampered one', () => {
    const n = { merchant_id: merchantId, order_id: 'BO-2026-00001', payhere_amount: '1000.00', payhere_currency: 'LKR', status_code: '2' };
    const md5sig = md5(n.merchant_id + n.order_id + n.payhere_amount + n.payhere_currency + n.status_code + md5(secret));
    expect(notificationIsGenuine({ ...n, md5sig }, merchantId, secret)).toBe(true);
    expect(notificationIsGenuine({ ...n, payhere_amount: '1.00', md5sig }, merchantId, secret)).toBe(false);
    expect(notificationIsGenuine({ ...n, md5sig }, 'other-merchant', secret)).toBe(false);
    expect(notificationIsGenuine({ ...n }, merchantId, secret)).toBe(false);
  });
});
