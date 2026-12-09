import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { money, orderNumber, type DeletionBlockersDto } from '@bossone/shared';
import type { AuthUser } from '../auth/auth-user';
import { AuditService } from '../audit/audit.service';
import { StorageService, SUPPORT_ATTACHMENTS_BUCKET, VERIFICATION_DOCUMENTS_BUCKET } from '../common/storage/storage.service';
import { SupabaseAdminService } from '../common/supabase/supabase-admin.service';
import { PrismaService } from '../prisma/prisma.service';
import { SecurityService } from './security.service';

const OPEN_STATUSES = ['PLACED', 'PICKED', 'QC_PASSED', 'OUT_FOR_DELIVERY'];

/**
 * Privacy (H22): download my data, and delete my account.
 *
 * Deleting an account removes or anonymises personal data and personal files, signs the customer out
 * everywhere and deletes the sign-in account. Orders, invoices, payments, credit notes and delivery
 * reports are KEPT (they are financial and operational records), with the delivery snapshot that was
 * printed on the invoice.
 */
@Injectable()
export class PrivacyService {
  private readonly log = new Logger(PrivacyService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly supabase: SupabaseAdminService,
    private readonly security: SecurityService,
    private readonly audit: AuditService,
  ) {}

  /** Everything we hold about the customer, as JSON. Staff-only notes and other people's data are left out. */
  async export(user: AuthUser): Promise<Record<string, unknown>> {
    const id = user.id;
    const [account, profile, salons, addresses, interests, brands, regular, wishlist, cart, orders, threads, notifications, settings, requests, loyalty, creditNotes, documents] =
      await Promise.all([
        this.prisma.user.findUnique({ where: { id }, select: { email: true, phone: true, fullName: true, phoneVerifiedAt: true, createdAt: true } }),
        this.prisma.customerProfile.findUnique({ where: { userId: id } }),
        this.prisma.salon.findMany({ where: { ownerId: id }, orderBy: { createdAt: 'asc' } }),
        this.prisma.address.findMany({ where: { userId: id, deletedAt: null } }),
        this.prisma.customerInterest.findMany({ where: { userId: id }, include: { category: { select: { name: true } } } }),
        this.prisma.customerPreferredBrand.findMany({ where: { userId: id }, include: { brand: { select: { name: true } } } }),
        this.prisma.regularProduct.findMany({ where: { userId: id }, include: { product: { select: { name: true, sku: true } } } }),
        this.prisma.wishlistItem.findMany({ where: { userId: id }, include: { product: { select: { name: true, sku: true } } } }),
        this.prisma.cart.findUnique({ where: { userId: id }, include: { items: { include: { variant: { select: { sku: true, name: true } } } } } }),
        this.prisma.order.findMany({
          where: { userId: id },
          orderBy: { placedAt: 'asc' },
          include: { items: true, events: { select: { status: true, note: true, createdAt: true } }, cancellationRequests: true, codCollections: { select: { amount: true, createdAt: true } } },
        }),
        this.prisma.supportThread.findMany({
          where: { customerId: id },
          include: { messages: { where: { internal: false }, orderBy: { createdAt: 'asc' }, select: { author: true, body: true, event: true, attachmentName: true, createdAt: true } } },
        }),
        this.prisma.notification.findMany({ where: { userId: id }, orderBy: { createdAt: 'desc' }, take: 500 }),
        this.prisma.notificationSetting.findMany({ where: { userId: id } }),
        this.prisma.dataRequest.findMany({ where: { userId: id } }),
        this.prisma.loyaltyEntry.findMany({ where: { userId: id }, orderBy: { createdAt: 'asc' } }),
        this.prisma.creditNote.findMany({ where: { customerId: id }, include: { lines: true } }),
        this.prisma.verificationDocument.findMany({ where: { userId: id }, select: { kind: true, uploadedAt: true, supersededAt: true } }),
      ]);
    await this.prisma.$transaction(async (tx) => {
      const row = await tx.dataRequest.create({ data: { userId: id, type: 'EXPORT', status: 'COMPLETED', completedAt: new Date() } });
      await this.audit.record({ actorId: id, action: 'privacy.export', entityType: 'DataRequest', entityId: row.id }, tx);
    });
    return {
      exportedAt: new Date().toISOString(),
      notice: 'Your BOSSONE.LK data. Uploaded documents are listed but not included; ask us for copies in the help desk.',
      account,
      profile,
      salons,
      addresses,
      interests: interests.map((i) => i.category.name),
      preferredBrands: brands.map((b) => b.brand.name),
      regularProducts: regular.map((r) => ({ product: r.product.name, sku: r.product.sku, quantity: r.quantity })),
      wishlist: wishlist.map((w) => ({ product: w.product.name, sku: w.product.sku, addedAt: w.addedAt, notifyRestock: w.notifyRestock })),
      cart: cart?.items.map((i) => ({ sku: i.variant.sku, name: i.variant.name, quantity: i.quantity })) ?? [],
      orders: orders.map((o) => ({ ...o, number: orderNumber(o.number, o.placedAt), checkoutToken: undefined })),
      conversations: threads,
      notifications,
      notificationSettings: settings,
      dataRequests: requests,
      loyaltyPoints: loyalty,
      creditNotes,
      verificationDocuments: documents,
    };
  }

