import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { StockLocationDto } from '@bossone/shared';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../auth/auth-user';
import { AuditService } from '../audit/audit.service';
import { actorOf, clean } from '../common/actor';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Stock locations (warehouse, store room, shelf area), managed by the Owner.
 * The physical warehouse layout has not been confirmed, so locations are a simple list with no
 * transfer workflow or extra roles attached. Locations are deactivated, never deleted.
 */
@Injectable()
export class LocationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<StockLocationDto[]> {
    const rows = await this.prisma.stockLocation.findMany({ orderBy: [{ isActive: 'desc' }, { name: 'asc' }], include: { _count: { select: { levels: true } } } });
    return rows.map((l) => ({ id: l.id, code: l.code, name: l.name, note: l.note, isActive: l.isActive, variants: l._count.levels }));
  }

  async create(owner: AuthUser, input: { code: string; name: string; note?: string }): Promise<StockLocationDto> {
    const code = input.code.trim().toUpperCase();
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        const created = await tx.stockLocation.create({ data: { code, name: input.name.trim(), note: clean(input.note) } });
        await this.audit.record({ ...actorOf(owner), action: 'location.create', entityType: 'StockLocation', entityId: created.id, newValues: { code, name: created.name } }, tx);
        return created;
      });
      return { id: row.id, code: row.code, name: row.name, note: row.note, isActive: row.isActive, variants: 0 };
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException(`A location with code ${code} already exists`);
      throw e;
    }
  }

  async update(owner: AuthUser, id: string, input: { name?: string; note?: string | null; isActive?: boolean }): Promise<StockLocationDto> {
    const before = await this.prisma.stockLocation.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Location not found');
    await this.prisma.$transaction(async (tx) => {
      const after = await tx.stockLocation.update({
        where: { id },
        data: { name: input.name?.trim() || undefined, note: input.note === undefined ? undefined : clean(input.note), isActive: input.isActive },
      });
      await this.audit.record(
        {
          ...actorOf(owner),
          action: 'location.update',
          entityType: 'StockLocation',
          entityId: id,
          oldValues: { name: before.name, note: before.note, isActive: before.isActive },
          newValues: { name: after.name, note: after.note, isActive: after.isActive },
        },
        tx,
      );
    });
    return (await this.list()).find((l) => l.id === id)!;
  }
}
