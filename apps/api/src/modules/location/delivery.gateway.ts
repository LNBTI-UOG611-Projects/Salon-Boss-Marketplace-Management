import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import type { Subscription } from 'rxjs';
import {
  DELIVERY_CLIENT_EVENTS,
  DELIVERY_EVENTS,
  DELIVERY_SOCKET_NAMESPACE,
  deliveryRoom,
} from '@bossone/shared';
import { extractBearer } from '../../auth/auth.guard';
import type { AuthUser } from '../../auth/auth-user';
import { SupabaseJwtService } from '../../auth/supabase-jwt.service';
import { UsersService } from '../../auth/users.service';
import { loadEnv } from '../../config/env';
import { DeliveryEventsService } from './delivery-events.service';
import { DeliveryTrackingService } from './delivery-tracking.service';

/** Per-connection subscribe budget, so one socket cannot probe every order id. */
const MAX_ROOMS_PER_SOCKET = 10;
const SUBSCRIBE_LIMIT = { limit: 30, windowMs: 60_000 };

/** Socket.IO CORS check. Reads the configured origins when a browser actually connects. */
function allowedOrigin(origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void): void {
  // Non-browser clients (the Expo apps) send no Origin header; they are authorized
  // by the handshake token instead, which handleConnection always verifies.
  if (!origin) return callback(null, true);
  callback(null, loadEnv().CORS_ORIGINS.includes(origin));
}

interface TrackedSocket extends Socket {
  /**
   * `authenticating` is the handshake check still in flight. socket.io reports the
   * connection to the client before the async handleConnection finishes, so a client
   * that subscribes on 'connect' (as the apps do) would otherwise be refused as not signed in.
   */
  data: { user?: AuthUser; subscribes?: number[]; authenticating?: Promise<void>; expiresAt?: number; expiryTimer?: ReturnType<typeof setTimeout> };
}

/**
 * Delivery tracking over Socket.IO, on its own namespace.
 *
 * This is the project's first real-time surface; it runs inside the same NestJS
 * process and the same HTTP server as the REST API - there is no second
 * real-time server. New real-time features belong on their own namespace here.
 *
 * Security:
 *  - the connection is rejected unless the handshake carries a valid Supabase
 *    access token (the same verification the HTTP AuthGuard uses);
 *  - roles come from our database, never from the token or the client;
 *  - joining a delivery room runs the same authorization check as the REST read,
 *    so a customer can only watch their own delivery and a deliverer only the
 *    consignment assigned to them;
 *  - every broadcast is addressed to one delivery room. Nothing is ever emitted
 *    to the namespace as a whole, so no coordinate reaches an unauthorized socket;
 *  - when a delivery becomes terminal the room is emptied, which revokes access
 *    without waiting for the clients to disconnect.
 */
@WebSocketGateway({
  namespace: DELIVERY_SOCKET_NAMESPACE,
  // Checked per handshake, not at import time: the decorator runs while the module
  // graph is still loading, before main.ts has read .env. Same allow-list as HTTP.
  cors: { origin: allowedOrigin, credentials: true },
})
export class DeliveryGateway implements OnGatewayConnection, OnGatewayDisconnect, OnModuleInit, OnModuleDestroy {
  @WebSocketServer()
  private server!: Server;

  private subscription?: Subscription;

  constructor(
    private readonly jwt: SupabaseJwtService,
    private readonly users: UsersService,
    private readonly tracking: DeliveryTrackingService,
    private readonly events: DeliveryEventsService,
  ) {}

  onModuleInit(): void {
    this.subscription = this.events.stream.subscribe((event) => {
      const room = deliveryRoom(event.payload.orderId);
      switch (event.type) {
        case 'locationUpdated':
          // Only sockets the server itself put in this room receive this.
          this.server?.to(room).emit(DELIVERY_EVENTS.locationUpdated, event.payload);
          break;
        case 'trackingStarted':
          this.server?.to(room).emit(DELIVERY_EVENTS.trackingStarted, event.payload);
          break;
        case 'trackingStopped':
          this.server?.to(room).emit(DELIVERY_EVENTS.trackingStopped, event.payload);
          // Access ends with the delivery: clear the room rather than trusting clients to leave.
          void this.server?.in(room).socketsLeave(room);
          break;
      }
    });
  }

  onModuleDestroy(): void {
    this.subscription?.unsubscribe();
  }