  async blockers(userId: string): Promise<DeletionBlockersDto> {
    const [open, unpaid, pendingCancellations] = await Promise.all([
      this.prisma.order.findMany({ where: { userId, status: { in: OPEN_STATUSES as never } }, select: { id: true, number: true, placedAt: true, status: true } }),
      this.prisma.order.findMany({
        where: { userId, status: 'DELIVERED', paymentMethod: 'CASH_ON_DELIVERY', paymentStatus: { not: 'PAID' } },
        select: { id: true, number: true, placedAt: true, total: true, codCollected: true },
      }),
      this.prisma.cancellationRequest.count({ where: { customerId: userId, status: 'PENDING' } }),
    ]);
    return {
      canDelete: open.length === 0 && unpaid.length === 0 && pendingCancellations === 0,
      openOrders: open.map((o) => ({ id: o.id, number: orderNumber(o.number, o.placedAt), status: o.status })),
      unpaidOrders: unpaid.map((o) => ({ id: o.id, number: orderNumber(o.number, o.placedAt), due: money(Number(o.total) - Number(o.codCollected)).toFixed(2) })),
      pendingCancellations,
    };
  }

  /** Deletes the account after the password is re-checked and the customer typed DELETE (checked in the DTO). */
  async deleteAccount(user: AuthUser, password: string): Promise<{ deleted: true }> {
    const { authUserId } = await this.security.reauthenticate(user, password);
    const blockers = await this.blockers(user.id);
    if (!blockers.canDelete) {
      throw new ConflictException('Finish or cancel your open orders, and settle any cash due, before deleting your account');
    }
    const id = user.id;
    const [documents, chatFiles] = await Promise.all([
      this.prisma.verificationDocument.findMany({ where: { userId: id }, select: { storagePath: true } }),
      this.prisma.supportMessage.findMany({ where: { authorId: id, attachmentPath: { not: null } }, select: { attachmentPath: true } }),
    ]);

    await this.prisma.$transaction(
      async (tx) => {
        const now = new Date();
        await tx.cartItem.deleteMany({ where: { cart: { userId: id } } });
        await tx.cart.deleteMany({ where: { userId: id } });
        await tx.wishlistItem.deleteMany({ where: { userId: id } });
        await tx.regularProduct.deleteMany({ where: { userId: id } });
        await tx.customerInterest.deleteMany({ where: { userId: id } });
        await tx.customerPreferredBrand.deleteMany({ where: { userId: id } });
        await tx.notification.deleteMany({ where: { userId: id } });
        await tx.notificationSetting.deleteMany({ where: { userId: id } });
        await tx.phoneOtp.deleteMany({ where: { userId: id } });
        await tx.verificationDocument.deleteMany({ where: { userId: id } });
        // Orders keep their own address copy; the saved addresses themselves go.
        await tx.address.deleteMany({ where: { userId: id } });
        await tx.salon.updateMany({
          where: { ownerId: id },
          data: { tradeName: 'Deleted salon', branchTag: null, phone: '', invoiceEmail: null, businessRegNo: null, street: '', postalCode: null, latitude: null, longitude: null, archivedAt: now },
        });
        await tx.customerProfile.deleteMany({ where: { userId: id } });
        // Chat files the customer sent are removed; the conversation text stays with the order record.
        await tx.supportMessage.updateMany({
          where: { authorId: id, attachmentPath: { not: null } },
          data: { attachmentPath: null, attachmentName: null, attachmentType: null, attachmentSize: null },
        });
        await tx.user.update({
          where: { id },
          // authUserId is kept so an old sign-in token can never re-create the account.
          data: { email: `deleted-${id}@deleted.invalid`, phone: null, fullName: null, phoneVerifiedAt: null, status: 'DELETED', deletedAt: now },
        });
        const request = await tx.dataRequest.create({ data: { userId: id, type: 'DELETION', status: 'COMPLETED', completedAt: now } });
        await this.audit.record({ actorId: id, action: 'privacy.account_deleted', entityType: 'User', entityId: id, newValues: { dataRequestId: request.id } }, tx);
      },
      { timeout: 20000 },
    );

    // Files and the sign-in account are removed after the database change; a failure here is logged for follow-up.
    await this.storage.remove(VERIFICATION_DOCUMENTS_BUCKET, documents.map((d) => d.storagePath));
    await this.storage.remove(SUPPORT_ATTACHMENTS_BUCKET, chatFiles.map((m) => m.attachmentPath as string));
    const leftovers = await this.storage.listFolder(SUPPORT_ATTACHMENTS_BUCKET, id);
    await this.storage.remove(SUPPORT_ATTACHMENTS_BUCKET, leftovers);
    const { error } = await this.supabase.require().auth.admin.deleteUser(authUserId);
    if (error) this.log.error(`Account ${id} anonymised but the sign-in account could not be deleted: ${error.message}`);
    return { deleted: true };
  }
}
