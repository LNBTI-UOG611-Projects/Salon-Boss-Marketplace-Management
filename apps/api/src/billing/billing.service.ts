import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  creditNoteNumber,
  INVOICE_PAGE_SIZE,
  invoiceNumber,
  money,
  ORDER_RANGE_DAYS,
  orderNumber,
  type CreditNoteDto,
  type CreditNoteListDto,
  type InvoiceDocumentDto,
  type InvoiceListDto,
  type InvoiceRowDto,
  type LoyaltyDto,
} from '@bossone/shared';
import { BUSINESS_PROFILE_KEY, type BusinessProfile } from '@bossone/shared';
import type { AuthUser } from '../auth/auth-user';
import { readJsonSetting } from '../insights/common';
import { AuditService } from '../audit/audit.service';
import { loadEnv } from '../config/env';
import { LoyaltyService } from '../loyalty/loyalty.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { filterInvoices, toInvoiceRow } from './billing.rules';
import { creditNotePdf, invoicePdf, type Seller } from './documents';
import type { IssueCreditNoteDto, ListInvoicesQueryDto } from './dto';

const creditNoteInclude = {
  lines: { include: { orderItem: { select: { sku: true, productName: true, variantName: true } } } },
  order: { select: { number: true, placedAt: true } },
};

export interface PdfFile {
  fileName: string;
  body: Buffer;
}

/**
 * Invoices, receipts and credit notes (H17) and loyalty (H18).
 * Every document is built from the order's own stored copy (names, prices, address), so it never
 * changes after the order is placed. Customers can only read their own documents.
 */
