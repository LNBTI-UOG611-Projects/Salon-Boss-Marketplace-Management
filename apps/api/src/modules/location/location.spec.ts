import { BadRequestException, ForbiddenException, ServiceUnavailableException } from '@nestjs/common';
import {
  coordinatePairProblem,
  distanceMetres,
  isTerminalTrackingState,
  roundCoordinate,
  type OrderStatus,
} from '@bossone/shared';
import type { AuthUser } from '../../auth/auth-user';
import { BranchLocationService } from './branch-location.service';
import { DeliveryEventsService, type DeliveryEvent } from './delivery-events.service';
import { DeliveryTrackingService } from './delivery-tracking.service';
import { LocationConfigService } from './location-config.service';
import { LocationService } from './location.service';
import { MapProviderRegistry } from './providers/map-provider.registry';

/* ---------------- Helpers ---------------- */

const user = (id: string, permissions: string[] = []): AuthUser =>
  ({ id, permissions: new Set(permissions) }) as unknown as AuthUser;

const audit = { record: async () => undefined } as never;

function iso(offsetSeconds = 0): string {
  return new Date(Date.now() + offsetSeconds * 1000).toISOString();
}

/**
 * Minimal in-memory stand-in for the parts of PrismaService these services touch.
 * Mirrors the approach in src/orders/order-flows.spec.ts.
 */
function makeDb(opts: {
  order?: Partial<{ id: string; userId: string; status: OrderStatus; number: number; placedAt: Date; shipLatitude: unknown; shipLongitude: unknown }>;
  assignment?: Partial<{ id: string; orderId: string; delivererId: string; state: string }> | null;
  location?: Record<string, unknown> | null;
  deliverers?: string[];
}) {
  const order = {
    id: 'o1',
    userId: 'cust1',
    status: 'OUT_FOR_DELIVERY' as OrderStatus,
    number: 125,
    placedAt: new Date('2026-11-20T04:00:00Z'),
    shipLatitude: 6.914712,
    shipLongitude: 79.861243,
    ...opts.order,
  };
  let assignment =
    opts.assignment === null
      ? null
      : {
          id: 'a1',
          orderId: order.id,
          delivererId: 'dlv1',
          assignedById: 'svc1',
          state: 'ACTIVE',
          assignedAt: new Date('2026-11-25T02:00:00Z'),
          trackingStartedAt: new Date('2026-11-25T02:05:00Z'),
          trackingStoppedAt: null,
          stoppedReason: null,
          ...opts.assignment,
        };
  let location: Record<string, unknown> | null = opts.location ?? null;
  const deliverers = opts.deliverers ?? ['dlv1'];
  const salons: Record<string, Record<string, unknown>> = {
    s1: { id: 's1', ownerId: 'cust1', tradeName: 'Ward Place', branchTag: 'Main', latitude: null, longitude: null, locationSource: null, locationVerifiedAt: null },
  };
  const deleted: string[] = [];

  const db: Record<string, unknown> = {
    order: {
      findUnique: async () => ({ ...order }),
    },
    user: {
      findFirst: async ({ where }: any) =>
        deliverers.includes(where.id) ? { id: where.id, fullName: 'Ravi P' } : null,
    },
    salon: {
      findUnique: async ({ where }: any) => salons[where.id] ?? null,
      findFirst: async ({ where }: any) => {
        const s = salons[where.id];
        return s && (!where.ownerId || s.ownerId === where.ownerId) ? { ...s } : null;
      },
      update: async ({ where, data }: any) => Object.assign(salons[where.id], data),
    },
    deliveryAssignment: {
      findUnique: async () =>
        assignment ? { ...assignment, order: { ...order }, location, deliverer: { fullName: 'Ravi P' } } : null,
      update: async ({ data }: any) => {
        assignment = { ...(assignment as any), ...data };
        return { ...(assignment as any), order: { ...order }, location, deliverer: { fullName: 'Ravi P' } };
      },
      upsert: async ({ create, update }: any) => {
        assignment = assignment ? { ...assignment, ...update } : { id: 'a1', ...create };
        return { ...(assignment as any), order: { ...order }, location, deliverer: { fullName: 'Ravi P' } };
      },
    },
    deliveryLocation: {
      upsert: async ({ create, update }: any) => {
        location = location
          ? { ...location, ...update, receivedAt: new Date(), updateCount: 2 }
          : { ...create, receivedAt: new Date() };
        return location;
      },
      deleteMany: async ({ where }: any) => {
        deleted.push(where.assignmentId);
        location = null;
        return { count: 1 };
      },
    },
  };
  (db as any).$transaction = async (fn: (tx: unknown) => unknown) => fn(db);
  return { db: db as never, state: () => assignment, position: () => location, deleted, salons };
}