  async handleConnection(socket: TrackedSocket): Promise<void> {
    const token =
      extractBearer(socket.handshake.headers?.authorization) ??
      asString(socket.handshake.auth?.token) ??
      null;
    if (!token) {
      socket.disconnect(true);
      return;
    }
    const check = (async () => {
      try {
        const claims = await this.jwt.verify(token);
        const expiresAt = (claims.exp ?? 0) * 1000;
        if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) throw new Error('Expired socket session');
        const user = await this.users.resolve(claims);
        if (socket.disconnected || expiresAt <= Date.now()) {
          socket.disconnect(true);
          return;
        }
        socket.data.user = user;
        socket.data.subscribes = [];
        socket.data.expiresAt = expiresAt;
        socket.data.expiryTimer = setTimeout(() => {
          delete socket.data.user;
          socket.disconnect(true);
        }, Math.min(expiresAt - Date.now(), 2_147_483_647));
        socket.data.expiryTimer.unref?.();
      } catch {
        // No detail is sent back: an unauthenticated socket learns nothing.
        socket.disconnect(true);
      }
    })();
    socket.data.authenticating = check;
    await check;
  }

  handleDisconnect(socket: TrackedSocket): void {
    if (socket.data.expiryTimer) clearTimeout(socket.data.expiryTimer);
    delete socket.data.user;
    delete socket.data.expiryTimer;
  }

  /** Join one delivery's room, after the same authorization check the REST read uses. */
  @SubscribeMessage(DELIVERY_CLIENT_EVENTS.subscribe)
  async subscribe(
    @ConnectedSocket() socket: TrackedSocket,
    @MessageBody() body: unknown,
  ): Promise<{ ok: boolean; error?: string }> {
    // A subscribe sent straight after 'connect' can arrive while the handshake check runs.
    if (!socket.data.user && socket.data.authenticating) await socket.data.authenticating;
    const user = socket.data.user;
    if (!user || (socket.data.expiresAt !== undefined && socket.data.expiresAt <= Date.now())) return { ok: false, error: 'Not signed in' };

    const orderId = asString((body as { orderId?: unknown } | null)?.orderId);
    if (!orderId || !isUuid(orderId)) return { ok: false, error: 'A delivery was not specified' };

    if (!this.allowSubscribe(socket)) return { ok: false, error: 'Too many requests' };
    if ((socket.rooms?.size ?? 0) > MAX_ROOMS_PER_SOCKET) {
      return { ok: false, error: 'Too many deliveries followed at once' };
    }

    try {
      await this.tracking.assertMayViewOrder(user, orderId);
    } catch {
      // Same answer for "not yours" and "does not exist".
      return { ok: false, error: 'You cannot follow this delivery' };
    }

    const current = await this.tracking.tracking(user, orderId);
    if (!current.live) {
      // Nothing to follow and nothing to leak: no room is joined.
      return { ok: false, error: current.stoppedReason ?? 'This delivery is not being tracked' };
    }
    if (socket.disconnected || socket.data.user !== user || (socket.data.expiresAt !== undefined && socket.data.expiresAt <= Date.now())) {
      return { ok: false, error: 'Not signed in' };
    }
    await socket.join(deliveryRoom(orderId));
    socket.emit(DELIVERY_EVENTS.trackingStarted, {
      orderId,
      updateIntervalSeconds: current.updateIntervalSeconds,
    });
    if (current.position) {
      socket.emit(DELIVERY_EVENTS.locationUpdated, { orderId, position: current.position });
    }
    return { ok: true };
  }

  @SubscribeMessage(DELIVERY_CLIENT_EVENTS.unsubscribe)
  async unsubscribe(
    @ConnectedSocket() socket: TrackedSocket,
    @MessageBody() body: unknown,
  ): Promise<{ ok: boolean }> {
    const orderId = asString((body as { orderId?: unknown } | null)?.orderId);
    if (orderId && isUuid(orderId)) await socket.leave(deliveryRoom(orderId));
    return { ok: true };
  }

  /** Sliding window per socket, mirroring the HTTP rate limiter's intent. */
  private allowSubscribe(socket: TrackedSocket): boolean {
    const now = Date.now();
    const hits = (socket.data.subscribes ?? []).filter((t) => t > now - SUBSCRIBE_LIMIT.windowMs);
    if (hits.length >= SUBSCRIBE_LIMIT.limit) {
      socket.data.subscribes = hits;
      return false;
    }
    hits.push(now);
    socket.data.subscribes = hits;
    return true;
  }
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isUuid(value: string): boolean {
  return UUID.test(value);
}