@Injectable()
export class BillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly loyaltyService: LoyaltyService,
    private readonly notifications: NotificationsService,
  ) {}

  async invoices(user: AuthUser, query: ListInvoicesQueryDto): Promise<InvoiceListDto> {
    const [orders, notes] = await Promise.all([
      this.prisma.order.findMany({
        where: { userId: user.id, status: { not: 'CANCELLED' } },
        orderBy: { placedAt: 'desc' },
        select: { id: true, number: true, placedAt: true, paidAt: true, paymentMethod: true, paymentStatus: true, paymentRef: true, shipLabel: true, total: true },
      }),
      this.prisma.creditNote.groupBy({ by: ['orderId'], where: { customerId: user.id }, _count: { _all: true } }),
    ]);
    const noteCount = new Map<string, number>(notes.map((n: { orderId: string; _count: { _all: number } }) => [n.orderId, n._count._all]));
    const all: InvoiceRowDto[] = orders.map((o) => toInvoiceRow(o, noteCount.get(o.id) ?? 0));
    const days = ORDER_RANGE_DAYS[query.range ?? 'all'];
    const rows = filterInvoices(all, {
      q: query.q,
      status: query.status,
      branch: query.branch,
      since: days ? new Date(Date.now() - days * 86_400_000) : null,
      sort: query.sort,
      receipts: query.kind === 'receipts',
    });
    const page = query.page ?? 1;
    return {
      items: rows.slice((page - 1) * INVOICE_PAGE_SIZE, page * INVOICE_PAGE_SIZE),
      total: rows.length,
      page,
      pageSize: INVOICE_PAGE_SIZE,
      summary: {
        invoices: all.length,
        receipts: all.filter((r) => r.status === 'PAID').length,
        creditNotes: [...noteCount.values()].reduce((a, b) => a + b, 0),
        amount: money(all.reduce((n, r) => n + Number(r.total), 0)).toFixed(2),
        paid: all.filter((r) => r.status === 'PAID').length,
        codDue: all.filter((r) => r.status === 'COD_DUE').length,
        awaiting: all.filter((r) => r.status === 'AWAITING_PAYMENT' || r.status === 'PAYMENT_FAILED').length,
      },
      branches: [...new Set(all.map((r) => r.branch))].sort(),
    };
  }

  async invoice(user: AuthUser, orderId: string): Promise<InvoiceDocumentDto> {
    return this.document(orderId, user.id);
  }

  /**
   * Any salon's invoice, for staff who may read the whole archive (owner.oversight / finance).
   * The caller is responsible for the permission check; nothing here is customer-scoped.
   */
  async anyInvoice(orderId: string): Promise<InvoiceDocumentDto> {
    return this.document(orderId, null);
  }

  /** Any salon's invoice or receipt as a PDF. Caller checks permissions. */
  async anyInvoiceFile(orderId: string, kind: 'invoice' | 'receipt'): Promise<PdfFile> {
    return this.buildInvoiceFile(await this.document(orderId, null), kind);
  }

  /** Any salon's credit note as a PDF. Caller checks permissions. */
  async anyCreditNoteFile(id: string): Promise<PdfFile> {
    const row = await this.prisma.creditNote.findUnique({ where: { id }, include: { ...creditNoteInclude, order: true } });
    if (!row) throw new NotFoundException('Credit note not found');
    const cn = this.toCreditNote(row);
    return { fileName: `${cn.number}.pdf`, body: creditNotePdf(cn, this.billTo(row.order), await this.seller()) };
  }

  private async document(orderId: string, userId: string | null): Promise<InvoiceDocumentDto> {
    const o = await this.prisma.order.findFirst({
      where: { id: orderId, ...(userId ? { userId } : {}), status: { not: 'CANCELLED' } },
      include: { items: { orderBy: { productName: 'asc' } } },
    });
    if (!o) throw new NotFoundException('Invoice not found');
    const notes = await this.prisma.creditNote.count({ where: { orderId } });
    return {
      ...toInvoiceRow(o, notes),
      placedAt: o.placedAt.toISOString(),
      deliveredAt: o.deliveredAt?.toISOString() ?? null,
      billTo: this.billTo(o),
      lines: o.items.map((i) => ({
        name: i.productName,
        brand: i.brandName,
        sku: i.sku,
        variant: i.variantName,
        packLabel: i.packLabel,
        unitsPerPack: i.unitsPerPack,
        quantity: i.quantity,
        unitPrice: i.unitPrice.toFixed(2),
        lineTotal: i.lineTotal.toFixed(2),
      })),
      subtotal: o.subtotal.toFixed(2),
      discount: o.discount.toFixed(2),
      deliveryFee: o.deliveryFee.toFixed(2),
      itemCount: o.itemCount,
      unitCount: o.unitCount,
    };
  }

  /** Server-generated PDF of the invoice, or of the receipt once the order is paid. */
  async invoiceFile(user: AuthUser, orderId: string, kind: 'invoice' | 'receipt'): Promise<PdfFile> {
    return this.buildInvoiceFile(await this.invoice(user, orderId), kind);
  }

  private async buildInvoiceFile(doc: InvoiceDocumentDto, kind: 'invoice' | 'receipt'): Promise<PdfFile> {
    if (kind === 'receipt' && (doc.status !== 'PAID' || !doc.receiptNumber)) {
      throw new BadRequestException('A receipt is issued once the order is paid');
    }
    const number = kind === 'receipt' ? (doc.receiptNumber as string) : doc.invoiceNumber;
    return { fileName: `${number}.pdf`, body: invoicePdf(doc, kind, await this.seller()) };
  }

  /* ---------------- Credit notes ---------------- */

  async creditNotes(user: AuthUser): Promise<CreditNoteListDto> {
    const rows = await this.prisma.creditNote.findMany({ where: { customerId: user.id }, orderBy: { issuedAt: 'desc' }, include: creditNoteInclude });
    const items = rows.map((r) => this.toCreditNote(r));
    return { items, total: money(items.reduce((n, c) => n + Number(c.amount), 0)).toFixed(2) };
  }

  async creditNoteFile(user: AuthUser, id: string): Promise<PdfFile> {
    const row = await this.prisma.creditNote.findUnique({ where: { id }, include: { ...creditNoteInclude, order: true } });
    // Same answer for "not yours" and "not there", so ids can't be probed.
    if (!row || row.customerId !== user.id) throw new NotFoundException('Credit note not found');
    const cn = this.toCreditNote(row);
    return { fileName: `${cn.number}.pdf`, body: creditNotePdf(cn, this.billTo(row.order), await this.seller()) };
  }

  /**
   * Staff contract (credit_notes.issue): the Accountant credits units of an order, priced at the
   * order's own unit prices. A unit can be credited only once across all credit notes.
   */
  async issueCreditNote(staff: AuthUser, body: IssueCreditNoteDto): Promise<CreditNoteDto> {
    if (!staff.permissions.has('credit_notes.issue')) throw new ForbiddenException('Your role cannot issue credit notes');
    const created = await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({ where: { id: body.orderId }, include: { items: true, creditNotes: { include: { lines: true } } } });
      if (!order) throw new NotFoundException('Order not found');
      if (order.status === 'CANCELLED') throw new BadRequestException('Cancelled orders have no invoice to credit');
      const credited = new Map<string, number>();
      for (const n of order.creditNotes) for (const l of n.lines) credited.set(l.orderItemId, (credited.get(l.orderItemId) ?? 0) + l.quantity);
      const lines = body.lines.map((l) => {
        const item = order.items.find((i) => i.id === l.orderItemId);
        if (!item) throw new BadRequestException('A product is not on this order');
        const left = item.quantity - (credited.get(item.id) ?? 0);
        if (l.quantity > left) throw new BadRequestException(`${item.productName}: only ${left} can still be credited`);
        return { orderItemId: item.id, quantity: l.quantity, unitPrice: item.unitPrice, amount: money(Number(item.unitPrice) * l.quantity) };
      });
      if (new Set(lines.map((l) => l.orderItemId)).size !== lines.length) throw new BadRequestException('List each product once');
      // A loyalty discount on the order reduces each credited unit in the same proportion.
      const ratio = Number(order.subtotal) > 0 ? 1 - Number(order.discount) / Number(order.subtotal) : 1;
      const amount = money(lines.reduce((n, l) => n + l.amount, 0) * ratio);
      const note = await tx.creditNote.create({
        data: {
          orderId: order.id,
          customerId: order.userId,
          reason: body.reason.trim(),
          amount,
          issuedById: staff.id,
          lines: { create: lines },
        },
        include: creditNoteInclude,
      });
      const fully = order.items.every((i) => (credited.get(i.id) ?? 0) + (lines.find((l) => l.orderItemId === i.id)?.quantity ?? 0) >= i.quantity);
      if (fully) await this.loyaltyService.reverseForOrder(order.id, tx);
      await this.audit.record({ actorId: staff.id, action: 'credit_note.issue', entityType: 'CreditNote', entityId: note.id, newValues: { orderId: order.id, amount } }, tx);
      return note;
    });
    const cn = this.toCreditNote(created);
    await this.notifications.notify(created.customerId, 'CREDIT_NOTE_ISSUED', {
      orderId: cn.orderId,
      orderNumber: cn.orderNumber,
      creditNoteNumber: cn.number,
      amount: cn.amount,
    });
    return cn;
  }

  async loyalty(user: AuthUser): Promise<LoyaltyDto> {
    return this.loyaltyService.view(user);
  }

  /* ---------------- helpers ---------------- */

  private toCreditNote(r: {
    id: string;
    number: number;
    orderId: string;
    issuedAt: Date;
    reason: string;
    amount: { toFixed(n: number): string };
    order: { number: number; placedAt: Date };
    lines: { quantity: number; unitPrice: { toFixed(n: number): string }; amount: { toFixed(n: number): string }; orderItem: { sku: string; productName: string; variantName: string } }[];
  }): CreditNoteDto {
    return {
      id: r.id,
      number: creditNoteNumber(r.number, r.issuedAt),
      orderId: r.orderId,
      orderNumber: orderNumber(r.order.number, r.order.placedAt),
      invoiceNumber: invoiceNumber(r.order.number, r.order.placedAt),
      issuedAt: r.issuedAt.toISOString(),
      reason: r.reason,
      amount: r.amount.toFixed(2),
      lines: r.lines.map((l) => ({
        sku: l.orderItem.sku,
        name: l.orderItem.productName,
        variant: l.orderItem.variantName,
        quantity: l.quantity,
        unitPrice: l.unitPrice.toFixed(2),
        amount: l.amount.toFixed(2),
      })),
    };
  }

  private billTo(o: { shipName: string; shipLabel: string; shipPhone: string; shipLine1: string; shipLine2: string | null; shipCity: string; shipPostal: string | null; shipDistrict: string; shipProvince: string }) {
    return {
      name: o.shipName,
      salon: o.shipLabel,
      phone: o.shipPhone,
      address: [o.shipLine1, o.shipLine2, [o.shipCity, o.shipPostal].filter(Boolean).join(' '), `${o.shipDistrict}, ${o.shipProvince}`].filter((x): x is string => !!x),
    };
  }

  /**
   * Who the document is from. The business profile the Owner saved in settings wins field by field;
   * anything left empty there falls back to the server configuration.
   */
  async seller(): Promise<Seller> {
    const env = loadEnv();
    const p = (await readJsonSetting<Partial<BusinessProfile>>(this.prisma, BUSINESS_PROFILE_KEY)) ?? {};
    const pick = (a: string | null | undefined, b: string | undefined) => (a?.trim() ? a.trim() : b);
    return {
      name: pick(p.tradingName, env.COMPANY_NAME) ?? env.COMPANY_NAME,
      legalName: pick(p.legalName, undefined),
      address: pick(p.address ? [p.address, p.city].filter(Boolean).join(', ') : null, env.COMPANY_ADDRESS),
      email: pick(p.email, env.COMPANY_EMAIL),
      phone: pick(p.phone, env.COMPANY_PHONE),
      regNo: pick(p.registrationNo, env.COMPANY_REG_NO),
      vatNo: pick(p.vatNo, env.COMPANY_VAT_NO),
      svatNo: pick(p.svatNo, env.COMPANY_SVAT_NO),
    };
  }
}
