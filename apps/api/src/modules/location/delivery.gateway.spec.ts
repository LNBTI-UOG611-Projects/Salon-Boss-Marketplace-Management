import { ForbiddenException } from '@nestjs/common';
import { DELIVERY_EVENTS, deliveryRoom } from '@bossone/shared';
import type { AuthUser } from '../../auth/auth-user';
import { DeliveryEventsService } from './delivery-events.service';
import { DeliveryGateway } from './delivery.gateway';

const ORDER = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';

const customer = { id: 'cust1', permissions: new Set(['account.self']) } as unknown as AuthUser;

/** A socket that records what it joined and emitted, with no network involved. */
function makeSocket(user?: AuthUser, token?: string) {
  const joined: string[] = [];
  const left: string[] = [];
  const emitted: { event: string; payload: unknown }[] = [];
  let connected = true;
  return {
    socket: {
      handshake: { headers: token ? { authorization: `Bearer ${token}` } : {}, auth: {} },
      rooms: new Set<string>(),
      data: user ? { user, subscribes: [] as number[] } : ({} as any),
      join: async (room: string) => void joined.push(room),
      leave: async (room: string) => void left.push(room),
      emit: (event: string, payload: unknown) => void emitted.push({ event, payload }),
      disconnect: () => {
        connected = false;
      },
    } as never,
    joined,
    left,
    emitted,
    isConnected: () => connected,
  };
}

/**
 * Tracking stand-in. `assertMayViewOrder` is the real authorization seam the gateway
 * delegates to, so these tests prove the gateway cannot be talked past it.
 */
function makeTracking(allowed: string[], live = true) {
  return {
    assertMayViewOrder: async (_u: AuthUser, orderId: string) => {
      if (!allowed.includes(orderId)) throw new ForbiddenException('nope');
    },
    tracking: async (_u: AuthUser, orderId: string) => ({
      orderId,
      state: live ? 'ACTIVE' : 'COMPLETED',
      live,
      destination: null,
      position: live ? { latitude: 6.9, longitude: 79.8, accuracyM: null, headingDeg: null, speedMps: null, at: '2026-11-25T02:30:00.000Z' } : null,
      updateIntervalSeconds: 12,
      stoppedReason: live ? null : 'Delivery completed',
    }),
  } as never;
}

function makeGateway(tracking: never, events = new DeliveryEventsService()) {
  const jwt = { verify: async (t: string) => (t === 'good' ? { sub: 'auth-1', exp: Math.floor(Date.now() / 1000) + 60 } : Promise.reject(new Error('bad'))) } as never;
  const users = { resolve: async () => customer } as never;
  const gateway = new DeliveryGateway(jwt, users, tracking, events);
  const rooms: { room: string; event: string; payload: unknown }[] = [];
  const emptied: string[] = [];
  (gateway as unknown as { server: unknown }).server = {
    to: (room: string) => ({ emit: (event: string, payload: unknown) => rooms.push({ room, event, payload }) }),
    in: (room: string) => ({ socketsLeave: async () => void emptied.push(room) }),
  };
  return { gateway, events, rooms, emptied };
}

describe('DeliveryGateway - connection', () => {
  it('drops a socket with no token', async () => {
    const { gateway } = makeGateway(makeTracking([ORDER]));
    const s = makeSocket();
    await gateway.handleConnection(s.socket);
    expect(s.isConnected()).toBe(false);
  });

  it('drops a socket whose token does not verify', async () => {
    const { gateway } = makeGateway(makeTracking([ORDER]));
    const s = makeSocket(undefined, 'forged');
    await gateway.handleConnection(s.socket);
    expect(s.isConnected()).toBe(false);
    expect((s.socket as any).data.user).toBeUndefined();
  });

  it('attaches the database-resolved user for a valid token', async () => {
    const { gateway } = makeGateway(makeTracking([ORDER]));
    const s = makeSocket(undefined, 'good');
    await gateway.handleConnection(s.socket);
    expect(s.isConnected()).toBe(true);
    expect((s.socket as any).data.user.id).toBe('cust1');
  });

  it('disconnects and clears the authenticated user when the token expires', async () => {
    jest.useFakeTimers();
    try {
      const { gateway } = makeGateway(makeTracking([ORDER]));
      const s = makeSocket(undefined, 'good');
      await gateway.handleConnection(s.socket);
      expect(s.isConnected()).toBe(true);
      jest.advanceTimersByTime(60_000);
      expect(s.isConnected()).toBe(false);
      expect(await gateway.subscribe(s.socket, { orderId: ORDER })).toEqual({ ok: false, error: 'Not signed in' });
      gateway.handleDisconnect(s.socket);
    } finally {
      jest.useRealTimers();
    }
  });

  it('lets a subscribe sent on connect wait for the handshake check instead of refusing it', async () => {
    const { gateway } = makeGateway(makeTracking([ORDER]));
    const s = makeSocket(undefined, 'good');
    // socket.io tells the client it is connected before handleConnection resolves.
    const connecting = gateway.handleConnection(s.socket);
    const res = await gateway.subscribe(s.socket, { orderId: ORDER });
    await connecting;
    expect(res.ok).toBe(true);
    expect(s.joined).toHaveLength(1);
  });

  it('still refuses a subscribe that raced a forged token', async () => {
    const { gateway } = makeGateway(makeTracking([ORDER]));
    const s = makeSocket(undefined, 'forged');
    const connecting = gateway.handleConnection(s.socket);
    expect(await gateway.subscribe(s.socket, { orderId: ORDER })).toEqual({ ok: false, error: 'Not signed in' });
    await connecting;
    expect(s.joined).toEqual([]);
  });
});