function makeTracking(db: never) {
  const events: DeliveryEvent[] = [];
  const bus = new DeliveryEventsService();
  bus.stream.subscribe((e) => events.push(e));
  const service = new DeliveryTrackingService(db, audit, new LocationConfigService(), bus);
  return { service, events };
}

/* ================= Coordinate validation ================= */

describe('coordinate validation', () => {
  it('accepts no pin at all - a pin is optional at this stage', () => {
    expect(coordinatePairProblem(null, null)).toBeNull();
    expect(coordinatePairProblem(undefined, undefined)).toBeNull();
  });

  it('rejects half a pin', () => {
    expect(coordinatePairProblem(6.9, null)).toMatch(/both/i);
    expect(coordinatePairProblem(null, 79.8)).toMatch(/both/i);
  });

  it('rejects latitude outside -90..90 and longitude outside -180..180', () => {
    expect(coordinatePairProblem(91, 0)).toMatch(/-90 and 90/);
    expect(coordinatePairProblem(-90.1, 0)).toMatch(/-90 and 90/);
    expect(coordinatePairProblem(0, 180.5)).toMatch(/-180 and 180/);
    expect(coordinatePairProblem(0, -181)).toMatch(/-180 and 180/);
  });

  it('accepts the edges and a Sri Lankan pin', () => {
    expect(coordinatePairProblem(-90, -180)).toBeNull();
    expect(coordinatePairProblem(90, 180)).toBeNull();
    expect(coordinatePairProblem(6.914712, 79.861243)).toBeNull();
  });

  it('rounds to the stored precision of 6 decimals', () => {
    expect(roundCoordinate(6.9147123456)).toBe(6.914712);
  });

  it('measures distance well enough for a movement threshold', () => {
    const metres = distanceMetres({ latitude: 6.9147, longitude: 79.8612 }, { latitude: 6.9147, longitude: 79.8622 });
    expect(metres).toBeGreaterThan(100);
    expect(metres).toBeLessThan(120);
  });
});

/* ================= Salon branch coordinate authorization ================= */

