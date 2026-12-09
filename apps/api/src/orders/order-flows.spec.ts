import type { AuthUser } from '../auth/auth-user';
import { OrdersService } from './orders.service';

/**
 * Service-level checks for the production rules, with an in-memory stand-in for the database:
 * - cash on delivery stays PENDING after collection until the Accountant confirms handover;
 * - customers ask to cancel, the Accountant decides, and approval releases the reserved stock.
 */
process.env.DATABASE_URL ??= 'postgresql://test';
process.env.SUPABASE_URL ??= 'http://localhost:54321';

const dec = (n: number) => ({ toFixed: (d: number) => n.toFixed(d), valueOf: () => n, toString: () => String(n) });

function world() {
  const order: Record<string, any> = {
    id: 'o1',
    number: 7,
    userId: 'u1',
    status: 'OUT_FOR_DELIVERY',
    paymentMethod: 'CASH_ON_DELIVERY',
    paymentStatus: 'PENDING',
    paymentRef: null,
    paidAt: null,
    subtotal: dec(9250),
    discount: dec(0),
    discountLabel: null,
    deliveryFee: dec(750),
    total: dec(10000),
    codCollected: dec(0),
    itemCount: 1,
    unitCount: 4,
    placedAt: new Date('2026-11-01T00:00:00Z'),
    arrivedAt: new Date(),
    deliveredAt: null,
    cancelledAt: null,
    cancelReason: null,
    shipLabel: 'Main',
    shipName: 'A',
    shipPhone: '1',
    shipLine1: 'x',
    shipLine2: null,
    shipCity: 'Kandy',
    shipDistrict: 'Kandy',
    shipProvince: 'Central',
    shipPostal: null,
    notes: null,
    items: [{ id: 'i1', variantId: 'v1', productId: 'p1', sku: 'S', productName: 'Mask', brandName: null, variantName: '500ml', packLabel: null, unitsPerPack: null, imagePath: null, quantity: 4, unitPrice: dec(2312.5), lineTotal: dec(9250) }],
    events: [],
    cancellationRequests: [] as any[],
  };
  const variant = { id: 'v1', availableQty: 10 };
  const requests: any[] = [];
  const collections: any[] = [];
  const notices: { kind: string; params: any }[] = [];
  const awarded: string[] = [];
  const dispatched: string[] = [];

  const db: any = {
    order: {
      findUnique: async () => ({ ...order }),
      findFirst: async () => ({ ...order }),
      findUniqueOrThrow: async () => ({ ...order, cancellationRequests: requests.slice(-1) }),
      updateMany: async ({ where, data }: any) => {
        if (where.status && where.status !== order.status) return { count: 0 };
        if (where.codCollected !== undefined && Number(where.codCollected) !== Number(order.codCollected)) return { count: 0 };
        for (const [k, v] of Object.entries(data)) order[k] = typeof v === 'number' ? dec(v) : v;
        return { count: 1 };
      },
    },
    codCollection: { create: async ({ data }: any) => collections.push(data) },
    deliveryInspection: { findUnique: async () => null },
    productVariant: { update: async ({ data }: any) => (variant.availableQty += data.availableQty.increment) },
    orderEvent: { create: async () => undefined },
    cancellationRequest: {
      create: async ({ data }: any) => {
        const row = { id: 'r' + (requests.length + 1), status: 'PENDING', createdAt: new Date(), decidedAt: null, decisionNote: null, ...data };
        requests.push(row);
        return row;
      },
      findUnique: async ({ where }: any) => {
        const r = requests.find((x) => x.id === where.id);
        return r ? { ...r, order: { ...order } } : null;
      },
      findUniqueOrThrow: async ({ where }: any) => requests.find((x) => x.id === where.id),
      updateMany: async ({ where, data }: any) => {
        const rows = requests.filter((r) => (!where.id || r.id === where.id) && (!where.orderId || r.orderId === where.orderId) && (!where.status || r.status === where.status));
        rows.forEach((r) => Object.assign(r, data));
        return { count: rows.length };
      },
    },
  };
  db.$transaction = async (fn: (tx: unknown) => unknown) => fn(db);
  const trackingStops: string[] = [];
  // findFirst used by requestCancel includes the pending requests.
  db.order.findFirst = async () => ({ ...order, cancellationRequests: requests.filter((r) => r.status === 'PENDING') });

  const service = new OrdersService(
    db,
    { publicUrl: () => '' } as never,
    { record: async () => undefined } as never,
    { get: async () => ({ deliveryFee: 750, freeDeliveryFrom: 50000, codMaxTotal: 100000 }) } as never,
    { orderStatusChanged: async () => undefined } as never,
    { notify: async (_u: string, kind: string, params: any) => notices.push({ kind, params }) } as never,
    { awardForOrder: async (id: string) => awarded.push(id), discountFor: async () => null } as never,
    { forOrder: async () => null } as never,
    { recordDispatch: async (_tx: unknown, id: string) => dispatched.push(id) } as never,
    // Location: tracking is ended when an order becomes terminal.
    { syncFromOrderStatus: async (id: string, status: string) => trackingStops.push(`${id}:${status}`) } as never,
    { isEmailConfirmed: async () => true } as never,
  );
  return { service, db, order, variant, requests, collections, notices, awarded, dispatched, trackingStops };
}

