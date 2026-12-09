import { type CreditNoteDto, type InvoiceDocumentDto } from '@bossone/shared';
import { A4, PdfDocument, textWidth, wrap } from '../common/pdf/pdf';

export interface Seller {
  name: string;
  legalName?: string;
  address?: string;
  email?: string;
  phone?: string;
  regNo?: string;
  vatNo?: string;
  svatNo?: string;
}

const NAVY: [number, number, number] = [0.04, 0.12, 0.25];
const BLUE: [number, number, number] = [0.04, 0.36, 0.78];
const MUTED: [number, number, number] = [0.31, 0.37, 0.45];
const SOFT: [number, number, number] = [0.93, 0.95, 0.98];
const PALE_BLUE: [number, number, number] = [0.88, 0.93, 0.99];
const WHITE: [number, number, number] = [1, 1, 1];
const GREEN: [number, number, number] = [0.04, 0.43, 0.30];

const M = 42;
const RIGHT = A4.width - M;
const BOTTOM = A4.height - 70;

const lkr = (value: string | number) => `LKR ${Number(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Colombo' });
const METHOD: Record<string, string> = { CASH_ON_DELIVERY: 'Cash on delivery', ONLINE_CARD: 'Online card payment' };
const STATUS: Record<string, string> = {
  PAID: 'Paid',
  COD_DUE: 'Unpaid - cash due on delivery',
  AWAITING_PAYMENT: 'Unpaid - awaiting online payment',
  PAYMENT_FAILED: 'Unpaid - online payment failed',
  REFUNDED: 'Refunded',
};

interface Row {
  title: string;
  sub: string;
  pack: string;
  qty: string;
  unit: string;
  amount: string;
}

function header(pdf: PdfDocument, seller: Seller, title: string, meta: [string, string][]): number {
  pdf.rect(0, 0, A4.width, 8, NAVY);
  pdf.rect(0, 8, A4.width, 2, BLUE);
  pdf.text(M, 32, seller.name, { size: 18, bold: true, color: NAVY });
  let sellerY = 54;
  const sellerLines = [
    seller.legalName && seller.legalName !== seller.name ? `Registered name: ${seller.legalName}` : undefined,
    seller.address,
    [seller.phone, seller.email].filter(Boolean).join('  |  ') || undefined,
    seller.regNo ? `Business registration: ${seller.regNo}` : undefined,
    seller.vatNo ? `VAT registration: ${seller.vatNo}` : undefined,
    seller.svatNo ? `SVAT registration: ${seller.svatNo}` : undefined,
  ].filter((line): line is string => !!line);
  for (const line of sellerLines) {
    for (const part of wrap(line, 260, 8)) {
      pdf.text(M, sellerY, part, { size: 8, color: MUTED });
      sellerY += 11;
    }
  }
  pdf.text(RIGHT - 204, 29, title, { size: 15, bold: true, color: NAVY, align: 'right', width: 204 });
  let metaY = 50;
  for (const [label, value] of meta) {
    const labels = wrap(label, 84, 8);
    const values = wrap(value, 106, 8.5, true);
    const lines = Math.max(labels.length, values.length);
    labels.forEach((line, index) => pdf.text(RIGHT - 204, metaY + index * 10, line, { size: 8, color: MUTED }));
    values.forEach((line, index) => pdf.text(RIGHT - 112, metaY + index * 10, line, { size: 8.5, bold: true, align: 'right', width: 112 }));
    metaY += lines * 10 + 3;
  }
  return Math.max(sellerY, metaY) + 10;
}

function party(pdf: PdfDocument, y: number, label: string, partyData: InvoiceDocumentDto['billTo']): number {
  pdf.text(M, y, label, { size: 9, bold: true, color: BLUE });
  y += 14;
  for (const line of [partyData.name, partyData.salon, ...partyData.address, partyData.phone].filter((value): value is string => !!value)) {
    const lines = wrap(line, RIGHT - M, line === partyData.name ? 10 : 9, line === partyData.name);
    for (const content of lines) {
      pdf.text(M, y, content, { size: line === partyData.name ? 10 : 9, bold: line === partyData.name, color: line === partyData.name ? NAVY : MUTED });
      y += line === partyData.name ? 13 : 11;
    }
  }
  return y + 8;
}

const COLS = { item: M + 8, pack: 270, packWidth: 55, qty: 315, unit: 365, amount: RIGHT - 90 };

function tableHead(pdf: PdfDocument, y: number): number {
  pdf.rect(M, y, RIGHT - M, 22, SOFT);
  const label = { size: 8, bold: true, color: NAVY } as const;
  pdf.text(COLS.item, y + 7, 'Description', label);
  pdf.text(COLS.pack, y + 7, 'Pack', label);
  pdf.text(COLS.qty, y + 7, 'Qty', { ...label, align: 'right', width: 40 });
  pdf.text(COLS.unit, y + 7, 'Unit price', { ...label, align: 'right', width: 80 });
  pdf.text(COLS.amount, y + 7, 'Line total', { ...label, align: 'right', width: 90 });
  return y + 22;
}

function table(pdf: PdfDocument, y: number, rows: Row[], seller: Seller, title: string): number {
  y = tableHead(pdf, y);
  rows.forEach((row, index) => {
    const titleLines = wrap(row.title, COLS.pack - COLS.item - 10, 9.5, true);
    const subLines = wrap(row.sub, COLS.pack - COLS.item - 10, 8);
    const packLines = wrap(row.pack, COLS.packWidth, 8);
    const descriptionHeight = titleLines.length * 12 + subLines.length * 10;
    const rowHeight = 8 + Math.max(descriptionHeight, packLines.length * 10, 12) + 7;
    if (y + rowHeight > BOTTOM) {
      pdf.addPage();
      y = header(pdf, seller, title, []) - 8;
      y = tableHead(pdf, y);
    }
    if (index % 2 === 1) pdf.rect(M, y, RIGHT - M, rowHeight, SOFT);
    let descriptionY = y + 8;
    titleLines.forEach((line) => {
      pdf.text(COLS.item, descriptionY, line, { size: 9.5, bold: true, color: NAVY });
      descriptionY += 12;
    });
    subLines.forEach((line) => {
      pdf.text(COLS.item, descriptionY, line, { size: 8, color: MUTED });
      descriptionY += 10;
    });
    packLines.forEach((line, packIndex) => pdf.text(COLS.pack, y + 9 + packIndex * 10, line, { size: 8, color: MUTED }));
    pdf.text(COLS.qty, y + 8, row.qty, { size: 9, align: 'right', width: 40 });
    pdf.text(COLS.unit, y + 8, row.unit, { size: 9, align: 'right', width: 80 });
    pdf.text(COLS.amount, y + 8, row.amount, { size: 9, bold: true, color: NAVY, align: 'right', width: 90 });
    y += rowHeight;
    pdf.line(M, y, RIGHT, y, PALE_BLUE);
  });
  return y + 10;
}

function totals(pdf: PdfDocument, y: number, lines: [string, string, boolean?][], seller: Seller, title: string): number {
  const blockHeight = lines.reduce((height, line) => height + (line[2] ? 30 : 17), 8);
  if (y + blockHeight > BOTTOM) {
    pdf.addPage();
    y = header(pdf, seller, title, []);
  }
  const x = RIGHT - 235;
  for (const [label, value, strong] of lines) {
    if (strong) {
      pdf.rect(x - 8, y - 5, 243, 26, NAVY);
      pdf.text(x, y + 2, label, { size: 10, bold: true, color: WHITE });
      pdf.text(x, y + 2, value, { size: 11, bold: true, color: WHITE, align: 'right', width: 226 });
      y += 30;
    } else {
      pdf.text(x, y, label, { size: 9, color: MUTED });
      pdf.text(x, y, value, { size: 9, color: NAVY, align: 'right', width: 226 });
      y += 17;
    }
  }
  return y + 8;
}

function footer(pdf: PdfDocument, note: string): void {
  const pages = pdf.pageCount;
  const noteLines = wrap(note, RIGHT - M - 105, 7.5);
  for (let index = 0; index < pages; index += 1) {
    pdf.lineOnPage(index, M, A4.height - 52, RIGHT, A4.height - 52, PALE_BLUE);
    noteLines.forEach((line, lineIndex) => pdf.textOnPage(index, M, A4.height - 43 - lineIndex * 9, line, { size: 7.5, color: MUTED }));
    pdf.textOnPage(index, RIGHT - 100, A4.height - 43, `Page ${index + 1} of ${pages}`, { size: 7.5, color: MUTED, align: 'right', width: 100 });
  }
}

function lineRows(doc: InvoiceDocumentDto): Row[] {
  return doc.lines.map((line) => ({
    title: line.brand ? `${line.brand} - ${line.name}` : line.name,
    sub: `SKU ${line.sku}${line.variant ? `  |  ${line.variant}` : ''}`,
    pack: line.packLabel ? (line.unitsPerPack ? `${line.packLabel} (${line.unitsPerPack}/pack)` : line.packLabel) : '-',
    qty: String(line.quantity),
    unit: lkr(line.unitPrice),
    amount: lkr(line.lineTotal),
  }));
}

/** Invoice, or the payment receipt of a paid order. */
export function invoicePdf(doc: InvoiceDocumentDto, kind: 'invoice' | 'receipt', seller: Seller): Buffer {
  const receipt = kind === 'receipt';
  const title = receipt ? 'Payment receipt' : 'Invoice';
  const number = receipt ? (doc.receiptNumber as string) : doc.invoiceNumber;
  const issueDate = receipt ? (doc.paidAt as string) : doc.issuedAt;
  const pdf = new PdfDocument({ title: `${title} ${number}`, author: seller.name });
  const meta: [string, string][] = [
    [receipt ? 'Receipt no.' : 'Invoice no.', number],
    [receipt ? 'Issued on' : 'Invoice date', day(issueDate)],
    ['Order no.', doc.orderNumber],
    ['Order date', day(doc.placedAt)],
    ['Payment method', METHOD[doc.paymentMethod] ?? doc.paymentMethod],
    ['Payment status', STATUS[doc.status] ?? doc.status],
    ...(receipt ? ([['Invoice no.', doc.invoiceNumber]] as [string, string][]) : []),
  ];
  let y = header(pdf, seller, title, meta);
  y = party(pdf, y, receipt ? 'Received from' : 'Customer and delivery', doc.billTo);
  y = table(pdf, y, lineRows(doc), seller, title);
  const rows: [string, string, boolean?][] = [[`Product subtotal (${doc.itemCount} lines, ${doc.unitCount} units)`, lkr(doc.subtotal)]];
  if (Number(doc.discount) > 0) rows.push(['Discount', `- ${lkr(doc.discount)}`]);
  rows.push(['Delivery', Number(doc.deliveryFee) > 0 ? lkr(doc.deliveryFee) : lkr(0)]);
  rows.push([receipt ? 'Amount paid' : 'Invoice total', lkr(doc.total), true]);
  if (!receipt && doc.status === 'PAID') rows.push(['Amount paid', lkr(doc.total)]);
  else if (doc.status === 'COD_DUE' || doc.status === 'AWAITING_PAYMENT' || doc.status === 'PAYMENT_FAILED') rows.push(['Balance due', lkr(doc.total)]);
  y = totals(pdf, y, rows, seller, title);
  if (doc.paymentRef) {
    const paymentReference = `Payment reference: ${doc.paymentRef}`;
    wrap(paymentReference, RIGHT - M, 8.5).forEach((line, index) => pdf.text(M, y + index * 11, line, { size: 8.5, color: MUTED }));
  }
  footer(pdf, `${seller.name}  |  Amounts in LKR`);
  return pdf.toBuffer();
}

export function creditNotePdf(cn: CreditNoteDto, to: InvoiceDocumentDto['billTo'], seller: Seller): Buffer {
  const title = 'Credit note';
  const pdf = new PdfDocument({ title: `${title} ${cn.number}`, author: seller.name });
  let y = header(pdf, seller, title, [
    ['Credit note no.', cn.number],
    ['Issued on', day(cn.issuedAt)],
    ['Order no.', cn.orderNumber],
    ['Against invoice', cn.invoiceNumber],
  ]);
  y = party(pdf, y, 'Credited customer', to);
  pdf.text(M, y, 'Reason', { size: 9, bold: true, color: BLUE });
  y += 14;
  for (const line of wrap(cn.reason, RIGHT - M, 9.5)) {
    pdf.text(M, y, line, { size: 9.5, color: NAVY });
    y += 13;
  }
  y += 10;
  y = table(
    pdf,
    y,
    cn.lines.map((line) => ({ title: line.name, sub: `SKU ${line.sku}`, pack: line.variant || '-', qty: String(line.quantity), unit: lkr(line.unitPrice), amount: lkr(line.amount) })),
    seller,
    title,
  );
  const gross = cn.lines.reduce((sum, line) => sum + Number(line.amount), 0);
  const rows: [string, string, boolean?][] = [];
  if (Math.abs(gross - Number(cn.amount)) >= 0.01) {
    rows.push(['Credited items', lkr(gross)]);
    rows.push(['Discount share', `- ${lkr(gross - Number(cn.amount))}`]);
  }
  rows.push(['Total credit', lkr(cn.amount), true]);
  totals(pdf, y, rows, seller, title);
  footer(pdf, `${seller.name}  |  Credit note against ${cn.invoiceNumber}`);
  return pdf.toBuffer();
}

/** For tests: plain text drawn into a PDF (operators are not compressed). */
export function pdfText(buf: Buffer): string {
  return [...buf.toString('latin1').matchAll(/\((.*?)\) Tj/g)].map((match) => match[1]).join(' ');
}

export { textWidth };
