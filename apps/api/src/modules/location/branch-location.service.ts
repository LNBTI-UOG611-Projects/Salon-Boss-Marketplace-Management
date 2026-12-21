import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { coordinatePairProblem, roundCoordinate, type Coordinates } from '@bossone/shared';
import { AuditService } from '../../audit/audit.service';
import type { AuthUser } from '../../auth/auth-user';
import { PrismaService } from '../../prisma/prisma.service';
import type { BranchCoordinatesDto } from './dto';

/**
 * Salon branch pins (B).
 *
 * The existing `Salon` model IS the salon branch - one row per branch, with
 * `branchTag` naming it. No second salon or branch model is introduced.
 *
 * Who may write a pin:
 *  - the salon owner, for their own branch (source defaults to MANUAL / DEVICE_GPS);
 *  - staff holding `verification.review` (the permission that already governs salon
 *    verification), who additionally mark the pin as verified on the ground.
 *
 * Who may read a pin: the owner, and staff holding `verification.review`. A customer
 * can never read another customer's branch.
 */
@Injectable()
export class BranchLocationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** The owner's own branch pin. */
  async getOwn(user: AuthUser, salonId: string) {
    const salon = await this.findOwned(user.id, salonId);
    return this.toView(salon);
  }

  /** Owner sets or clears their own branch pin. Verification is not granted here. */
  async setOwn(user: AuthUser, salonId: string, dto: BranchCoordinatesDto) {
    await this.findOwned(user.id, salonId);
    return this.write(user, salonId, dto, false);
  }

  /** Staff confirm a branch pin on the ground. Requires `verification.review`. */
  async verifyAsStaff(staff: AuthUser, salonId: string, dto: BranchCoordinatesDto) {
    if (!staff.permissions.has('verification.review')) {
      throw new ForbiddenException('Your role cannot verify branch locations');
    }
    const salon = await this.prisma.salon.findUnique({ where: { id: salonId } });
    if (!salon) throw new NotFoundException('Salon not found');
    return this.write(staff, salonId, dto, true);
  }

  private async write(actor: AuthUser, salonId: string, dto: BranchCoordinatesDto, verified: boolean) {
    const problem = coordinatePairProblem(dto.latitude, dto.longitude);
    if (problem) throw new BadRequestException(problem);
    const clearing = dto.latitude === undefined && dto.longitude === undefined;
    if (clearing && verified) {
      throw new BadRequestException('Provide the coordinates you verified, or clear the pin as the salon owner');
    }

    const data = clearing
      ? {
          latitude: null,
          longitude: null,
          locationSource: null,
          locationVerifiedAt: null,
          locationVerifiedById: null,
        }
      : {
          latitude: roundCoordinate(dto.latitude as number),
          longitude: roundCoordinate(dto.longitude as number),
          locationSource: verified ? ('STAFF_VERIFIED' as const) : (dto.locationSource ?? ('MANUAL' as const)),
          // A new owner-supplied pin drops any earlier staff verification: it is a different point.
          locationVerifiedAt: verified ? new Date() : null,
          locationVerifiedById: verified ? actor.id : null,
        };

    const salon = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.salon.update({ where: { id: salonId }, data });
      await this.audit.record(
        {
          actorId: actor.id,
          action: verified ? 'salon.location.verify' : 'salon.location.update',
          entityType: 'Salon',
          entityId: salonId,
          // Coordinates are business data, not a live person's position: safe to audit.
          newValues: { latitude: data.latitude, longitude: data.longitude, locationSource: data.locationSource },
        },
        tx,
      );
      return updated;
    });
    return this.toView(salon);
  }

  private async findOwned(userId: string, salonId: string) {
    const salon = await this.prisma.salon.findFirst({ where: { id: salonId, ownerId: userId } });
    if (!salon) throw new NotFoundException('Salon not found');
    return salon;
  }

  private toView(salon: {
    id: string;
    tradeName: string;
    branchTag: string | null;
    latitude: unknown;
    longitude: unknown;
    locationSource: string | null;
    locationVerifiedAt: Date | null;
  }) {
    const coordinates = toCoordinates(salon.latitude, salon.longitude);
    return {
      salonId: salon.id,
      tradeName: salon.tradeName,
      branchTag: salon.branchTag,
      coordinates,
      locationSource: salon.locationSource,
      locationVerifiedAt: salon.locationVerifiedAt?.toISOString() ?? null,
    };
  }
}

/** Decimal | null pair -> Coordinates | null. Never returns a half pair. */
export function toCoordinates(latitude: unknown, longitude: unknown): Coordinates | null {
  if (latitude === null || latitude === undefined || longitude === null || longitude === undefined) return null;
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { latitude: lat, longitude: lng };
}
