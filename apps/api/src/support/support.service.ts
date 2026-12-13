import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  ATTACHMENT_TYPES,
  MAX_ATTACHMENT_BYTES,
  customerCanResolve,
  orderNumber,
  ORDER_GROUP_STATUSES,
  parseOrderNumber,
  requestNumber,
  statusAfterMessage,
  type AttachmentUploadDto,
  type HelpTopic,
  type MessageAuthor,
  type MessageDto,
  type OrderStatus,
  type PaymentStatus,
  type ThreadDto,
  type ThreadEvent,
  type ThreadKind,
  type ThreadListDto,
  type ThreadStatus,
  type ThreadSummaryDto,
  type UnreadCountsDto,
} from '@bossone/shared';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import type { AuthUser } from '../auth/auth-user';
import { StorageService, SUPPORT_ATTACHMENTS_BUCKET } from '../common/storage/storage.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import type { AttachmentInputDto, CreateRequestDto, ListThreadsQuery, SendMessageDto } from './dto';

const summaryInclude = {
  order: { include: { items: { select: { productName: true }, orderBy: { productName: 'asc' as const }, take: 3 } } },
  linkedOrder: { include: { items: { select: { productName: true }, orderBy: { productName: 'asc' as const }, take: 3 } } },
  reportedLines: { include: { orderItem: { select: { productName: true, variantName: true, sku: true, packLabel: true } } }, orderBy: { createdAt: 'asc' as const } },
  assignedTo: { select: { fullName: true } },
  customer: { select: { fullName: true, email: true, salons: { select: { tradeName: true }, orderBy: { createdAt: 'asc' as const }, take: 1 } } },
  // Internal staff notes never appear as the "last message" preview.
  messages: { where: { internal: false }, orderBy: { createdAt: 'desc' as const }, take: 1 },
} satisfies Prisma.SupportThreadInclude;

type ThreadRecord = Prisma.SupportThreadGetPayload<{ include: typeof summaryInclude }>;

/** Messages that count as unread for the customer: team replies and order status updates. */
const UNREAD_FOR_CUSTOMER: Prisma.SupportMessageWhereInput = { internal: false, OR: [{ author: 'STAFF' }, { event: 'ORDER_STATUS' }] };
const UNREAD_FOR_STAFF: Prisma.SupportMessageWhereInput = { author: 'CUSTOMER' };

const MAX_MESSAGES_SHOWN = 300;
const DEFAULT_PAGE_SIZE = 100;
/** Simple flood guard: at most this many messages per person per minute. */
const MESSAGES_PER_MINUTE = 20;

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
};

type Viewer = { user: AuthUser; staff: boolean };

/**
 * Order chats (H08) and support requests (H10), for customers and for the support team.
 *
 * Customers only ever see their own conversations. The team (permission support.handle) sees all.
 * Unread counts come from when each side last opened the conversation.
 */
