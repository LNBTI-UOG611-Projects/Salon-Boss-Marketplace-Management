import {
  invoiceNumber,
  invoiceStatus,
  orderNumber,
  receiptNumber,
  type InvoiceRowDto,
  type InvoiceSort,
  type InvoiceStatus,
  type PaymentMethod,
  type PaymentStatus,
} from '@bossone/shared';

export interface BillableOrder {
  id: string;
  number: number;
  placedAt: Date;
  paidAt: Date | null;
  paymentMethod: string;
  paymentStatus: string;
  paymentRef: string | null;
  shipLabel: string;
  total: { toFixed(n: number): string };
}

export function toInvoiceRow(o: BillableOrder, creditNotes = 0): InvoiceRowDto {
  const status = invoiceStatus(o.paymentMethod as PaymentMethod, o.paymentStatus as PaymentStatus);
  return {
    orderId: o.id,
    invoiceNumber: invoiceNumber(o.number, o.placedAt),
    orderNumber: orderNumber(o.number, o.placedAt),
    issuedAt: o.placedAt.toISOString(),
    branch: o.shipLabel,
    total: o.total.toFixed(2),
    status,
    paymentMethod: o.paymentMethod as PaymentMethod,
    receiptNumber: status === 'PAID' ? receiptNumber(o.number, o.paidAt ?? o.placedAt) : null,
    paidAt: o.paidAt?.toISOString() ?? null,
    paymentRef: status === 'PAID' ? o.paymentRef : null,
    creditNotes,
  };
}

export interface InvoiceFilter {
  q?: string;
  status?: InvoiceStatus;
  branch?: string;
  since?: Date | null;
  sort?: InvoiceSort;
  receipts?: boolean;
}

export function filterInvoices(rows: InvoiceRowDto[], f: InvoiceFilter): InvoiceRowDto[] {
  const q = f.q?.trim().toLowerCase().replace(/^#/, '');
  const out = rows.filter(
    (r) =>
      (!f.receipts || r.status === 'PAID') &&
      (!f.status || r.status === f.status) &&
      (!f.branch || r.branch === f.branch) &&
      (!f.since || new Date(r.issuedAt) >= f.since) &&
      (!q ||
        r.invoiceNumber.toLowerCase().includes(q) ||
        r.orderNumber.toLowerCase().includes(q) ||
        (r.receiptNumber?.toLowerCase().includes(q) ?? false) ||
        r.branch.toLowerCase().includes(q)),
  );
  const cmp: Record<InvoiceSort, (a: InvoiceRowDto, b: InvoiceRowDto) => number> = {
    newest: (a, b) => b.issuedAt.localeCompare(a.issuedAt),
    oldest: (a, b) => a.issuedAt.localeCompare(b.issuedAt),
    amount_desc: (a, b) => Number(b.total) - Number(a.total),
    amount_asc: (a, b) => Number(a.total) - Number(b.total),
  };
  return out.sort(cmp[f.sort ?? 'newest']);
}