describe('salon branch coordinates', () => {
  it('lets the owner set their own branch pin, unverified', async () => {
    const { db, salons } = makeDb({});
    const service = new BranchLocationService(db, audit);
    const view = await service.setOwn(user('cust1'), 's1', { latitude: 6.914712, longitude: 79.861243 });
    expect(view.coordinates).toEqual({ latitude: 6.914712, longitude: 79.861243 });
    expect(salons.s1.locationSource).toBe('MANUAL');
    expect(salons.s1.locationVerifiedAt).toBeNull();
  });

  it('never lets one customer touch another customer’s branch', async () => {
    const { db } = makeDb({});
    const service = new BranchLocationService(db, audit);
    await expect(service.setOwn(user('cust2'), 's1', { latitude: 6.9, longitude: 79.8 })).rejects.toThrow(
      /not found/i,
    );
    await expect(service.getOwn(user('cust2'), 's1')).rejects.toThrow(/not found/i);
  });

  it('refuses staff verification without the verification.review permission', async () => {
    const { db } = makeDb({});
    const service = new BranchLocationService(db, audit);
    await expect(
      service.verifyAsStaff(user('svc1', ['orders.read']), 's1', { latitude: 6.9, longitude: 79.8 }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('marks the pin verified when authorized staff confirm it', async () => {
    const { db, salons } = makeDb({});
    const service = new BranchLocationService(db, audit);
    const view = await service.verifyAsStaff(user('svc1', ['verification.review']), 's1', {
      latitude: 6.914712,
      longitude: 79.861243,
    });
    expect(view.locationSource).toBe('STAFF_VERIFIED');
    expect(salons.s1.locationVerifiedAt).toBeInstanceOf(Date);
  });

  it('rejects half a pin and a verification with no coordinates', async () => {
    const { db } = makeDb({});
    const service = new BranchLocationService(db, audit);
    await expect(service.setOwn(user('cust1'), 's1', { latitude: 6.9 })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(service.verifyAsStaff(user('svc1', ['verification.review']), 's1', {})).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});

/* ================= Delivery assignment ================= */

describe('delivery assignment', () => {
  it('refuses to assign without delivery.assign', async () => {
    const { db } = makeDb({ assignment: null });
    const { service } = makeTracking(db);
    await expect(service.assign(user('svc1', ['orders.read']), 'o1', { delivererId: 'dlv1' })).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('refuses a user who does not actually hold the DELIVERER role', async () => {
    const { db } = makeDb({ assignment: null, deliverers: ['dlv1'] });
    const { service } = makeTracking(db);
    await expect(
      service.assign(user('svc1', ['delivery.assign']), 'o1', { delivererId: 'cust1' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('refuses to assign a finished order', async () => {
    const { db } = makeDb({ order: { status: 'DELIVERED' }, assignment: null });
    const { service } = makeTracking(db);
    await expect(
      service.assign(user('svc1', ['delivery.assign']), 'o1', { delivererId: 'dlv1' }),
    ).rejects.toThrow(/already finished/i);
  });

  it('drops the previous rider’s position on a hand-over', async () => {
    const { db, deleted } = makeDb({
      assignment: { delivererId: 'dlv1' },
      location: { latitude: 6.9, longitude: 79.8, receivedAt: new Date() },
      deliverers: ['dlv1', 'dlv2'],
    });
    const { service, events } = makeTracking(db);
    const dto = await service.assign(user('svc1', ['delivery.assign']), 'o1', { delivererId: 'dlv2' });
    expect(dto.delivererId).toBe('dlv2');
    expect(dto.state).toBe('PENDING');
    expect(deleted).toContain('a1');
    expect(events.at(-1)?.type).toBe('trackingStopped');
  });
});

/* ================= GPS update authorization ================= */

describe('GPS updates', () => {
  const fix = { latitude: 6.914712, longitude: 79.861243, recordedAt: iso(-2) };

  it('refuses a deliverer who is not the one assigned', async () => {
    const { db } = makeDb({ assignment: { delivererId: 'dlv1' } });
    const { service } = makeTracking(db);
    await expect(service.recordUpdate(user('dlv9'), 'o1', fix)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('refuses when the order has no assignment at all', async () => {
    const { db } = makeDb({ assignment: null });
    const { service } = makeTracking(db);
    await expect(service.recordUpdate(user('dlv1'), 'o1', fix)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('accepts a fresh fix from the assigned deliverer and broadcasts it', async () => {
    const { db, position } = makeDb({});
    const { service, events } = makeTracking(db);
    const result = await service.recordUpdate(user('dlv1'), 'o1', fix);
    expect(result).toMatchObject({ accepted: true, skipped: null, state: 'ACTIVE' });
    expect(result.updateIntervalSeconds).toBeGreaterThanOrEqual(10);
    expect(result.updateIntervalSeconds).toBeLessThanOrEqual(15);
    expect(position()).not.toBeNull();
    expect(events.at(-1)?.type).toBe('locationUpdated');
  });

  it('skips a stale fix and a future-dated one without writing', async () => {
    const { db, position } = makeDb({});
    const { service } = makeTracking(db);
    expect((await service.recordUpdate(user('dlv1'), 'o1', { ...fix, recordedAt: iso(-3600) })).skipped).toBe('stale');
    expect((await service.recordUpdate(user('dlv1'), 'o1', { ...fix, recordedAt: iso(3600) })).skipped).toBe('stale');
    expect(position()).toBeNull();
  });

  it('skips a wildly inaccurate fix', async () => {
    const { db } = makeDb({});
    const { service } = makeTracking(db);
    expect((await service.recordUpdate(user('dlv1'), 'o1', { ...fix, accuracyM: 5000 })).skipped).toBe('inaccurate');
  });

  it('skips a heartbeat from the same place instead of writing again', async () => {
    const { db } = makeDb({
      location: { latitude: 6.914712, longitude: 79.861243, receivedAt: new Date(), accuracyM: null, headingDeg: null, speedMps: null },
    });
    const { service } = makeTracking(db);
    expect((await service.recordUpdate(user('dlv1'), 'o1', fix)).skipped).toBe('duplicate');
  });

  it('does not collect location while tracking is paused', async () => {
    const { db } = makeDb({ assignment: { state: 'PAUSED' } });
    const { service } = makeTracking(db);
    const result = await service.recordUpdate(user('dlv1'), 'o1', fix);
    expect(result).toMatchObject({ accepted: false, skipped: 'not-tracking' });
  });

  it('does not collect location once the order is delivered', async () => {
    const { db } = makeDb({ order: { status: 'DELIVERED' } });
    const { service } = makeTracking(db);
    expect((await service.recordUpdate(user('dlv1'), 'o1', fix)).skipped).toBe('not-tracking');
  });

  it('rejects an out-of-range coordinate even from the right deliverer', async () => {
    const { db } = makeDb({});
    const { service } = makeTracking(db);
    await expect(
      service.recordUpdate(user('dlv1'), 'o1', { ...fix, latitude: 120 }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

/* ================= Who may watch a delivery ================= */

describe('live location visibility', () => {
  const stored = {
    latitude: 6.914712,
    longitude: 79.861243,
    accuracyM: 12.5,
    headingDeg: 148,
    speedMps: 8,
    receivedAt: new Date('2026-11-25T02:30:00Z'),
  };

  it('serves the position to the order’s own customer', async () => {
    const { db } = makeDb({ location: stored });
    const { service } = makeTracking(db);
    const view = await service.tracking(user('cust1'), 'o1');
    expect(view.live).toBe(true);
    expect(view.position).toMatchObject({ latitude: 6.914712, at: '2026-11-25T02:30:00.000Z' });
    expect(view.destination).toEqual({ latitude: 6.914712, longitude: 79.861243 });
  });

  it('serves it to the assigned deliverer and to oversight staff', async () => {
    const { db } = makeDb({ location: stored });
    const { service } = makeTracking(db);
    await expect(service.tracking(user('dlv1'), 'o1')).resolves.toMatchObject({ live: true });
    await expect(service.tracking(user('svc1', ['delivery.track']), 'o1')).resolves.toMatchObject({ live: true });
  });

  it('refuses another customer and a deliverer who is not assigned', async () => {
    const { db } = makeDb({ location: stored });
    const { service } = makeTracking(db);
    await expect(service.tracking(user('cust2'), 'o1')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.tracking(user('dlv9'), 'o1')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.assertMayViewOrder(user('cust2'), 'o1')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('serves no position for a completed delivery, even to the customer', async () => {
    const { db } = makeDb({ order: { status: 'DELIVERED' }, location: stored });
    const { service } = makeTracking(db);
    const view = await service.tracking(user('cust1'), 'o1');
    expect(view.live).toBe(false);
    expect(view.position).toBeNull();
  });

  it('serves no position when the assignment row was left ACTIVE on a cancelled order', async () => {
    const { db } = makeDb({ order: { status: 'CANCELLED' }, assignment: { state: 'ACTIVE' }, location: stored });
    const { service } = makeTracking(db);
    expect((await service.tracking(user('svc1', ['delivery.track']), 'o1')).position).toBeNull();
  });

  it('refuses the assignment record to staff without delivery.track or delivery.assign', async () => {
    const { db } = makeDb({});
    const { service } = makeTracking(db);
    await expect(service.assignment(user('stock1', ['orders.read']), 'o1')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
});

/* ================= Tracking termination ================= */

describe('tracking termination', () => {
  it('starting is refused once tracking has ended', async () => {
    const { db } = makeDb({ assignment: { state: 'COMPLETED' } });
    const { service } = makeTracking(db);
    await expect(service.startTracking(user('dlv1'), 'o1')).rejects.toThrow(/already ended/i);
  });

  it('starting is refused for an order that is not out for delivery', async () => {
    const { db } = makeDb({ order: { status: 'PLACED' }, assignment: { state: 'PENDING' } });
    const { service } = makeTracking(db);
    await expect(service.startTracking(user('dlv1'), 'o1')).rejects.toThrow(/being delivered/i);
  });

  it('stopping deletes the stored position and broadcasts the stop', async () => {
    const { db, deleted, position } = makeDb({ location: { latitude: 6.9, longitude: 79.8, receivedAt: new Date() } });
    const { service, events } = makeTracking(db);
    const view = await service.stopTracking(user('dlv1'), 'o1', 'Handed over');
    expect(view.state).toBe('COMPLETED');
    expect(view.position).toBeNull();
    expect(deleted).toContain('a1');
    expect(position()).toBeNull();
    expect(events.at(-1)).toMatchObject({ type: 'trackingStopped' });
  });

  it('only the assigned deliverer or dispatch may stop it', async () => {
    const { db } = makeDb({});
    const { service } = makeTracking(db);
    await expect(service.stopTracking(user('cust1'), 'o1')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.stopTracking(user('svc1', ['delivery.assign']), 'o1')).resolves.toMatchObject({
      state: 'COMPLETED',
    });
  });

  it('the orders workflow ends tracking when an order becomes terminal', async () => {
    const { db, state, deleted } = makeDb({ location: { latitude: 6.9, longitude: 79.8, receivedAt: new Date() } });
    const { service, events } = makeTracking(db);
    await service.syncFromOrderStatus('o1', 'DELIVERED');
    expect(state()?.state).toBe('COMPLETED');
    expect(deleted).toContain('a1');
    expect(events.at(-1)).toMatchObject({ type: 'trackingStopped' });
  });

  it('a non-terminal status change does nothing', async () => {
    const { db, state } = makeDb({});
    const { service } = makeTracking(db);
    await service.syncFromOrderStatus('o1', 'OUT_FOR_DELIVERY');
    expect(state()?.state).toBe('ACTIVE');
  });

  it('classifies terminal states', () => {
    expect(isTerminalTrackingState('COMPLETED')).toBe(true);
    expect(isTerminalTrackingState('CANCELLED')).toBe(true);
    expect(isTerminalTrackingState('ACTIVE')).toBe(false);
    expect(isTerminalTrackingState('PAUSED')).toBe(false);
  });
});

/* ================= Manual address fallback (no mapping provider) ================= */

describe('mapping provider', () => {
  const config = new LocationConfigService();
  const registry = new MapProviderRegistry(config, null);
  const service = new LocationService(registry, config);

  it('reports no provider and no capabilities', () => {
    const status = service.providerStatus();
    expect(status.configured).toBe(false);
    expect(status.capabilities).toEqual([]);
    expect(status.clientKey).toBeNull();
  });

  it('never returns a server key', () => {
    expect(Object.keys(service.providerStatus())).not.toContain('serverKey');
  });

  it('refuses every lookup with a message that sends the customer to manual entry', async () => {
    await expect(service.autocomplete({ input: 'Ward Place' })).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(service.geocode({ address: 'Ward Place' })).rejects.toThrow(/by hand/i);
    await expect(service.reverseGeocode({ latitude: 6.9, longitude: 79.8 })).rejects.toThrow(/by hand/i);
    await expect(service.resolvePlace('abc')).rejects.toThrow(/by hand/i);
  });

  it('keeps the GPS interval inside the configured 10-15s band', () => {
    expect(config.gps.updateIntervalSeconds).toBeGreaterThanOrEqual(10);
    expect(config.gps.updateIntervalSeconds).toBeLessThanOrEqual(15);
  });
});
