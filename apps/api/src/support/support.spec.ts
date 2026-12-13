import {
  customerCanResolve,
  ORDER_GROUP_STATUSES,
  ORDER_STATUSES,
  parseOrderNumber,
  requestNumber,
  statusAfterMessage,
} from '@bossone/shared';
import type { AuthUser } from '../auth/auth-user';
import { SupportService } from './support.service';

describe('conversation rules', () => {
  it('waits for the team after a customer message and for the customer after a reply', () => {
    expect(statusAfterMessage('CUSTOMER', 'WAITING_CUSTOMER')).toBe('OPEN');
    expect(statusAfterMessage('CUSTOMER', 'RESOLVED')).toBe('OPEN');
    expect(statusAfterMessage('STAFF', 'OPEN')).toBe('WAITING_CUSTOMER');
    expect(statusAfterMessage('SYSTEM', 'RESOLVED')).toBe('RESOLVED');
  });

  it('lets customers close support requests but not order chats', () => {
    expect(customerCanResolve('SUPPORT', 'OPEN')).toBe(true);
    expect(customerCanResolve('SUPPORT', 'RESOLVED')).toBe(false);
    expect(customerCanResolve('ORDER', 'OPEN')).toBe(false);
  });

  it('numbers support requests HELP-00125', () => {
    expect(requestNumber(125)).toBe('HELP-00125');
    expect(requestNumber(123456)).toBe('HELP-123456');
  });

  it('reads order numbers typed in different ways', () => {
    expect(parseOrderNumber('BO-2026-00125')).toBe(125);
    expect(parseOrderNumber('#BO-2026-00125')).toBe(125);
    expect(parseOrderNumber(' 00125 ')).toBe(125);
    expect(parseOrderNumber('125')).toBe(125);
    expect(parseOrderNumber('keune shampoo')).toBeNull();
  });

  it('puts every order status in exactly one My Orders tab', () => {
    const grouped = [...ORDER_GROUP_STATUSES.active, ...ORDER_GROUP_STATUSES.completed, ...ORDER_GROUP_STATUSES.cancelled];
    expect([...grouped].sort()).toEqual([...ORDER_STATUSES].sort());
  });
});

/* ---------- Service behaviour with a small in-memory stand-in for Prisma ---------- */

type Row = Record<string, unknown>;

function fakeDb() {
  const threads: Row[] = [];
  const messages: Row[] = [];
  const reportedLines: Row[] = [];
  const listRows: Row[] = [];
  const orders: Row[] = [{ id: 'order-1', userId: 'cust-1', number: 47, placedAt: new Date('2026-01-01T00:00:00.000Z'), items: [{ id: 'line-1', quantity: 4 }] }];
  let lastList: { where: Row; skip: number; take: number } | null = null;
  const matches = (row: Row, where: Row = {}) => Object.entries(where).every(([k, v]) => row[k] === v);
  const db = {
    threads,
    messages,
    reportedLines,
    listRows,
    orders,
    get lastList() { return lastList; },
    supportThread: {
      findFirst: async ({ where }: { where: Row }) => threads.find((t) => matches(t, where)) ?? null,
      findUnique: async ({ where }: { where: Row }) => threads.find((t) => matches(t, where)) ?? null,
      findMany: async ({ where, skip, take }: { where: Row; skip: number; take: number }) => {
        lastList = { where, skip, take };
        const base = ((where.AND as Row[] | undefined) ?? [])[0] ?? {};
        return listRows.filter((row) => row.kind === base.kind && row.customerId === base.customerId).slice(skip, skip + take);
      },
      count: async () => 130,
      create: async ({ data }: { data: Row }) => {
        const row = { id: `thread-${threads.length + 1}`, number: threads.length + 1, ...data };
        threads.push(row);
        return row;
      },
      update: async ({ where, data }: { where: Row; data: Row }) => {
        const t = threads.find((x) => matches(x, where))!;
        Object.assign(t, data);
        return t;
      },
      updateMany: async ({ where, data }: { where: Row; data: Row }) => {
        const hits = threads.filter((x) => matches(x, where));
        hits.forEach((t) => Object.assign(t, data));
        return { count: hits.length };
      },
    },
    supportMessage: {
      count: async () => 0,
      create: async ({ data }: { data: Row }) => {
        messages.push({ ...data });
        return data;
      },
    },
    supportReportedLine: {
      createMany: async ({ data }: { data: Row[] }) => { reportedLines.push(...data); return { count: data.length }; },
    },
    order: {
      findFirst: async ({ where }: { where: Row }) => orders.find((order) => matches(order, where)) ?? null,
    },
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(db),
  };
  return db;
}

