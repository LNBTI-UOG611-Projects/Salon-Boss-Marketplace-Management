import { creditNoteNumber, EMPTY_LOYALTY_CONFIG, invoiceStatus, levelForPoints, loyaltyConfigProblem, loyaltyConfigured, parseLoyaltyConfig, pointsFor, type LoyaltyConfig } from '@bossone/shared';
import { filterInvoices, toInvoiceRow, type BillableOrder } from './billing.rules';
import { creditNotePdf, invoicePdf, pdfText } from './documents';

const dec = (n: number) => ({ toFixed: (d: number) => n.toFixed(d) });
const order = (n: number, over: Partial<BillableOrder> = {}): BillableOrder => ({
  id: `o${n}`,
  number: n,
  placedAt: new Date(Date.UTC(2026, 9, (n % 28) + 1)),
  paidAt: null,
  paymentMethod: 'CASH_ON_DELIVERY',
  paymentStatus: 'PENDING',
  paymentRef: null,
  shipLabel: 'Main Salon',
  total: dec(1000 * n),
  ...over,
});

describe('invoices', () => {
  it('numbers invoices and receipts from the order number', () => {
    const row = toInvoiceRow(order(124, { paymentStatus: 'PAID', paidAt: new Date(Date.UTC(2026, 10, 2)) }));
    expect(row.invoiceNumber).toBe('INV-2026-00124');
    expect(row.receiptNumber).toBe('REC-2026-00124');
    expect(toInvoiceRow(order(5)).receiptNumber).toBe(null);
  });

  it('works out the payment state', () => {
    expect(invoiceStatus('CASH_ON_DELIVERY', 'PENDING')).toBe('COD_DUE');
    expect(invoiceStatus('ONLINE_CARD', 'PENDING')).toBe('AWAITING_PAYMENT');
    expect(invoiceStatus('ONLINE_CARD', 'FAILED')).toBe('PAYMENT_FAILED');
    expect(invoiceStatus('CASH_ON_DELIVERY', 'PAID')).toBe('PAID');
    expect(creditNoteNumber(12, '2026-11-02T00:00:00Z')).toBe('CN-2026-00012');
  });

  it('filters by search, branch and receipts, and sorts', () => {
    const rows = [order(1), order(2, { shipLabel: 'Kandy', paymentStatus: 'PAID' }), order(3, { paymentStatus: 'PAID' })].map(toInvoiceRow);
    expect(filterInvoices(rows, { q: '#INV-2026-00002' }).map((r) => r.orderId)).toEqual(['o2']);
    expect(filterInvoices(rows, { branch: 'Kandy' }).length).toBe(1);
    expect(filterInvoices(rows, { receipts: true }).map((r) => r.orderId)).toEqual(['o3', 'o2']);
    expect(filterInvoices(rows, { sort: 'amount_asc' }).map((r) => r.orderId)).toEqual(['o1', 'o2', 'o3']);
  });
});

const configured: LoyaltyConfig = {
  pointsPerLkr: 0.01,
  levels: [
    { code: 'RISING', minPoints: 0, discountPercent: null, benefits: [] },
    { code: 'BLOOMING', minPoints: 500, discountPercent: null, benefits: ['PRIORITY_SUPPORT'] },
    { code: 'SIGNATURE', minPoints: 2000, discountPercent: 2, benefits: [] },
    { code: 'PRESTIGE', minPoints: 4000, discountPercent: 3, benefits: [] },
    { code: 'ROYAL', minPoints: 7500, discountPercent: 4, benefits: [] },
    { code: 'LEGENDARY', minPoints: 12000, discountPercent: 5, benefits: [] },
  ],
};

