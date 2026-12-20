import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  coordinatePairProblem,
  distanceMetres,
  isTerminalTrackingState,
  roundCoordinate,
  type Coordinates,
  type DeliveryAssignmentDto,
  type DelivererPositionDto,
  type DeliveryTrackingDto,
  type DeliveryTrackingState,
  type GpsUpdateResultDto,
  type OrderStatus,
  orderNumber,
} from '@bossone/shared';
import type { Prisma } from '@prisma/client';
import { AuditService } from '../../audit/audit.service';
import type { AuthUser } from '../../auth/auth-user';
import { PrismaService } from '../../prisma/prisma.service';
import { toCoordinates } from './branch-location.service';
import { DeliveryEventsService } from './delivery-events.service';
import type { AssignDelivererDto, GpsUpdateDto } from './dto';
import { LocationConfigService } from './location-config.service';

/** Order statuses during which collecting a deliverer's position is legitimate. */
const TRACKABLE_ORDER_STATUSES: readonly OrderStatus[] = ['QC_PASSED', 'OUT_FOR_DELIVERY'];

/** Order statuses that end tracking for good. */
const TERMINAL_ORDER_STATUSES: readonly OrderStatus[] = ['DELIVERED', 'CANCELLED'];

type AssignmentRow = Prisma.DeliveryAssignmentGetPayload<{
  include: { location: true; order: true; deliverer: { select: { fullName: true } } };
}>;

const assignmentInclude = {
  location: true,
  order: true,
  deliverer: { select: { fullName: true } },
} as const;

/**
 * Live delivery tracking (E and F).
 *
 * Authorization model - nothing here trusts an id from a client:
 *  - posting a fix: the caller must BE the deliverer named on the order's assignment,
 *    the assignment must be ACTIVE, and the order must still be in a trackable status;
 *  - reading a position: the order's own customer, the assigned deliverer, or staff
 *    holding `delivery.track`. Nobody else, ever;
 *  - a terminal order (delivered or cancelled) serves no position to anyone, even if
 *    the assignment row was never explicitly stopped.
 *
 * Storage model: one `DeliveryLocation` row per assignment, overwritten in place.
 * No position history accumulates, so there is nothing to retain or purge.
 */
