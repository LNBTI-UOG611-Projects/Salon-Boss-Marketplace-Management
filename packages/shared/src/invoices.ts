import type { PaymentMethod, PaymentStatus } from './orders';

/**
 * Invoices and receipts (H19). Every order that was not cancelled has an invoice; every paid
 * order also has a payment receipt. Numbers follow the order number so they never change.
 */
export function invoiceNumber(orderNo: number, placedAt: Date | string): string {
  return `INV-${new Date(placedAt).getUTCFullYear()}-${String(orderNo).padStart(5, '0')}`;
}

export function receiptNumber(orderNo: number, paidAt: Date | string): string {
  return `REC-${new Date(paidAt).getUTCFullYear()}-${String(orderNo).padStart(5, '0')}`;
}

export const INVOICE_STATUSES = ['PAID', 'COD_DUE', 'AWAITING_PAYMENT', 'PAYMENT_FAILED', 'REFUNDED'] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export function invoiceStatus(method: PaymentMethod, payment: PaymentStatus): InvoiceStatus {
  if (payment === 'PAID') return 'PAID';
  if (payment === 'REFUNDED') return 'REFUNDED';
  if (payment === 'FAILED') return 'PAYMENT_FAILED';
  return method === 'CASH_ON_DELIVERY' ? 'COD_DUE' : 'AWAITING_PAYMENT';
}

export const INVOICE_SORTS = ['newest', 'oldest', 'amount_desc', 'amount_asc'] as const;
export type InvoiceSort = (typeof INVOICE_SORTS)[number];

export interface InvoiceRowDto {
  orderId: string;
  invoiceNumber: string;
  orderNumber: string;
  issuedAt: string;
  branch: string;
  total: string;
  status: InvoiceStatus;
  paymentMethod: PaymentMethod;
  /** Set when paid. */
  receiptNumber: string | null;
  paidAt: string | null;
  paymentRef: string | null;
  /** Credit notes issued against this order. */
  creditNotes: number;
}

export interface InvoiceListDto {
  items: InvoiceRowDto[];
  total: number;
  page: number;
  pageSize: number;
  summary: { invoices: number; receipts: number; creditNotes: number; amount: string; paid: number; codDue: number; awaiting: number };
  branches: string[];
}

export interface InvoiceLineDto {
  name: string;
  brand: string | null;
  sku: string;
  variant: string;
  packLabel: string | null;
  unitsPerPack: number | null;
  quantity: number;
  unitPrice: string;
  lineTotal: string;
}

export interface InvoiceDocumentDto extends InvoiceRowDto {
  placedAt: string;
  deliveredAt: string | null;
  billTo: {
    name: string;
    salon: string | null;
    phone: string;
    address: string[];
  };
  lines: InvoiceLineDto[];
  subtotal: string;
  discount: string;
  deliveryFee: string;
  itemCount: number;
  unitCount: number;
}

export const INVOICE_PAGE_SIZE = 10;

/* ---------- Credit notes ---------- */

/** "CN-2026-00012": year issued + running number. */
export function creditNoteNumber(no: number, issuedAt: Date | string): string {
  return `CN-${new Date(issuedAt).getUTCFullYear()}-${String(no).padStart(5, '0')}`;
}

export interface CreditNoteLineDto {
  sku: string;
  name: string;
  variant: string;
  quantity: number;
  unitPrice: string;
  amount: string;
}

/** Issued by the Accountant against an order (e.g. after a damage report). Customers can only read them. */
export interface CreditNoteDto {
  id: string;
  number: string;
  orderId: string;
  orderNumber: string;
  invoiceNumber: string;
  issuedAt: string;
  reason: string;
  amount: string;
  lines: CreditNoteLineDto[];
}

export interface CreditNoteListDto {
  items: CreditNoteDto[];
  total: string;
}

/** Staff contract (permission credit_notes.issue). Amounts are worked out from the order's own prices. */
export interface IssueCreditNoteBody {
  orderId: string;
  reason: string;
  lines: { orderItemId: string; quantity: number }[];
}

/** Which document a PDF download is for. */
export const PURCHASE_DOCUMENT_KINDS = ['invoice', 'receipt', 'credit-note'] as const;
export type PurchaseDocumentKind = (typeof PURCHASE_DOCUMENT_KINDS)[number];
