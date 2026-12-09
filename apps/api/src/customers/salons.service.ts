import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  canPlaceOrders,
  isValidDistrict,
  normalizeSriLankanPhone,
  orderBlockReason,
  type SalonDto,
  type VerificationStatus,
} from '@bossone/shared';
import type { Salon } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateSalonDto, UpdateSalonDto } from './dto';
import { lockedSalonFields, toNumber } from './rules';
import { VerificationService } from './verification.service';

const MAX_SALONS = 20;

@Injectable()
export class SalonsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly verification: VerificationService,
  ) {}

  async list(user: AuthUser, includeArchived = true): Promise<SalonDto[]> {
    const profile = await this.verification.ensureProfile(user.id);
    const salons = await this.prisma.salon.findMany({
      where: { ownerId: user.id, ...(includeArchived ? {} : { archivedAt: null }) },
      orderBy: [{ archivedAt: 'asc' }, { createdAt: 'asc' }],
    });
    return Promise.all(salons.map((s) => this.toDto(s, profile.identityStatus, profile.activeSalonId, true)));
  }

  async get(user: AuthUser, id: string): Promise<SalonDto> {
    const salon = await this.findOwned(user.id, id);
    const profile = await this.verification.ensureProfile(user.id);
    return this.toDto(salon, profile.identityStatus, profile.activeSalonId, true);
  }

  /** Staff view of any salon (verification review). */
  async getForStaff(id: string): Promise<SalonDto & { ownerId: string }> {
    const salon = await this.prisma.salon.findUnique({ where: { id } });
    if (!salon) throw new NotFoundException('Salon not found');
    const profile = await this.verification.ensureProfile(salon.ownerId);
    const dto = await this.toDto(salon, profile.identityStatus, profile.activeSalonId, true);
    return { ...dto, ownerId: salon.ownerId };
  }

  async create(user: AuthUser, dto: CreateSalonDto): Promise<SalonDto> {
    this.assertLocation(dto.province, dto.district);
    const count = await this.prisma.salon.count({ where: { ownerId: user.id, archivedAt: null } });
    if (count >= MAX_SALONS) throw new ConflictException(`You can register up to ${MAX_SALONS} salons`);

    const profile = await this.verification.ensureProfile(user.id);
    const salon = await this.prisma.$transaction(async (tx) => {
      const created = await tx.salon.create({
        data: { ...dto, phone: this.phone(dto.phone), ownerId: user.id },
      });
      // First salon becomes the active ordering profile automatically.
      if (!profile.activeSalonId) {
        await tx.customerProfile.update({ where: { userId: user.id }, data: { activeSalonId: created.id } });
      }
      await this.audit.record(
        { actorId: user.id, action: 'salon.create', entityType: 'Salon', entityId: created.id, newValues: { tradeName: created.tradeName } },
        tx,
      );
      return created;
    });
    return this.get(user, salon.id);
  }

  async update(user: AuthUser, id: string, dto: UpdateSalonDto): Promise<SalonDto> {
    const salon = await this.findOwned(user.id, id);
    const locked = lockedSalonFields(salon.status, dto as Record<string, unknown>);
    if (locked.length) {
      throw new ConflictException(
        `These details are locked after submission: ${locked.join(', ')}. Contact support to change them.`,
      );
    }
    if (dto.province || dto.district) {
      this.assertLocation(dto.province ?? salon.province, dto.district ?? salon.district);
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.salon.update({
        where: { id },
        data: { ...dto, ...(dto.phone ? { phone: this.phone(dto.phone) } : {}) },
      });
      await this.audit.record(
        { actorId: user.id, action: 'salon.update', entityType: 'Salon', entityId: id, newValues: { ...dto } },
        tx,
      );
    });
    return this.get(user, id);
  }

  async archive(user: AuthUser, id: string): Promise<SalonDto> {
    const salon = await this.findOwned(user.id, id);
    if (salon.archivedAt) return this.get(user, id);
    await this.prisma.$transaction(async (tx) => {
      await tx.salon.update({ where: { id }, data: { archivedAt: new Date() } });
      await tx.customerProfile.updateMany({
        where: { userId: user.id, activeSalonId: id },
        data: { activeSalonId: null },
      });
      await this.audit.record({ actorId: user.id, action: 'salon.archive', entityType: 'Salon', entityId: id }, tx);
    });
    return this.get(user, id);
  }

  async reactivate(user: AuthUser, id: string): Promise<SalonDto> {
    await this.findOwned(user.id, id);
    await this.prisma.$transaction(async (tx) => {
      await tx.salon.update({ where: { id }, data: { archivedAt: null } });
      await this.audit.record({ actorId: user.id, action: 'salon.reactivate', entityType: 'Salon', entityId: id }, tx);
    });
    return this.get(user, id);
  }

  /** "Select as active ordering profile" - the salon used by default at checkout. */
  async setActive(user: AuthUser, id: string): Promise<SalonDto> {
    const salon = await this.findOwned(user.id, id);
    if (salon.archivedAt) throw new ConflictException('Reactivate this salon first');
    if (salon.status === 'REJECTED') throw new ConflictException('A rejected salon cannot be used for orders');
    await this.prisma.customerProfile.update({ where: { userId: user.id }, data: { activeSalonId: id } });
    return this.get(user, id);
  }

  private async findOwned(userId: string, id: string): Promise<Salon> {
    const salon = await this.prisma.salon.findFirst({ where: { id, ownerId: userId } });
    if (!salon) throw new NotFoundException('Salon not found');
    return salon;
  }

  private assertLocation(province: string, district: string) {
    if (!isValidDistrict(province, district)) {
      throw new BadRequestException(`${district} is not a district in ${province} Province`);
    }
  }

  private phone(input: string): string {
    const phone = normalizeSriLankanPhone(input);
    if (!phone) throw new BadRequestException('Enter a valid Sri Lankan phone number');
    return phone;
  }

  private async toDto(
    s: Salon,
    identity: VerificationStatus,
    activeSalonId: string | null,
    withHistory: boolean,
  ): Promise<SalonDto> {
    const archived = !!s.archivedAt;
    return {
      id: s.id,
      tradeName: s.tradeName,
      branchTag: s.branchTag,
      phone: s.phone,
      invoiceEmail: s.invoiceEmail,
      businessRegNo: s.businessRegNo,
      street: s.street,
      city: s.city,
      district: s.district,
      province: s.province,
      postalCode: s.postalCode,
      latitude: toNumber(s.latitude),
      longitude: toNumber(s.longitude),
      locationSource: s.locationSource,
      locationVerifiedAt: s.locationVerifiedAt?.toISOString() ?? null,
      liftGateRequired: s.liftGateRequired,
      groundFloorBay: s.groundFloorBay,
      forkliftAccess: s.forkliftAccess,
      status: s.status,
      isActive: activeSalonId === s.id,
      archived,
      canOrder: !archived && canPlaceOrders(identity, s.status),
      orderBlockReason: archived ? 'This salon is archived.' : orderBlockReason(identity, s.status),
      submittedAt: s.submittedAt?.toISOString() ?? null,
      documents: withHistory ? await this.verification.documents(s.ownerId, s.id) : [],
      events: withHistory ? await this.verification.events(s.ownerId, s.id) : [],
    };
  }
}