@Injectable()
export class DeliveryTrackingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly config: LocationConfigService,
    private readonly events: DeliveryEventsService,
  ) {}

  /* ---------------- Assignment (staff) ---------------- */

  /** Assigns, or re-assigns, the deliverer who carries an order. Requires `delivery.assign`. */
  async assign(staff: AuthUser, orderId: string, dto: AssignDelivererDto): Promise<DeliveryAssignmentDto> {
    if (!staff.permissions.has('delivery.assign')) {
      throw new ForbiddenException('Your role cannot assign deliveries');
    }
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Order not found');
    if (TERMINAL_ORDER_STATUSES.includes(order.status as OrderStatus)) {
      throw new ConflictException('This order is already finished');
    }

    // The deliverer id comes from the client, so the role is verified server side.
    const deliverer = await this.prisma.user.findFirst({
      where: { id: dto.delivererId, status: 'ACTIVE', roles: { some: { role: 'DELIVERER' } } },
      select: { id: true, fullName: true },
    });
    if (!deliverer) throw new BadRequestException('Choose an active deliverer');

    const row = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.deliveryAssignment.findUnique({ where: { orderId } });
      if (existing && existing.delivererId !== deliverer.id) {
        // Hand-over: the previous rider's position must not survive the change.
        await tx.deliveryLocation.deleteMany({ where: { assignmentId: existing.id } });
      }
      const saved = await tx.deliveryAssignment.upsert({
        where: { orderId },
        create: { orderId, delivererId: deliverer.id, assignedById: staff.id, state: 'PENDING' },
        update: {
          delivererId: deliverer.id,
          assignedById: staff.id,
          state: 'PENDING',
          assignedAt: new Date(),
          trackingStartedAt: null,
          trackingStoppedAt: null,
          stoppedReason: null,
          // A new trip: the next rider verifies the seal and takes custody again.
          sealVerifiedAt: null,
          collectedAt: null,
          returnStartedAt: null,
        },
        include: assignmentInclude,
      });
      await this.audit.record(
        {
          actorId: staff.id,
          action: 'delivery.assign',
          entityType: 'Order',
          entityId: orderId,
          oldValues: existing ? { delivererId: existing.delivererId } : undefined,
          newValues: { delivererId: deliverer.id },
        },
        tx,
      );
      return saved;
    });

    // A re-assignment invalidates whatever any viewer is currently watching.
    this.events.emit({
      type: 'trackingStopped',
      payload: { orderId, state: 'PENDING', reason: 'The delivery was reassigned' },
    });
    return this.toAssignmentDto(row);
  }

  /** What staff see about who is carrying an order. */
  async assignment(viewer: AuthUser, orderId: string): Promise<DeliveryAssignmentDto | null> {
    if (!viewer.permissions.has('delivery.track') && !viewer.permissions.has('delivery.assign')) {
      throw new ForbiddenException('Your role cannot see delivery assignments');
    }
    const row = await this.prisma.deliveryAssignment.findUnique({
      where: { orderId },
      include: assignmentInclude,
    });
    return row ? this.toAssignmentDto(row) : null;
  }

  /* ---------------- Tracking lifecycle (deliverer) ---------------- */

  /** The assigned deliverer starts reporting position. Idempotent. */
  async startTracking(deliverer: AuthUser, orderId: string): Promise<DeliveryTrackingDto> {
    const row = await this.requireAssignedTo(deliverer, orderId);
    const status = row.order.status as OrderStatus;
    if (!TRACKABLE_ORDER_STATUSES.includes(status)) {
      throw new ConflictException(
        `Location sharing is only for a consignment being delivered. This order is "${status}".`,
      );
    }
    if (isTerminalTrackingState(row.state as DeliveryTrackingState)) {
      throw new ConflictException('Tracking for this delivery has already ended');
    }

    const updated =
      row.state === 'ACTIVE'
        ? row
        : await this.prisma.deliveryAssignment.update({
            where: { orderId },
            data: {
              state: 'ACTIVE',
              trackingStartedAt: row.trackingStartedAt ?? new Date(),
              trackingStoppedAt: null,
              stoppedReason: null,
            },
            include: assignmentInclude,
          });

    if (row.state !== 'ACTIVE') {
      this.events.emit({
        type: 'trackingStarted',
        payload: { orderId, updateIntervalSeconds: this.config.gps.updateIntervalSeconds },
      });
    }
    return this.toTrackingDto(updated);
  }

  /** The device stopped reporting (app backgrounded, permission withdrawn, break). */
  async pauseTracking(deliverer: AuthUser, orderId: string, reason?: string): Promise<DeliveryTrackingDto> {
    const row = await this.requireAssignedTo(deliverer, orderId);
    if (isTerminalTrackingState(row.state as DeliveryTrackingState)) return this.toTrackingDto(row);
    const updated = await this.prisma.deliveryAssignment.update({
      where: { orderId },
      data: { state: 'PAUSED', stoppedReason: reason?.trim() || null },
      include: assignmentInclude,
    });
    this.events.emit({
      type: 'trackingStopped',
      payload: { orderId, state: 'PAUSED', reason: updated.stoppedReason },
    });
    return this.toTrackingDto(updated);
  }

  /**
   * Ends tracking for good and deletes the stored position. Called by the assigned
   * deliverer, by staff who may assign, and automatically when an order reaches a
   * terminal status.
   */
  async stopTracking(actor: AuthUser, orderId: string, reason?: string): Promise<DeliveryTrackingDto> {
    const row = await this.prisma.deliveryAssignment.findUnique({
      where: { orderId },
      include: assignmentInclude,
    });
    if (!row) throw new NotFoundException('This order has no deliverer assigned');
    const isAssignedDeliverer = row.delivererId === actor.id;
    if (!isAssignedDeliverer && !actor.permissions.has('delivery.assign')) {
      throw new ForbiddenException('Only the assigned deliverer or dispatch can stop tracking');
    }
    const updated = await this.end(orderId, 'COMPLETED', reason?.trim() || 'Tracking stopped');
    await this.audit.record({
      actorId: actor.id,
      action: 'delivery.tracking.stop',
      entityType: 'Order',
      entityId: orderId,
      newValues: { reason: updated.stoppedReason },
    });
    return this.toTrackingDto(updated);
  }

  /**
   * Called by the orders workflow when an order's status changes. Never throws:
   * a location concern must not be able to block an order status change.
   */
  async syncFromOrderStatus(orderId: string, status: OrderStatus): Promise<void> {
    if (!TERMINAL_ORDER_STATUSES.includes(status)) return;
    try {
      const row = await this.prisma.deliveryAssignment.findUnique({ where: { orderId } });
      if (!row || isTerminalTrackingState(row.state as DeliveryTrackingState)) return;
      await this.end(
        orderId,
        status === 'DELIVERED' ? 'COMPLETED' : 'CANCELLED',
        status === 'DELIVERED' ? 'Delivery completed' : 'Order cancelled',
      );
    } catch {
      // Tracking is best-effort cleanup; liveness is re-derived from order status on every read.
    }
  }

  private async end(orderId: string, state: 'COMPLETED' | 'CANCELLED', reason: string) {
    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.deliveryAssignment.update({
        where: { orderId },
        data: { state, trackingStoppedAt: new Date(), stoppedReason: reason },
        include: assignmentInclude,
      });
      // The live position has served its purpose; nothing is retained.
      await tx.deliveryLocation.deleteMany({ where: { assignmentId: row.id } });
      return { ...row, location: null };
    });
    this.events.emit({ type: 'trackingStopped', payload: { orderId, state, reason } });
    return updated as AssignmentRow;
  }

  /* ---------------- GPS updates ---------------- */

  /**
   * Records one fix from the assigned deliverer's device.
   *
   * A fix that is stale, badly inaccurate or effectively unmoved is accepted by the
   * API and simply not written - the driver's app must not treat that as an error,
   * and the database must not take a write per heartbeat.
   */
  async recordUpdate(deliverer: AuthUser, orderId: string, dto: GpsUpdateDto): Promise<GpsUpdateResultDto> {
    const row = await this.requireAssignedTo(deliverer, orderId);
    const limits = this.config.gps;
    const state = row.state as DeliveryTrackingState;
    const status = row.order.status as OrderStatus;

    if (state !== 'ACTIVE' || !TRACKABLE_ORDER_STATUSES.includes(status)) {
      return { accepted: false, skipped: 'not-tracking', updateIntervalSeconds: limits.updateIntervalSeconds, state };
    }

    const problem = coordinatePairProblem(dto.latitude, dto.longitude);
    if (problem) throw new BadRequestException(problem);

    const now = Date.now();
    const recordedAt = new Date(dto.recordedAt);
    if (Number.isNaN(recordedAt.getTime())) throw new BadRequestException('recordedAt is not a valid time');
    const ageSeconds = (now - recordedAt.getTime()) / 1000;
    if (ageSeconds > limits.maxFixAgeSeconds || ageSeconds < -limits.maxClockSkewSeconds) {
      return { accepted: false, skipped: 'stale', updateIntervalSeconds: limits.updateIntervalSeconds, state };
    }
    if (dto.accuracyM !== undefined && dto.accuracyM > limits.maxAccuracyMetres) {
      return { accepted: false, skipped: 'inaccurate', updateIntervalSeconds: limits.updateIntervalSeconds, state };
    }

    const next: Coordinates = {
      latitude: roundCoordinate(dto.latitude),
      longitude: roundCoordinate(dto.longitude),
    };
    const previous = row.location;
    if (previous) {
      const sinceWriteSeconds = (now - previous.receivedAt.getTime()) / 1000;
      const moved = distanceMetres(
        { latitude: Number(previous.latitude), longitude: Number(previous.longitude) },
        next,
      );
      if (sinceWriteSeconds < limits.minWriteIntervalSeconds && moved < limits.minMovementMetres) {
        return { accepted: false, skipped: 'duplicate', updateIntervalSeconds: limits.updateIntervalSeconds, state };
      }
    }

    const saved = await this.prisma.deliveryLocation.upsert({
      where: { assignmentId: row.id },
      create: {
        assignmentId: row.id,
        latitude: next.latitude,
        longitude: next.longitude,
        accuracyM: dto.accuracyM ?? null,
        headingDeg: dto.headingDeg ?? null,
        speedMps: dto.speedMps ?? null,
        recordedAt,
        updateCount: 1,
      },
      update: {
        latitude: next.latitude,
        longitude: next.longitude,
        accuracyM: dto.accuracyM ?? null,
        headingDeg: dto.headingDeg ?? null,
        speedMps: dto.speedMps ?? null,
        recordedAt,
        receivedAt: new Date(),
        updateCount: { increment: 1 },
      },
    });

    // Coordinates are deliberately NOT written to the audit log or the application log.
    this.events.emit({
      type: 'locationUpdated',
      payload: { orderId, position: toPosition(saved) as DelivererPositionDto },
    });
    return { accepted: true, skipped: null, updateIntervalSeconds: limits.updateIntervalSeconds, state };
  }

  /* ---------------- Reads ---------------- */

  /**
   * Live tracking for one order, for a caller who is allowed to see it.
   * Throws for anyone else - the same answer whether or not a position exists.
   */
  async tracking(viewer: AuthUser, orderId: string): Promise<DeliveryTrackingDto> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: { id: true, userId: true, status: true, shipLatitude: true, shipLongitude: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    const row = await this.prisma.deliveryAssignment.findUnique({
      where: { orderId },
      include: assignmentInclude,
    });

    await this.assertMayView(viewer, { userId: order.userId, delivererId: row?.delivererId ?? null });

    const destination = toCoordinates(order.shipLatitude, order.shipLongitude);
    if (!row) {
      return {
        orderId,
        state: 'PENDING',
        live: false,
        destination,
        position: null,
        updateIntervalSeconds: this.config.gps.updateIntervalSeconds,
        stoppedReason: null,
      };
    }
    return this.toTrackingDto(row, destination);
  }

  /**
   * Authorization used by both the REST reads and the Socket.IO room join.
   * Reads nothing the caller supplied beyond the order id.
   */
  async assertMayViewOrder(viewer: AuthUser, orderId: string): Promise<void> {
    const order = await this.prisma.order.findUnique({ where: { id: orderId }, select: { userId: true } });
    if (!order) throw new NotFoundException('Order not found');
    const row = await this.prisma.deliveryAssignment.findUnique({
      where: { orderId },
      select: { delivererId: true },
    });
    await this.assertMayView(viewer, { userId: order.userId, delivererId: row?.delivererId ?? null });
  }

  private async assertMayView(
    viewer: AuthUser,
    order: { userId: string; delivererId: string | null },
  ): Promise<void> {
    const isCustomer = order.userId === viewer.id;
    const isAssignedDeliverer = !!order.delivererId && order.delivererId === viewer.id;
    const isOversight = viewer.permissions.has('delivery.track');
    if (!isCustomer && !isAssignedDeliverer && !isOversight) {
      throw new ForbiddenException('You cannot see the location of this delivery');
    }
  }

  /** Loads the assignment and proves the caller is the deliverer named on it. */
  private async requireAssignedTo(deliverer: AuthUser, orderId: string): Promise<AssignmentRow> {
    const row = await this.prisma.deliveryAssignment.findUnique({
      where: { orderId },
      include: assignmentInclude,
    });
    // The same message either way: an unassigned deliverer learns nothing about the order.
    if (!row || row.delivererId !== deliverer.id) {
      throw new ForbiddenException('You are not the deliverer assigned to this consignment');
    }
    return row;
  }

  /* ---------------- Views ---------------- */

  private toTrackingDto(row: AssignmentRow, destination?: Coordinates | null): DeliveryTrackingDto {
    const state = row.state as DeliveryTrackingState;
    const status = row.order.status as OrderStatus;
    // Liveness is re-derived from the order every time, so a finished order can never
    // leak a live position even if the assignment row was left ACTIVE.
    const live = state === 'ACTIVE' && TRACKABLE_ORDER_STATUSES.includes(status);
    return {
      orderId: row.orderId,
      state,
      live,
      destination: destination ?? toCoordinates(row.order.shipLatitude, row.order.shipLongitude),
      position: live ? toPosition(row.location) : null,
      updateIntervalSeconds: this.config.gps.updateIntervalSeconds,
      stoppedReason: row.stoppedReason,
    };
  }

  private toAssignmentDto(row: AssignmentRow): DeliveryAssignmentDto {
    return {
      orderId: row.orderId,
      orderNumber: orderNumber(row.order.number, row.order.placedAt),
      delivererId: row.delivererId,
      delivererName: row.deliverer?.fullName ?? null,
      state: row.state as DeliveryTrackingState,
      assignedAt: row.assignedAt.toISOString(),
      trackingStartedAt: row.trackingStartedAt?.toISOString() ?? null,
      trackingStoppedAt: row.trackingStoppedAt?.toISOString() ?? null,
      stoppedReason: row.stoppedReason,
    };
  }
}

/** The stored row -> what an authorized viewer sees. Server time only. */
export function toPosition(
  location: {
    latitude: unknown;
    longitude: unknown;
    accuracyM: unknown;
    headingDeg: unknown;
    speedMps: unknown;
    receivedAt: Date;
  } | null,
): DelivererPositionDto | null {
  if (!location) return null;
  const at = toCoordinates(location.latitude, location.longitude);
  if (!at) return null;
  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  return {
    latitude: at.latitude,
    longitude: at.longitude,
    accuracyM: num(location.accuracyM),
    headingDeg: num(location.headingDeg),
    speedMps: num(location.speedMps),
    at: location.receivedAt.toISOString(),
  };
}