@Injectable()
export class SupportService {
  private readonly recent = new Map<string, number[]>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly notifications: NotificationsService,
  ) {}

  /* ---------------- Customer ---------------- */

  async list(user: AuthUser, query: ListThreadsQuery): Promise<ThreadListDto> {
    const kind = query.kind ?? 'SUPPORT';
    let orderFilter: Prisma.SupportThreadWhereInput = {};
    if (query.orderId) {
      const order = await this.prisma.order.findFirst({ where: { id: query.orderId, userId: user.id }, select: { id: true, number: true, placedAt: true } });
      if (!order) throw new NotFoundException('Order not found');
      orderFilter = kind === 'ORDER'
        ? { orderId: order.id }
        : { OR: [
            { linkedOrderId: order.id },
            // Keep requests created before structured order links were available visible.
            { subject: { startsWith: `#${orderNumber(order.number, order.placedAt)} ·` } },
          ] };
    }
    return this.listWhere({ customerId: user.id, kind, ...orderFilter }, query, { user, staff: false }, kind);
  }

  async get(user: AuthUser, id: string): Promise<ThreadDto> {
    const thread = await this.prisma.supportThread.findFirst({ where: { id, customerId: user.id }, include: summaryInclude });
    if (!thread) throw new NotFoundException('Conversation not found');
    return this.toDto(thread, { user, staff: false });
  }

  async markRead(user: AuthUser, id: string): Promise<void> {
    await this.prisma.supportThread.updateMany({ where: { id, customerId: user.id }, data: { customerReadAt: new Date() } });
  }

  async send(user: AuthUser, id: string, dto: SendMessageDto): Promise<ThreadDto> {
    const thread = await this.prisma.supportThread.findFirst({ where: { id, customerId: user.id } });
    if (!thread) throw new NotFoundException('Conversation not found');
    await this.addMessage(thread, 'CUSTOMER', user, dto);
    return this.get(user, id);
  }

  async resolve(user: AuthUser, id: string): Promise<ThreadDto> {
    const thread = await this.prisma.supportThread.findFirst({ where: { id, customerId: user.id } });
    if (!thread) throw new NotFoundException('Conversation not found');
    if (!customerCanResolve(thread.kind as ThreadKind, thread.status as ThreadStatus)) {
      throw new BadRequestException('This conversation cannot be closed');
    }
    await this.setStatusInternal(thread.id, 'RESOLVED', user.id);
    return this.get(user, id);
  }

  async createRequest(user: AuthUser, dto: CreateRequestDto): Promise<ThreadDto> {
    if (dto.clientRequestId) {
      const existing = await this.prisma.supportThread.findUnique({ where: { clientRequestId: dto.clientRequestId }, include: summaryInclude });
      if (existing) {
        if (existing.customerId !== user.id || existing.kind !== 'SUPPORT') throw new BadRequestException('This request key has already been used');
        return this.get(user, existing.id);
      }
    }

    const category = dto.issueCategory as ThreadRecord['issueCategory'] | undefined;
    const productIssue = category === 'DAMAGED_PRODUCT' || category === 'MISSING_ITEMS' || category === 'WRONG_PRODUCT' || category === 'PRODUCT_QUALITY';
    const needsReason = category === 'DELIVERY_ISSUE' || category === 'PAYMENT_INVOICE';
    const expectedTopic = productIssue ? 'PRODUCTS' : category === 'DELIVERY_ISSUE' ? 'SHOPPING' : category === 'PAYMENT_INVOICE' ? 'PAYMENTS' : category === 'OTHER' ? 'OTHER' : null;
    if (category && !dto.orderId) throw new BadRequestException('Issue categories require an associated order');
    if (expectedTopic && dto.topic !== expectedTopic) throw new BadRequestException('Choose the topic that matches this issue category');
    if (productIssue && (!dto.orderId || !dto.affectedLines?.length)) {
      throw new BadRequestException('Select an order and at least one affected ordered item');
    }
    if (needsReason && !dto.issueReason) throw new BadRequestException('Choose a reason for this request');
    if (dto.issueReason && !needsReason) throw new BadRequestException('This request category does not accept that reason');
    if (dto.affectedLines?.length && !dto.orderId) throw new BadRequestException('Affected items require an associated order');

    let linkedOrder: { id: string; items: { id: string; quantity: number }[] } | null = null;
    if (dto.orderId) {
      linkedOrder = await this.prisma.order.findFirst({
        where: { id: dto.orderId, userId: user.id },
        select: { id: true, items: { select: { id: true, quantity: true } } },
      });
      if (!linkedOrder) throw new NotFoundException('Order not found');
    }
    const requestedLines = dto.affectedLines ?? [];
    if (requestedLines.length && !productIssue) throw new BadRequestException('Affected items are only valid for product-related issues');
    if (new Set(requestedLines.map((line) => line.orderItemId)).size !== requestedLines.length) {
      throw new BadRequestException('Choose each affected ordered item once');
    }
    for (const line of requestedLines) {
      const orderedLine = linkedOrder?.items.find((item) => item.id === line.orderItemId);
      if (!orderedLine || !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > orderedLine.quantity) {
        throw new BadRequestException('Affected quantity must be within the quantity on the selected order');
      }
    }
    this.floodGuard(user.id);
    const attachment = dto.attachment ? await this.checkAttachment(dto.attachment, user.id, false) : null;
    try {
      const thread = await this.prisma.$transaction(async (tx) => {
        const created = await tx.supportThread.create({
          data: {
            kind: 'SUPPORT',
            customerId: user.id,
            subject: dto.subject,
            topic: dto.topic as HelpTopic,
            status: 'OPEN',
            customerReadAt: new Date(),
            clientRequestId: dto.clientRequestId,
            linkedOrderId: linkedOrder?.id,
            issueCategory: category,
            issueReason: dto.issueReason,
          },
        });
        if (requestedLines.length) {
          await tx.supportReportedLine.createMany({ data: requestedLines.map((line) => ({ threadId: created.id, orderItemId: line.orderItemId, quantity: line.quantity })) });
        }
        await tx.supportMessage.create({ data: { threadId: created.id, author: 'SYSTEM', body: '', event: 'REQUEST_CREATED' } });
        await tx.supportMessage.create({
          data: { threadId: created.id, author: 'CUSTOMER', authorId: user.id, body: dto.message, ...this.attachmentData(attachment) },
        });
        return created;
      });
      return this.get(user, thread.id);
    } catch (error) {
      if (dto.clientRequestId && error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const existing = await this.prisma.supportThread.findUnique({ where: { clientRequestId: dto.clientRequestId }, select: { id: true, customerId: true, kind: true } });
        if (existing?.customerId === user.id && existing.kind === 'SUPPORT') return this.get(user, existing.id);
      }
      throw error;
    }
  }

  /** Opens (or creates) the chat for one of the customer's orders. */
  async orderChat(user: AuthUser, orderId: string): Promise<ThreadDto> {
    const order = await this.prisma.order.findFirst({ where: { id: orderId, userId: user.id } });
    if (!order) throw new NotFoundException('Order not found');
    const existing = await this.prisma.supportThread.findUnique({ where: { orderId } });
    if (existing) return this.get(user, existing.id);
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const t = await tx.supportThread.create({
          data: {
            kind: 'ORDER',
            customerId: user.id,
            orderId,
            subject: orderNumber(order.number, order.placedAt),
            status: 'OPEN',
            customerReadAt: new Date(),
          },
        });
        await tx.supportMessage.create({ data: { threadId: t.id, author: 'SYSTEM', body: '', event: 'CHAT_STARTED', authorId: user.id } });
        return t;
      });
      return this.get(user, created.id);
    } catch (e) {
      // Two tabs opened the chat at the same moment: use the one that won.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        const again = await this.prisma.supportThread.findUnique({ where: { orderId } });
        if (again) return this.get(user, again.id);
      }
      throw e;
    }
  }

  async unreadCounts(user: AuthUser): Promise<UnreadCountsDto> {
    const threads = await this.prisma.supportThread.findMany({
      where: { customerId: user.id },
      select: { id: true, kind: true, customerReadAt: true },
    });
    const counts = await this.unreadByThread(threads.map((t) => ({ id: t.id, readAt: t.customerReadAt })), false);
    let orders = 0;
    let support = 0;
    for (const t of threads) {
      const n = counts.get(t.id) ?? 0;
      if (t.kind === 'ORDER') orders += n;
      else support += n;
    }
    return { orders, support };
  }

  /** Unread chat messages per order, for My Orders. */
  async unreadForOrders(userId: string, orderIds: string[]): Promise<Map<string, number>> {
    if (orderIds.length === 0) return new Map();
    const threads = await this.prisma.supportThread.findMany({
      where: { customerId: userId, orderId: { in: orderIds } },
      select: { id: true, orderId: true, customerReadAt: true },
    });
    const counts = await this.unreadByThread(threads.map((t) => ({ id: t.id, readAt: t.customerReadAt })), false);
    return new Map(threads.map((t) => [t.orderId as string, counts.get(t.id) ?? 0]));
  }

  async uploadUrl(user: AuthUser, contentType: string, staff = false): Promise<AttachmentUploadDto> {
    const ext = EXTENSIONS[contentType];
    if (!ext) throw new BadRequestException('Use a PDF, JPG, PNG, WEBP or DOCX file');
    const path = `${this.ownerFolder(user.id, staff)}/${randomUUID()}.${ext}`;
    const signed = await this.storage.signedUploadUrl(SUPPORT_ATTACHMENTS_BUCKET, path);
    return { signedUrl: signed.signedUrl, token: signed.token, path: signed.path };
  }

  /* ---------------- Team (support.handle) ---------------- */

  async listAll(staff: AuthUser, query: ListThreadsQuery): Promise<ThreadListDto> {
    const where: Prisma.SupportThreadWhereInput = {
      ...(query.kind ? { kind: query.kind } : {}),
      ...(query.mine ? { assignedToId: staff.id } : {}),
    };
    return this.listWhere(where, query, { user: staff, staff: true }, query.kind ?? null);
  }

  async getAny(staff: AuthUser, id: string): Promise<ThreadDto> {
    const thread = await this.prisma.supportThread.findUnique({ where: { id }, include: summaryInclude });
    if (!thread) throw new NotFoundException('Conversation not found');
    return this.toDto(thread, { user: staff, staff: true });
  }

  async markReadStaff(id: string): Promise<void> {
    await this.prisma.supportThread.updateMany({ where: { id }, data: { staffReadAt: new Date() } });
  }

  async reply(staff: AuthUser, id: string, dto: SendMessageDto): Promise<ThreadDto> {
    const thread = await this.prisma.supportThread.findUnique({ where: { id } });
    if (!thread) throw new NotFoundException('Conversation not found');
    await this.addMessage(thread, 'STAFF', staff, dto);
    await this.notifyReply(thread, staff.id);
    return this.getAny(staff, id);
  }

  /**
   * Staff contract (orders.internal_notes): a note for the team only, kept in the same conversation.
   * It does not change the thread's status, unread counts or the customer's notices.
   */
  async internalNote(staff: AuthUser, id: string, body: string): Promise<ThreadDto> {
    const text = body.trim();
    if (!text) throw new BadRequestException('Write the note');
    const thread = await this.prisma.supportThread.findUnique({ where: { id } });
    if (!thread) throw new NotFoundException('Conversation not found');
    this.floodGuard(staff.id);
    await this.prisma.supportMessage.create({ data: { threadId: id, author: 'STAFF', authorId: staff.id, body: text, internal: true } });
    return this.getAny(staff, id);
  }

  async setStatus(staff: AuthUser, id: string, status: ThreadStatus): Promise<ThreadDto> {
    const thread = await this.prisma.supportThread.findUnique({ where: { id } });
    if (!thread) throw new NotFoundException('Conversation not found');
    if (thread.status !== status) await this.setStatusInternal(id, status, staff.id);
    return this.getAny(staff, id);
  }

  async assignToMe(staff: AuthUser, id: string): Promise<ThreadDto> {
    const updated = await this.prisma.supportThread.updateMany({ where: { id }, data: { assignedToId: staff.id } });
    if (updated.count === 0) throw new NotFoundException('Conversation not found');
    return this.getAny(staff, id);
  }

  /* ---------------- Order status notes (called by OrdersService) ---------------- */

  /** Adds a "status changed" note to the order's chat, if the customer has opened one. */
  async orderStatusChanged(orderId: string, status: OrderStatus): Promise<void> {
    const thread = await this.prisma.supportThread.findUnique({ where: { orderId } });
    if (!thread) return;
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.supportMessage.create({ data: { threadId: thread.id, author: 'SYSTEM', body: status, event: 'ORDER_STATUS', createdAt: now } }),
      this.prisma.supportThread.update({ where: { id: thread.id }, data: { lastMessageAt: now } }),
    ]);
  }

  /* ---------------- Internals ---------------- */

  private async listWhere(
    base: Prisma.SupportThreadWhereInput,
    query: ListThreadsQuery,
    viewer: Viewer,
    kind: ThreadKind | null,
  ): Promise<ThreadListDto> {
    const search = this.searchWhere(query.q);
    const where: Prisma.SupportThreadWhereInput = { AND: [base, search, query.status ? { status: query.status } : {}] };
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? DEFAULT_PAGE_SIZE;
    const [rows, totalFiltered, all, open, resolved] = await Promise.all([
      this.prisma.supportThread.findMany({ where, include: summaryInclude, orderBy: [{ status: 'asc' }, { lastMessageAt: 'desc' }], skip: (page - 1) * pageSize, take: pageSize }),
      this.prisma.supportThread.count({ where }),
      this.prisma.supportThread.count({ where: { AND: [base, search] } }),
      this.prisma.supportThread.count({ where: { AND: [base, search, { status: { not: 'RESOLVED' } }] } }),
      this.prisma.supportThread.count({ where: { AND: [base, search, { status: 'RESOLVED' }] } }),
    ]);
    const active =
      kind === 'ORDER'
        ? await this.prisma.supportThread.count({
            where: { AND: [base, search, { order: { status: { in: ORDER_GROUP_STATUSES.active } } }] },
          })
        : open;
    const unread = await this.unreadByThread(
      rows.map((r) => ({ id: r.id, readAt: viewer.staff ? r.staffReadAt : r.customerReadAt })),
      viewer.staff,
    );
    const items = rows.map((r) => this.toSummary(r, unread.get(r.id) ?? 0));
    return { items, counts: { all, unread: items.filter((i) => i.unread > 0).length, open, resolved, active }, page, pageSize, hasMore: page * pageSize < totalFiltered };
  }

  private searchWhere(q?: string): Prisma.SupportThreadWhereInput {
    const text = q?.trim();
    if (!text) return {};
    const number = parseOrderNumber(text.replace(/^HELP-?/i, ''));
    const or: Prisma.SupportThreadWhereInput[] = [
      { subject: { contains: text, mode: 'insensitive' } },
      { assignedTo: { fullName: { contains: text, mode: 'insensitive' } } },
      { messages: { some: { internal: false, body: { contains: text, mode: 'insensitive' } } } },
      { customer: { fullName: { contains: text, mode: 'insensitive' } } },
      { customer: { salons: { some: { tradeName: { contains: text, mode: 'insensitive' } } } } },
      { order: { items: { some: { OR: [{ productName: { contains: text, mode: 'insensitive' } }, { sku: { contains: text, mode: 'insensitive' } }] } } } },
      { linkedOrder: { items: { some: { OR: [{ productName: { contains: text, mode: 'insensitive' } }, { sku: { contains: text, mode: 'insensitive' } }] } } } },
    ];
    if (number !== null) {
      or.push({ number, kind: 'SUPPORT' }, { order: { number } });
    }
    return { OR: or };
  }

  /** Unread message count per thread, from each thread's last-read time. */
  private async unreadByThread(threads: { id: string; readAt: Date | null }[], staff: boolean): Promise<Map<string, number>> {
    const result = new Map<string, number>();
    if (threads.length === 0) return result;
    const counts = await Promise.all(
      threads.map((t) =>
        this.prisma.supportMessage.count({
          where: {
            threadId: t.id,
            ...(staff ? UNREAD_FOR_STAFF : UNREAD_FOR_CUSTOMER),
            ...(t.readAt ? { createdAt: { gt: t.readAt } } : {}),
          },
        }),
      ),
    );
    threads.forEach((t, i) => result.set(t.id, counts[i]));
    return result;
  }

  /** One notice per conversation until the customer reads it, so a busy chat does not flood the list. */
  private async notifyReply(thread: { id: string; number: number; kind: string; subject: string; customerId: string; orderId: string | null }, staffId: string) {
    try {
      const pending = await this.prisma.notification.findFirst({
        where: { userId: thread.customerId, kind: 'SUPPORT_REPLY', readAt: null, params: { path: ['threadId'], equals: thread.id } },
        select: { id: true },
      });
      if (pending) return;
      const staff = await this.prisma.user.findUnique({ where: { id: staffId }, select: { fullName: true } });
      await this.notifications.notify(thread.customerId, 'SUPPORT_REPLY', {
        threadId: thread.id,
        threadKind: thread.kind as 'ORDER' | 'SUPPORT',
        threadNumber: thread.kind === 'SUPPORT' ? requestNumber(thread.number) : undefined,
        subject: thread.subject,
        orderId: thread.orderId ?? undefined,
        staffName: staff?.fullName?.split(/\s+/)[0] ?? undefined,
      });
    } catch {
      // A notice problem never blocks the reply.
    }
  }

  private async addMessage(
    thread: { id: string; status: string; kind: string; assignedToId: string | null },
    author: Extract<MessageAuthor, 'CUSTOMER' | 'STAFF'>,
    user: AuthUser,
    dto: SendMessageDto,
  ): Promise<void> {
    const body = (dto.body ?? '').trim();
    if (!body && !dto.attachment) throw new BadRequestException('Write a message or attach a file');
    this.floodGuard(user.id);
    const attachment = dto.attachment ? await this.checkAttachment(dto.attachment, user.id, author === 'STAFF') : null;
    const current = thread.status as ThreadStatus;
    const next = statusAfterMessage(author, current);
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      if (current === 'RESOLVED' && author === 'CUSTOMER') {
        await tx.supportMessage.create({ data: { threadId: thread.id, author: 'SYSTEM', body: '', event: 'REOPENED', createdAt: now } });
      }
      await tx.supportMessage.create({
        data: { threadId: thread.id, author, authorId: user.id, body, createdAt: new Date(now.getTime() + 1), ...this.attachmentData(attachment) },
      });
      await tx.supportThread.update({
        where: { id: thread.id },
        data: {
          status: next,
          lastMessageAt: now,
          resolvedAt: null,
          ...(author === 'STAFF' && !thread.assignedToId ? { assignedToId: user.id } : {}),
          ...(author === 'CUSTOMER' ? { customerReadAt: new Date(now.getTime() + 2) } : { staffReadAt: new Date(now.getTime() + 2) }),
        },
      });
    });
  }

  private async setStatusInternal(id: string, status: ThreadStatus, actorId: string): Promise<void> {
    const now = new Date();
    const event: ThreadEvent | null = status === 'RESOLVED' ? 'RESOLVED' : null;
    await this.prisma.$transaction(async (tx) => {
      if (event) await tx.supportMessage.create({ data: { threadId: id, author: 'SYSTEM', authorId: actorId, body: '', event, createdAt: now } });
      await tx.supportThread.update({
        where: { id },
        data: { status, resolvedAt: status === 'RESOLVED' ? now : null, lastMessageAt: now },
      });
    });
  }

  /** The file must be in the sender's own folder and really uploaded. */
  private async checkAttachment(a: AttachmentInputDto, userId: string, staff: boolean): Promise<AttachmentInputDto> {
    const folder = `${this.ownerFolder(userId, staff)}/`;
    if (!a.path.startsWith(folder) || a.path.includes('..')) throw new ForbiddenException('This file does not belong to your account');
    const stored = await this.storage.stat(SUPPORT_ATTACHMENTS_BUCKET, a.path);
    if (!stored) throw new BadRequestException('Upload the file before sending it');
    if (!Number.isSafeInteger(stored.size) || stored.size <= 0 || stored.size > MAX_ATTACHMENT_BYTES ||
        !stored.mimeType || !(ATTACHMENT_TYPES as readonly string[]).includes(stored.mimeType) ||
        stored.mimeType !== a.contentType || !a.path.endsWith(`.${EXTENSIONS[stored.mimeType]}`)) {
      throw new BadRequestException('Invalid attachment size or file type');
    }
    // Store the actual object size rather than trusting the client declaration.
    return { ...a, size: stored.size };
  }

  private attachmentData(a: AttachmentInputDto | null) {
    return a ? { attachmentPath: a.path, attachmentName: a.name, attachmentType: a.contentType, attachmentSize: a.size } : {};
  }

  private ownerFolder(userId: string, staff: boolean): string {
    return staff ? `staff/${userId}` : userId;
  }

  private floodGuard(userId: string): void {
    const now = Date.now();
    const times = (this.recent.get(userId) ?? []).filter((t) => now - t < 60_000);
    if (times.length >= MESSAGES_PER_MINUTE) {
      throw new BadRequestException('You are sending messages very quickly. Please wait a moment.');
    }
    times.push(now);
    this.recent.set(userId, times);
  }

  private toSummary(t: ThreadRecord, unread: number): ThreadSummaryDto {
    const last = t.messages[0];
    const o = t.order ?? t.linkedOrder;
    return {
      id: t.id,
      kind: t.kind as ThreadKind,
      number: t.kind === 'ORDER' && o ? orderNumber(o.number, o.placedAt) : requestNumber(t.number),
      subject: t.subject,
      topic: (t.topic as HelpTopic | null) ?? null,
      issueCategory: t.issueCategory ?? null,
      status: t.status as ThreadStatus,
      order: o
        ? {
            id: o.id,
            number: orderNumber(o.number, o.placedAt),
            status: o.status as OrderStatus,
            paymentStatus: o.paymentStatus as PaymentStatus,
            total: o.total.toFixed(2),
            itemCount: o.itemCount,
            unitCount: o.unitCount,
            deliverTo: `${o.shipLabel}, ${o.shipCity}`,
            productNames: o.items.map((i) => i.productName),
          }
        : null,
      lastMessage: last
        ? {
            body: last.body.slice(0, 160),
            author: last.author as MessageAuthor,
            event: (last.event as ThreadEvent | null) ?? null,
            hasAttachment: !!last.attachmentPath,
            at: last.createdAt.toISOString(),
          }
        : null,
      unread,
      assignedTo: t.assignedTo?.fullName ?? null,
      customerName: t.customer.fullName ?? t.customer.email ?? '',
      salonName: t.customer.salons[0]?.tradeName ?? null,
      createdAt: t.createdAt.toISOString(),
      lastMessageAt: t.lastMessageAt.toISOString(),
    };
  }

  private async toDto(t: ThreadRecord, viewer: Viewer): Promise<ThreadDto> {
    const messages = await this.prisma.supportMessage.findMany({
      // Customers never receive internal staff notes.
      where: { threadId: t.id, ...(viewer.staff ? {} : { internal: false }) },
      orderBy: { createdAt: 'desc' },
      take: MAX_MESSAGES_SHOWN,
      include: { authorUser: { select: { fullName: true } } },
    });
    messages.reverse();
    const files = messages.filter((m) => m.attachmentPath);
    const urls = await this.storage.signedUrls(SUPPORT_ATTACHMENTS_BUCKET, files.map((m) => m.attachmentPath as string), 3600);
    const urlById = new Map(files.map((m, i) => [m.id, urls[i]]));
    const unread = await this.unreadByThread([{ id: t.id, readAt: viewer.staff ? t.staffReadAt : t.customerReadAt }], viewer.staff);

    const dtoMessages: MessageDto[] = messages.map((m) => ({
      id: m.id,
      author: m.author as MessageAuthor,
      authorName: m.author === 'SYSTEM' ? (m.event === 'CHAT_STARTED' ? (m.authorUser?.fullName ?? null) : null) : (m.authorUser?.fullName ?? null),
      mine: m.authorId === viewer.user.id && m.author !== 'SYSTEM',
      body: m.body,
      event: (m.event as ThreadEvent | null) ?? null,
      attachment: m.attachmentPath
        ? { name: m.attachmentName ?? 'file', contentType: m.attachmentType ?? 'application/octet-stream', size: m.attachmentSize ?? 0, url: urlById.get(m.id) ?? null }
        : null,
      at: m.createdAt.toISOString(),
      ...(viewer.staff ? { internal: m.internal } : {}),
    }));

    const summary = this.toSummary(t, unread.get(t.id) ?? 0);
    return {
      ...summary,
      messages: dtoMessages,
      // Writing to a resolved request simply reopens it.
      canReply: true,
      canResolve: viewer.staff ? t.status !== 'RESOLVED' : customerCanResolve(t.kind as ThreadKind, t.status as ThreadStatus),
      issueReason: t.issueReason ?? null,
      reportedLines: t.reportedLines.map((line) => ({
        orderItemId: line.orderItemId,
        productName: line.orderItem.productName,
        variantName: line.orderItem.variantName,
        sku: line.orderItem.sku,
        packLabel: line.orderItem.packLabel,
        quantity: line.quantity,
      })),
    };
  }
}
