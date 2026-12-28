import { Prisma } from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { AccListQuery, RecordRefundDto } from './dto';
import { cents, expenseRef, numberFrom, orderRow, pageOf, settle, type MoneyOrder } from './ledger';

const dec = (n: number) => new Prisma.Decimal(n);
const order = (over: Partial<MoneyOrder> = {}): MoneyOrder => ({
  id: 'o1',
  number: 125,
  userId: 'u1',
  status: 'DELIVERED',
  paymentMethod: 'CASH_ON_DELIVERY',
  paymentStatus: 'PENDING',
  paymentRef: null,
  paidAt: null,
  subtotal: dec(10000),
  discount: dec(0),
  deliveryFee: dec(0),
  total: dec(10000),
  codCollected: dec(0),
  itemCount: 1,
  unitCount: 10,
  shipLabel: 'Main Salon',
  shipName: 'Nimali',
  shipCity: 'Kandy',
  placedAt: new Date('2026-12-01T06:00:00Z'),
  deliveredAt: null,
  user: { fullName: null, email: null },
  adjustments: [],
  exceptions: [],
  ...over,
});

describe('settle', () => {
  it('follows COD cash from unpaid to partial to paid', () => {
    expect(settle(order())).toMatchObject({ outstanding: 10000, state: 'UNPAID' });
    expect(settle(order({ codCollected: dec(4000) }))).toMatchObject({ outstanding: 6000, state: 'PARTIAL' });
    expect(settle(order({ codCollected: dec(10000) }))).toMatchObject({ outstanding: 0, state: 'PAID' });
  });

  it('applies approved adjustments to the amount due only', () => {
    const s = settle(order({ codCollected: dec(9000), adjustments: [{ difference: dec(-1000) }] }));
    expect(s).toMatchObject({ due: 9000, paid: 9000, outstanding: 0, adjust: -1000, state: 'PAID' });
  });

  it('counts an online payment only when the provider confirmed it', () => {
    expect(settle(order({ paymentMethod: 'ONLINE_CARD' }))).toMatchObject({ paid: 0, state: 'PENDING_GATEWAY' });
    expect(settle(order({ paymentMethod: 'ONLINE_CARD', paymentStatus: 'FAILED' }))).toMatchObject({ paid: 0, state: 'FAILED' });
    expect(settle(order({ paymentMethod: 'ONLINE_CARD', paymentStatus: 'PAID' }))).toMatchObject({ paid: 10000, outstanding: 0, state: 'PAID' });
  });

  it('owes nothing on a cancelled order', () => {
    expect(settle(order({ status: 'CANCELLED' }))).toMatchObject({ outstanding: 0, state: 'CANCELLED' });
  });
});

describe('ledger helpers', () => {
  it('keeps cents exact', () => expect(cents(0.1 + 0.2)).toBe(0.3));

  it('reads the number from any reference and ignores impossible ones', () => {
    expect(['BO-2026-00125', 'INV-2026-00125', '125'].map(numberFrom)).toEqual([125, 125, 125]);
    expect(numberFrom('Kandy')).toBeNull();
    expect(numberFrom('99999999999')).toBeNull();
  });

  it('shows order rows with two-decimal money and references', () => {
    expect(orderRow(order())).toMatchObject({ orderNumber: 'BO-2026-00125', customer: 'Nimali', branch: 'Main Salon · Kandy', total: '10000.00' });
    expect(expenseRef(12, new Date('2026-12-01'))).toBe('EXP-2026-00012');
  });

  it('keeps the page inside the list', () => {
    expect(pageOf([1, 2, 3], 9, 2)).toEqual({ items: [3], total: 3, page: 2, pageSize: 2 });
    expect(pageOf([], 1, 20)).toMatchObject({ items: [], page: 1 });
  });
});

describe('request validation', () => {
  const bad = (cls: new () => object, body: object) => validateSync(plainToInstance(cls, body)).map((e) => e.property);

  it('checks list filters', () => {
    expect(bad(AccListQuery, { period: 'LAST_30', page: '2', pageSize: '50' })).toEqual([]);
    expect(bad(AccListQuery, { period: 'FOREVER', from: '1/1/2026', page: '0' })).toEqual(['period', 'from', 'page']);
  });

  it('needs a positive refund amount and a payment reference', () => {
    const ok = { orderId: '7f1c2f0e-6f0a-4a53-9a55-0d8f8f6b8a11', amount: 100, method: 'CASH', reference: 'RCPT-1' };
    expect(bad(RecordRefundDto, ok)).toEqual([]);
    expect(bad(RecordRefundDto, { ...ok, amount: 0, reference: '' })).toEqual(['amount', 'reference']);
  });
});