const customer = { id: 'cust-1', permissions: new Set() } as unknown as AuthUser;

function service(db: ReturnType<typeof fakeDb>, uploaded = true) {
  const storage = { stat: async () => uploaded ? { size: 100, mimeType: 'application/pdf' } : null, signedUrls: async (_b: string, p: string[]) => p.map(() => null) };
  const svc = new SupportService(db as never, storage as never, { notify: async () => undefined } as never);
  // The read-back after writing is covered by the API itself; here we only check what was written.
  (svc as unknown as { get: () => Promise<null> }).get = async () => null;
  return svc;
}

describe('SupportService', () => {
  it('reopens a resolved request when the customer writes again', async () => {
    const db = fakeDb();
    db.threads.push({ id: 't1', customerId: 'cust-1', kind: 'SUPPORT', status: 'RESOLVED' });
    await service(db).send(customer, 't1', { body: 'One more question' });
    expect(db.messages.map((m) => m.event ?? m.author)).toEqual(['REOPENED', 'CUSTOMER']);
    expect(db.threads[0].status).toBe('OPEN');
  });

  it("does not let a customer write in someone else's conversation", async () => {
    const db = fakeDb();
    db.threads.push({ id: 't1', customerId: 'someone-else', kind: 'SUPPORT', status: 'OPEN' });
    await expect(service(db).send(customer, 't1', { body: 'hello' })).rejects.toThrow('Conversation not found');
    expect(db.messages).toHaveLength(0);
  });

  it('rejects an empty message', async () => {
    const db = fakeDb();
    db.threads.push({ id: 't1', customerId: 'cust-1', kind: 'SUPPORT', status: 'OPEN' });
    await expect(service(db).send(customer, 't1', { body: '   ' })).rejects.toThrow('Write a message or attach a file');
  });

  it("refuses attachments from another account's folder", async () => {
    const db = fakeDb();
    db.threads.push({ id: 't1', customerId: 'cust-1', kind: 'SUPPORT', status: 'OPEN' });
    const attachment = { path: 'cust-2/file.pdf', name: 'file.pdf', contentType: 'application/pdf', size: 100 };
    await expect(service(db).send(customer, 't1', { body: 'see file', attachment })).rejects.toThrow('does not belong');
    const sneaky = { ...attachment, path: 'cust-1/../cust-2/file.pdf' };
    await expect(service(db).send(customer, 't1', { body: 'see file', attachment: sneaky })).rejects.toThrow('does not belong');
  });

  it('refuses an attachment that was never uploaded', async () => {
    const db = fakeDb();
    db.threads.push({ id: 't1', customerId: 'cust-1', kind: 'SUPPORT', status: 'OPEN' });
    const attachment = { path: 'cust-1/file.pdf', name: 'file.pdf', contentType: 'application/pdf', size: 100 };
    await expect(service(db, false).send(customer, 't1', { body: '', attachment })).rejects.toThrow('Upload the file');
  });

  it('rejects an attachment whose declared type differs from storage metadata', async () => {
    const db = fakeDb();
    db.threads.push({ id: 't1', customerId: 'cust-1', kind: 'SUPPORT', status: 'OPEN' });
    const attachment = { path: 'cust-1/file.pdf', name: 'file.pdf', contentType: 'image/png', size: 100 };
    await expect(service(db).send(customer, 't1', { body: '', attachment })).rejects.toThrow('Invalid attachment');
    expect(db.messages).toHaveLength(0);
  });

  it('stores the real attachment size, not the caller declaration', async () => {
    const db = fakeDb();
    db.threads.push({ id: 't1', customerId: 'cust-1', kind: 'SUPPORT', status: 'OPEN' });
    const attachment = { path: 'cust-1/file.pdf', name: 'file.pdf', contentType: 'application/pdf', size: 1 };
    await service(db).send(customer, 't1', { body: 'file', attachment });
    expect(db.messages[0].attachmentSize).toBe(100);
  });

  it.each([
    ['DAMAGED_PRODUCT', 'PRODUCTS', undefined],
    ['MISSING_ITEMS', 'PRODUCTS', undefined],
    ['WRONG_PRODUCT', 'PRODUCTS', undefined],
    ['PRODUCT_QUALITY', 'PRODUCTS', undefined],
    ['DELIVERY_ISSUE', 'SHOPPING', 'deliveryDelayed'],
    ['PAYMENT_INVOICE', 'PAYMENTS', 'invoice'],
    ['OTHER', 'OTHER', undefined],
  ] as const)('persists an authorized %s request with its order context', async (category, topic, reason) => {
    const db = fakeDb();
    const svc = service(db);
    await svc.createRequest(customer, {
      subject: 'Order concern', topic, message: 'The issue occurred today', orderId: 'order-1',
      issueCategory: category,
      ...(reason ? { issueReason: reason } : {}),
      ...(['DAMAGED_PRODUCT', 'MISSING_ITEMS', 'WRONG_PRODUCT', 'PRODUCT_QUALITY'].includes(category)
        ? { affectedLines: [{ orderItemId: 'line-1', quantity: 2 }] }
        : {}),
      clientRequestId: `submission-${category.toLowerCase()}-stable`,
    });
    expect(db.threads).toHaveLength(1);
    expect(db.threads[0]).toMatchObject({ customerId: 'cust-1', kind: 'SUPPORT', linkedOrderId: 'order-1', issueCategory: category });
    expect(db.messages.find((message) => message.author === 'CUSTOMER')?.body).toBe('The issue occurred today');
    if (['DAMAGED_PRODUCT', 'MISSING_ITEMS', 'WRONG_PRODUCT', 'PRODUCT_QUALITY'].includes(category)) {
      expect(db.reportedLines).toEqual([{ threadId: 'thread-1', orderItemId: 'line-1', quantity: 2 }]);
    } else expect(db.reportedLines).toHaveLength(0);
  });

  it('returns the same request when the same submission key is retried', async () => {
    const db = fakeDb();
    const svc = service(db);
    const body = { subject: 'General question', topic: 'OTHER' as const, message: 'Please clarify this', clientRequestId: 'submission-stable-retry-key' };
    await svc.createRequest(customer, body);
    await svc.createRequest(customer, body);
    expect(db.threads).toHaveLength(1);
    expect(db.messages.filter((message) => message.author === 'CUSTOMER')).toHaveLength(1);
  });

  it('retrieves order-linked requests and reports explicit history pagination', async () => {
    const db = fakeDb();
    const result = await service(db).list(customer, { kind: 'SUPPORT', orderId: 'order-1', page: 2, pageSize: 50 });
    expect(JSON.stringify(db.lastList?.where)).toContain('linkedOrderId');
    expect(JSON.stringify(db.lastList?.where)).toContain('#BO-2026-00047 ·');
    expect(db.lastList).toMatchObject({ skip: 50, take: 50 });
    expect(result).toMatchObject({ page: 2, pageSize: 50, hasMore: true });
  });

  it('returns both chat and request summaries in account and authorized order history', async () => {
    const db = fakeDb();
    const placedAt = new Date('2026-01-01T00:00:00.000Z');
    const linkedOrder = {
      id: 'order-1', number: 47, placedAt, status: 'DELIVERED', paymentStatus: 'PAID',
      total: { toFixed: () => '12500.00' }, itemCount: 1, unitCount: 2,
      shipLabel: 'Salon', shipCity: 'Colombo', items: [{ productName: 'Product' }],
    };
    const row = (id: string, kind: 'ORDER' | 'SUPPORT', number: number) => ({
      id, kind, number, customerId: 'cust-1', subject: kind === 'ORDER' ? 'BO-2026-00047' : '#BO-2026-00047 · Damaged product',
      topic: kind === 'SUPPORT' ? 'PRODUCTS' : null, issueCategory: kind === 'SUPPORT' ? 'DAMAGED_PRODUCT' : null,
      status: 'OPEN', order: kind === 'ORDER' ? linkedOrder : null, linkedOrder: kind === 'SUPPORT' ? linkedOrder : null,
      reportedLines: [], assignedTo: null, customer: { fullName: 'Test Customer', email: 'customer@bossone.test', salons: [] },
      messages: [{ body: `${kind} preview`, author: 'CUSTOMER', event: null, attachmentPath: null, createdAt: placedAt }],
      createdAt: placedAt, lastMessageAt: placedAt, customerReadAt: placedAt,
    });
    const rows = [row('chat-thread', 'ORDER', 47), row('request-thread', 'SUPPORT', 19)];
    db.listRows.push(...rows);

    const svc = service(db);
    const [accountChats, accountRequests, orderChats, orderRequests] = await Promise.all([
      svc.list(customer, { kind: 'ORDER' }),
      svc.list(customer, { kind: 'SUPPORT' }),
      svc.list(customer, { kind: 'ORDER', orderId: 'order-1' }),
      svc.list(customer, { kind: 'SUPPORT', orderId: 'order-1' }),
    ]);

    expect(accountChats.items.map(({ id, kind }) => [id, kind])).toEqual([['chat-thread', 'ORDER']]);
    expect(accountRequests.items.map(({ id, kind, order }) => [id, kind, order?.id])).toEqual([['request-thread', 'SUPPORT', 'order-1']]);
    expect(orderChats.items.map(({ id }) => id)).toEqual(['chat-thread']);
    expect(orderRequests.items.map(({ id, order }) => [id, order?.id])).toEqual([['request-thread', 'order-1']]);
  });

  it('does not allow order-scoped history for another customer’s order', async () => {
    const db = fakeDb();
    db.orders[0].userId = 'someone-else';
    await expect(service(db).list(customer, { kind: 'SUPPORT', orderId: 'order-1' })).rejects.toThrow('Order not found');
    expect(db.lastList).toBeNull();
  });

  it('rejects order lines outside the customer-owned order or over its ordered quantity', async () => {
    const db = fakeDb();
    const svc = service(db);
    const base = { subject: 'Damaged item', topic: 'PRODUCTS' as const, message: 'The item arrived damaged', orderId: 'order-1', issueCategory: 'DAMAGED_PRODUCT' as const };
    await expect(svc.createRequest(customer, { ...base, affectedLines: [{ orderItemId: 'other-line', quantity: 1 }] })).rejects.toThrow('Affected quantity');
    await expect(svc.createRequest(customer, { ...base, affectedLines: [{ orderItemId: 'line-1', quantity: 5 }] })).rejects.toThrow('Affected quantity');
    expect(db.threads).toHaveLength(0);
    expect(db.messages).toHaveLength(0);
  });

  it('does not create an order-linked request for an order owned by another customer', async () => {
    const db = fakeDb();
    db.orders[0].userId = 'someone-else';
    await expect(service(db).createRequest(customer, {
      subject: 'Delivery issue', topic: 'SHOPPING', message: 'The order has not arrived',
      orderId: 'order-1', issueCategory: 'DELIVERY_ISSUE', issueReason: 'deliveryDelayed',
    })).rejects.toThrow('Order not found');
    expect(db.threads).toHaveLength(0);
  });

  it('updates the authoritative status activity timestamp without fabricating a message', async () => {
    const db = fakeDb();
    db.threads.push({ id: 't1', customerId: 'cust-1', kind: 'SUPPORT', status: 'OPEN', lastMessageAt: new Date('2020-01-01T00:00:00.000Z') });
    const svc = service(db);
    (svc as unknown as { getAny: () => Promise<null> }).getAny = async () => null;
    await svc.setStatus({ id: 'staff-1', permissions: new Set(['support.handle']) } as unknown as AuthUser, 't1', 'WAITING_CUSTOMER');
    expect(db.threads[0].status).toBe('WAITING_CUSTOMER');
    expect((db.threads[0].lastMessageAt as Date).getTime()).toBeGreaterThan(Date.parse('2020-01-01T00:00:00.000Z'));
    expect(db.messages).toHaveLength(0);
  });

  it('records the staff reply and first assignment in the same thread transaction', async () => {
    const db = fakeDb();
    db.threads.push({ id: 't1', customerId: 'cust-1', kind: 'SUPPORT', status: 'OPEN', assignedToId: null });
    const svc = service(db);
    (svc as unknown as { notifyReply: () => Promise<void> }).notifyReply = async () => undefined;
    (svc as unknown as { getAny: () => Promise<null> }).getAny = async () => null;
    await svc.reply({ id: 'staff-1', permissions: new Set(['support.handle']) } as unknown as AuthUser, 't1', { body: 'We are checking this.' });
    expect(db.threads[0].assignedToId).toBe('staff-1');
    expect(db.threads[0].status).toBe('WAITING_CUSTOMER');
    expect(db.messages).toHaveLength(1);
    expect(db.messages[0]).toMatchObject({ threadId: 't1', author: 'STAFF', authorId: 'staff-1', body: 'We are checking this.' });
  });

  it('does not let customers close an order chat', async () => {
    const db = fakeDb();
    db.threads.push({ id: 't1', customerId: 'cust-1', kind: 'ORDER', status: 'OPEN' });
    await expect(service(db).resolve(customer, 't1')).rejects.toThrow('cannot be closed');
  });

  it('slows down someone sending a flood of messages', async () => {
    const db = fakeDb();
    db.threads.push({ id: 't1', customerId: 'cust-1', kind: 'SUPPORT', status: 'OPEN' });
    const svc = service(db);
    for (let i = 0; i < 20; i++) await svc.send(customer, 't1', { body: `message ${i}` });
    await expect(svc.send(customer, 't1', { body: 'one too many' })).rejects.toThrow('very quickly');
  });
});