describe('loyalty', () => {
  it('is "not configured" until the rule and every level are set', () => {
    expect(loyaltyConfigured(EMPTY_LOYALTY_CONFIG)).toBe(false);
    expect(levelForPoints(9999, EMPTY_LOYALTY_CONFIG)).toBeNull();
    expect(pointsFor(100_000, EMPTY_LOYALTY_CONFIG)).toBe(0);
    expect(loyaltyConfigured(configured)).toBe(true);
  });

  it('places points (not purchase value) on a level with progress', () => {
    expect(pointsFor(142_599, configured)).toBe(1425);
    const lv = levelForPoints(1425, configured);
    expect(lv?.level.code).toBe('BLOOMING');
    expect(lv?.next?.code).toBe('SIGNATURE');
    expect(lv?.remaining).toBe(575);
    expect(lv?.progress).toBe(61);
    expect(levelForPoints(50_000, configured)?.next).toBeNull();
  });

  it('cleans saved settings and rejects falling thresholds', () => {
    const parsed = parseLoyaltyConfig({ pointsPerLkr: -1, levels: [{ code: 'RISING', minPoints: 0, discountPercent: 80, benefits: ['X', 'MASTERCLASS'] }] });
    expect(parsed.pointsPerLkr).toBeNull();
    expect(parsed.levels[0]).toEqual({ code: 'RISING', minPoints: 0, discountPercent: null, benefits: ['MASTERCLASS'] });
    expect(parsed.levels).toHaveLength(6);
    const bad = { ...configured, levels: configured.levels.map((l) => (l.code === 'ROYAL' ? { ...l, minPoints: 100 } : l)) };
    expect(loyaltyConfigProblem(bad)).toBe('Points for ROYAL must be higher than the level before');
  });
});

describe('PDF documents', () => {
  const doc = {
    ...toInvoiceRow(order(7, { paymentStatus: 'PAID', paidAt: new Date(Date.UTC(2026, 10, 3)), paymentRef: 'PH-1' })),
    placedAt: '2026-10-08T00:00:00Z',
    deliveredAt: null,
    billTo: { name: 'Nadee Perera', salon: 'Glow (Kandy)', phone: '0771234567', address: ['12 Main St', 'Kandy'] },
    lines: [{ name: 'Keratin Mask (Sinhala \u0dc3)', brand: 'Keune', sku: 'KE-1', variant: '500ml', packLabel: '500ml', unitsPerPack: null, quantity: 2, unitPrice: '3500.00', lineTotal: '7000.00' }],
    subtotal: '7000.00',
    discount: '0.00',
    deliveryFee: '0.00',
    itemCount: 1,
    unitCount: 2,
  };

  it('builds a real PDF file for an invoice and a receipt', () => {
    const inv = invoicePdf(doc, 'invoice', { name: 'BOSSONE.LK' });
    expect(inv.subarray(0, 8).toString('latin1')).toBe('%PDF-1.4');
    expect(inv.toString('latin1').trimEnd().endsWith('%%EOF')).toBe(true);
    const text = pdfText(inv);
    expect(text.includes('INVOICE')).toBe(true);
    expect(text.includes('INV-2026-00007')).toBe(true);
    expect(text.includes('Nadee Perera')).toBe(true);
    const rec = pdfText(invoicePdf(doc, 'receipt', { name: 'BOSSONE.LK' }));
    expect(rec.includes('PAYMENT RECEIPT')).toBe(true);
    expect(rec.includes('REC-2026-00007')).toBe(true);
    expect(rec.includes('PH-1')).toBe(true);
  });

  it('prints only the registration numbers that are set', () => {
    const text = pdfText(invoicePdf(doc, 'invoice', { name: 'BOSSONE.LK', svatNo: 'SV-1' }));
    expect(text.includes('SVAT No: SV-1')).toBe(true);
    expect(/(^| )VAT No:/.test(text)).toBe(false);
  });

  it('builds a credit note', () => {
    const text = pdfText(
      creditNotePdf(
        { id: 'c', number: 'CN-2026-00001', orderId: 'o7', orderNumber: 'BO-2026-00007', invoiceNumber: 'INV-2026-00007', issuedAt: '2026-11-04T00:00:00Z', reason: 'Damaged', amount: '3500.00', lines: [{ sku: 'KE-1', name: 'Mask', variant: '500ml', quantity: 1, unitPrice: '3500.00', amount: '3500.00' }] },
        doc.billTo,
        { name: 'BOSSONE.LK' },
      ),
    );
    expect(text.includes('CREDIT NOTE')).toBe(true);
    expect(text.includes('CN-2026-00001')).toBe(true);
  });
});
