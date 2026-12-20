import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  coordinatePairProblem,
  isValidDistrict,
  normalizeSriLankanPhone,
  roundCoordinate,
  type AddressDto as AddressView,
  type LocationSource,
} from '@bossone/shared';
import type { Address, Prisma } from '@prisma/client';
import type { AuthUser } from '../auth/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import type { AddressDto } from './dto';
import { toNumber } from './rules';

const MAX_ADDRESSES = 30;

/**
 * Delivery addresses (A8). Deleting is a soft delete: orders keep their own address snapshot,
 * so removing an address never changes an existing order.
 */
@Injectable()
export class AddressesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(user: AuthUser): Promise<AddressView[]> {
    const rows = await this.prisma.address.findMany({
      where: { userId: user.id, deletedAt: null },
      include: { salon: { select: { tradeName: true } } },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    });
    return rows.map(toView);
  }

  async create(user: AuthUser, dto: AddressDto): Promise<AddressView> {
    await this.validate(user.id, dto);
    const count = await this.prisma.address.count({ where: { userId: user.id, deletedAt: null } });
    if (count >= MAX_ADDRESSES) throw new ConflictException(`You can save up to ${MAX_ADDRESSES} addresses`);

    const created = await this.prisma.$transaction(async (tx) => {
      const makeDefault = dto.isDefault || count === 0;
      if (makeDefault) await this.clearDefault(tx, user.id);
      return tx.address.create({
        data: {
          ...dto,
          ...this.location(dto),
          phone: this.phone(dto.phone),
          userId: user.id,
          isDefault: makeDefault,
        },
        include: { salon: { select: { tradeName: true } } },
      });
    });
    return toView(created);
  }

  async update(user: AuthUser, id: string, dto: AddressDto): Promise<AddressView> {
    await this.findOwned(user.id, id);
    await this.validate(user.id, dto);
    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.isDefault) await this.clearDefault(tx, user.id);
      return tx.address.update({
        where: { id },
        data: {
          ...dto,
          ...this.location(dto),
          phone: this.phone(dto.phone),
          isDefault: dto.isDefault ?? undefined,
        },
        include: { salon: { select: { tradeName: true } } },
      });
    });
    return toView(updated);
  }

  async setDefault(user: AuthUser, id: string): Promise<AddressView[]> {
    await this.findOwned(user.id, id);
    await this.prisma.$transaction(async (tx) => {
      await this.clearDefault(tx, user.id);
      await tx.address.update({ where: { id }, data: { isDefault: true } });
    });
    return this.list(user);
  }

  async remove(user: AuthUser, id: string): Promise<AddressView[]> {
    const address = await this.findOwned(user.id, id);
    await this.prisma.$transaction(async (tx) => {
      await tx.address.update({ where: { id }, data: { deletedAt: new Date(), isDefault: false } });
      // Keep one default if any addresses remain.
      if (address.isDefault) {
        const next = await tx.address.findFirst({
          where: { userId: user.id, deletedAt: null },
          orderBy: { createdAt: 'asc' },
        });
        if (next) await tx.address.update({ where: { id: next.id }, data: { isDefault: true } });
      }
    });
    return this.list(user);
  }

  private async findOwned(userId: string, id: string): Promise<Address> {
    const address = await this.prisma.address.findFirst({ where: { id, userId, deletedAt: null } });
    if (!address) throw new NotFoundException('Address not found');
    return address;
  }

  private async validate(userId: string, dto: AddressDto) {
    if (!isValidDistrict(dto.province, dto.district)) {
      throw new BadRequestException(`${dto.district} is not a district in ${dto.province} Province`);
    }
    if (dto.salonId) {
      const salon = await this.prisma.salon.findFirst({ where: { id: dto.salonId, ownerId: userId } });
      if (!salon) throw new BadRequestException('Unknown salon');
    }
    // A map pin is optional, but half a pin is never stored.
    const problem = coordinatePairProblem(dto.latitude, dto.longitude);
    if (problem) throw new BadRequestException(problem);
  }

  /**
   * Normalises the location part of an address.
   *
   * The pin is optional at this stage and stays optional: a customer can always
   * save and use an address typed by hand. What the customer confirmed is the
   * authoritative saved address - no provider payload is kept, only the opaque
   * place id for a future lookup.
   */
  private location(dto: AddressDto): {
    latitude: number | null;
    longitude: number | null;
    locationSource: LocationSource | null;
    countryCode: string;
    formattedAddress: string | null;
    googlePlaceId: string | null;
  } {
    const hasPin = dto.latitude !== undefined && dto.longitude !== undefined;
    return {
      latitude: hasPin ? roundCoordinate(dto.latitude as number) : null,
      longitude: hasPin ? roundCoordinate(dto.longitude as number) : null,
      locationSource: hasPin ? (dto.locationSource ?? 'MANUAL') : null,
      countryCode: (dto.countryCode ?? 'LK').toUpperCase(),
      formattedAddress: dto.formattedAddress?.trim() || null,
      googlePlaceId: dto.googlePlaceId?.trim() || null,
    };
  }

  private phone(input: string): string {
    const phone = normalizeSriLankanPhone(input);
    if (!phone) throw new BadRequestException('Enter a valid Sri Lankan phone number');
    return phone;
  }

  private clearDefault(tx: Prisma.TransactionClient, userId: string) {
    return tx.address.updateMany({ where: { userId, isDefault: true }, data: { isDefault: false } });
  }
}

function toView(a: Address & { salon: { tradeName: string } | null }): AddressView {
  return {
    id: a.id,
    salonId: a.salonId,
    salonName: a.salon?.tradeName ?? null,
    label: a.label,
    recipientName: a.recipientName,
    phone: a.phone,
    line1: a.line1,
    line2: a.line2,
    city: a.city,
    district: a.district,
    province: a.province,
    postalCode: a.postalCode,
    countryCode: a.countryCode,
    formattedAddress: a.formattedAddress,
    googlePlaceId: a.googlePlaceId,
    latitude: toNumber(a.latitude),
    longitude: toNumber(a.longitude),
    locationSource: a.locationSource,
    driverNotes: a.driverNotes,
    isDefault: a.isDefault,
  };
}