const deliverer = {
  id: 'd1',
  roles: ['DELIVERER'],
  permissions: new Set(['orders.read', 'delivery.update', 'delivery.read_assigned']),
} as unknown as AuthUser;
const accountant = {
  id: 'a1',
  roles: ['ACCOUNTANT'],
  permissions: new Set(['orders.read', 'cancellations.decide']),
} as unknown as AuthUser;
const customer = { id: 'u1', roles: [], permissions: new Set(['account.self']) } as unknown as AuthUser;

describe('cash on delivery collection', () => {
  // BOSSONE settles COD in one movement: the full total, or nothing. A short
  // collection is a delivery exception, not a part payment.
  it('refuses a short collection and records nothing', async () => {
    const w = world();
    await expect(w.service.collectCod(deliverer, 'o1', 4000)).rejects.toThrow('full amount due');
    expect(w.order.paymentStatus).toBe('PENDING');
    expect(Number(w.order.codCollected)).toBe(0);
    expect(w.collections).toHaveLength(0);
    expect(w.notices).toHaveLength(0);
    expect(w.awarded).toHaveLength(0);
  });

  it('keeps COD pending after the full amount is collected until Accountant reconciliation', async () => {
    const w = world();
    const dto = await w.service.collectCod(deliverer, 'o1', 10000);
    expect(w.order.paymentStatus).toBe('PENDING');
    expect(dto.codCollected).toBe('10000.00');
    expect(dto.codDue).toBe('0.00');
    expect(w.collections).toHaveLength(1);
    expect(w.notices).toHaveLength(0);
    expect(w.awarded).toHaveLength(0);
  });

  it('refuses a second collection once the order is paid', async () => {
    const w = world();
    await w.service.collectCod(deliverer, 'o1', 10000);
    await expect(w.service.collectCod(deliverer, 'o1', 10000)).rejects.toThrow('awaiting Accountant handover');
    expect(w.collections).toHaveLength(1);
  });

  it('refuses an overpayment, and refuses online orders', async () => {
    const w = world();
    await expect(w.service.collectCod(deliverer, 'o1', 10000.01)).rejects.toThrow('full amount due');
    w.order.paymentMethod = 'ONLINE_CARD';
    await expect(w.service.collectCod(deliverer, 'o1', 100)).rejects.toThrow('not cash on delivery');
  });

  // An order carrying a part-collection from before this rule settles on its remainder.
  it('accepts the outstanding remainder on a legacy part-collected order', async () => {
    const w = world();
    w.order.codCollected = dec(4000);
    await expect(w.service.collectCod(deliverer, 'o1', 10000)).rejects.toThrow('full amount due');
    await w.service.collectCod(deliverer, 'o1', 6000);
    expect(w.order.paymentStatus).toBe('PENDING');
    expect(w.notices).toHaveLength(0);
  });
});