describe('DeliveryGateway - room authorization', () => {
  it('refuses to join a room for a delivery the caller may not see', async () => {
    const { gateway } = makeGateway(makeTracking([ORDER]));
    const s = makeSocket(customer);
    const res = await gateway.subscribe(s.socket, { orderId: OTHER });
    expect(res.ok).toBe(false);
    expect(s.joined).toEqual([]);
  });

  it('gives the same answer for "not yours" and "does not exist"', async () => {
    const { gateway } = makeGateway(makeTracking([]));
    const s = makeSocket(customer);
    const a = await gateway.subscribe(s.socket, { orderId: ORDER });
    const b = await gateway.subscribe(s.socket, { orderId: OTHER });
    expect(a).toEqual(b);
    expect(s.joined).toEqual([]);
  });

  it('refuses an unauthenticated socket', async () => {
    const { gateway } = makeGateway(makeTracking([ORDER]));
    const s = makeSocket();
    expect(await gateway.subscribe(s.socket, { orderId: ORDER })).toEqual({ ok: false, error: 'Not signed in' });
    expect(s.joined).toEqual([]);
  });

  it('refuses a malformed or missing order id without touching the database', async () => {
    const { gateway } = makeGateway(makeTracking([ORDER]));
    const s = makeSocket(customer);
    expect((await gateway.subscribe(s.socket, { orderId: 'not-a-uuid' })).ok).toBe(false);
    expect((await gateway.subscribe(s.socket, {})).ok).toBe(false);
    expect((await gateway.subscribe(s.socket, null)).ok).toBe(false);
    expect(s.joined).toEqual([]);
  });

  it('joins the authorized room and replays the current position', async () => {
    const { gateway } = makeGateway(makeTracking([ORDER]));
    const s = makeSocket(customer);
    expect(await gateway.subscribe(s.socket, { orderId: ORDER })).toEqual({ ok: true });
    expect(s.joined).toEqual([deliveryRoom(ORDER)]);
    expect(s.emitted.map((e) => e.event)).toEqual([
      DELIVERY_EVENTS.trackingStarted,
      DELIVERY_EVENTS.locationUpdated,
    ]);
  });

  it('does not join a room for a delivery that is no longer live', async () => {
    const { gateway } = makeGateway(makeTracking([ORDER], false));
    const s = makeSocket(customer);
    const res = await gateway.subscribe(s.socket, { orderId: ORDER });
    expect(res.ok).toBe(false);
    expect(s.joined).toEqual([]);
    expect(s.emitted).toEqual([]);
  });

  it('rate limits subscribe attempts so one socket cannot probe order ids', async () => {
    const { gateway } = makeGateway(makeTracking([]));
    const s = makeSocket(customer);
    const errors = new Set<string | undefined>();
    for (let i = 0; i < 40; i++) {
      errors.add((await gateway.subscribe(s.socket, { orderId: ORDER })).error);
    }
    expect([...errors]).toContain('Too many requests');
  });
});

describe('DeliveryGateway - broadcasting', () => {
  it('addresses every event to one delivery room, never the whole namespace', () => {
    const { gateway, events, rooms } = makeGateway(makeTracking([ORDER]));
    gateway.onModuleInit();
    events.emit({
      type: 'locationUpdated',
      payload: { orderId: ORDER, position: { latitude: 6.9, longitude: 79.8, accuracyM: null, headingDeg: null, speedMps: null, at: 'x' } },
    });
    expect(rooms).toHaveLength(1);
    expect(rooms[0].room).toBe(deliveryRoom(ORDER));
    expect(rooms[0].event).toBe(DELIVERY_EVENTS.locationUpdated);
    gateway.onModuleDestroy();
  });

  it('empties the room when tracking stops, so access ends with the delivery', () => {
    const { gateway, events, emptied } = makeGateway(makeTracking([ORDER]));
    gateway.onModuleInit();
    events.emit({ type: 'trackingStopped', payload: { orderId: ORDER, state: 'COMPLETED', reason: 'Delivered' } });
    expect(emptied).toEqual([deliveryRoom(ORDER)]);
    gateway.onModuleDestroy();
  });

  it('stops listening once the module is destroyed', () => {
    const { gateway, events, rooms } = makeGateway(makeTracking([ORDER]));
    gateway.onModuleInit();
    gateway.onModuleDestroy();
    events.emit({ type: 'trackingStarted', payload: { orderId: ORDER, updateIntervalSeconds: 12 } });
    expect(rooms).toEqual([]);
  });
});