describe('deliverer order scoping', () => {
  it('does not allow a Deliverer to complete a handover before arrival', async () => {
    const w = world();
    w.order.arrivedAt = null;
    await expect(w.service.advance(deliverer, 'o1', 'DELIVERED')).rejects.toThrow('arrived before completing');
    expect(w.order.status).toBe('OUT_FOR_DELIVERY');
  });

  // DeliveryAssignment is the authorization record: a Deliverer reads only their
  // own consignments, every other staff role reads all of them.
  it('filters a deliverer list and detail read by assignment', async () => {
    const w = world();
    const wheres: any[] = [];
    w.db.order.findMany = async ({ where }: any) => {
      wheres.push(where);
      return [];
    };
    w.db.order.count = async () => 0;
    await w.service.listAll(deliverer, {} as any);
    expect(wheres[0]).toMatchObject({ deliveryAssignment: { delivererId: 'd1' } });

    const seen: any[] = [];
    w.db.order.findFirst = async ({ where }: any) => {
      seen.push(where);
      return null;
    };
    await expect(w.service.getAny(deliverer, 'o1')).rejects.toThrow('Order not found');
    expect(seen[0]).toMatchObject({ id: 'o1', deliveryAssignment: { delivererId: 'd1' } });
  });

  it('does not filter for a role that reads every order', async () => {
    const w = world();
    const wheres: any[] = [];
    w.db.order.findMany = async ({ where }: any) => {
      wheres.push(where);
      return [];
    };
    w.db.order.count = async () => 0;
    await w.service.listAll(accountant, {} as any);
    expect(wheres[0].deliveryAssignment).toBeUndefined();
  });

  it('refuses a delivery action on an order that is not assigned to this deliverer', async () => {
    const w = world();
    w.db.order.findFirst = async () => null;
    await expect(w.service.collectCod(deliverer, 'o1', 10000)).rejects.toThrow('Order not found');
    expect(w.collections).toHaveLength(0);
  });
});

describe('cancellation requests', () => {
  it('never cancels or releases stock when the customer asks', async () => {
    const w = world();
    w.order.status = 'PICKED';
    await w.service.requestCancel(customer, 'o1', 'Ordered the wrong size');
    expect(w.order.status).toBe('PICKED');
    expect(w.variant.availableQty).toBe(10);
    expect(w.requests[0].status).toBe('PENDING');
    await expect(w.service.requestCancel(customer, 'o1', 'Again please')).rejects.toThrow('already waiting');
  });

  it('releases the reserved stock when the Accountant approves', async () => {
    const w = world();
    w.order.status = 'PLACED';
    await w.service.requestCancel(customer, 'o1', 'Ordered the wrong size');
    const decided = await w.service.decideCancellation(accountant, 'r1', true, 'Approved');
    expect(decided.status).toBe('APPROVED');
    expect(w.order.status).toBe('CANCELLED');
    expect(w.variant.availableQty).toBe(14);
    expect(w.notices.at(-1)?.kind).toBe('CANCEL_APPROVED');
  });

  it('keeps the order and stock when the request is rejected', async () => {
    const w = world();
    w.order.status = 'PLACED';
    await w.service.requestCancel(customer, 'o1', 'Ordered the wrong size');
    const decided = await w.service.decideCancellation(accountant, 'r1', false, 'Already packed');
    expect(decided.status).toBe('REJECTED');
    expect(w.order.status).toBe('PLACED');
    expect(w.variant.availableQty).toBe(10);
    await expect(w.service.decideCancellation(accountant, 'r1', true)).rejects.toThrow('already been decided');
  });

  it('does not accept requests once the order has left for delivery', async () => {
    const w = world();
    await expect(w.service.requestCancel(customer, 'o1', 'Too late?')).rejects.toThrow('left for delivery');
  });
});
