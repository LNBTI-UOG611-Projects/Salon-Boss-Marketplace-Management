import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  availableStock,
  orderNumber,
  type StockMovementDto,
  type StockMovementKind,
  type StockRowDto,
  type StockSummaryDto,
} from '@bossone/shared';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../auth/auth-user';
import { AuditService } from '../audit/audit.service';
import { actorOf, clean, personName } from '../common/actor';
import { PrismaService } from '../prisma/prisma.service';

/** Orders whose goods are still in the warehouse: their quantities are reserved. */
export const RESERVED_ORDER_STATUSES = ['PLACED', 'PICKED', 'QC_PASSED'] as const;

export interface MovementInput {
  variantId: string;
  kind: StockMovementKind;
  physicalDelta?: number;
  damagedDelta?: number;
  quarantinedDelta?: number;
  reason?: string | null;
  orderId?: string | null;
  stockCountId?: string | null;
  exceptionId?: string | null;
  actorId: string | null;
  /**
   * true (default): refuse a change that would leave available stock below zero.
   * false: record the change anyway (a physical count is the truth) - the caller raises an exception.
   */
  protectAvailable?: boolean;
}

export interface MovementResult {
  physical: number;
  damaged: number;
  quarantined: number;
  reserved: number;
  available: number;
  /** Physical stock is now lower than what open orders need. */
  shortage: boolean;
}

type LevelRow = { physical_qty: number; damaged_qty: number; quarantined_qty: number };

/**
 * Physical stock: levels per variant and the movement ledger behind them.
 *
 * Quantities only change through applyMovement(), which locks the variant's row, checks the
 * result and writes a StockMovement in the same transaction. Reserved stock is worked out from
 * open orders, so it can never drift from the orders themselves.
 */
@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /* ---------------- Reading ---------------- */

  /** Reserved quantity per variant (open orders not yet dispatched). */
  async reservedByVariant(client: Prisma.TransactionClient | PrismaService = this.prisma, variantIds?: string[]): Promise<Map<string, number>> {
    const rows = await client.orderItem.groupBy({
      by: ['variantId'],
      where: {
        variantId: variantIds ? { in: variantIds } : { not: null },
        order: { status: { in: [...RESERVED_ORDER_STATUSES] } },
      },
      _sum: { quantity: true },
    });
    return new Map(rows.filter((r) => r.variantId).map((r) => [r.variantId as string, r._sum.quantity ?? 0]));
  }

  /** Every sellable product variant with its stock figures and warning flags. */
  async rows(): Promise<StockRowDto[]> {
    const [variants, reserved] = await Promise.all([
      this.prisma.productVariant.findMany({
        where: { product: { status: { not: 'DISCONTINUED' } } },
        select: {
          id: true,
          sku: true,
          name: true,
          availableQty: true,
          isActive: true,
          product: { select: { id: true, name: true, brand: { select: { name: true } }, category: { select: { name: true } } } },
          inventory: { select: { physicalQty: true, damagedQty: true, quarantinedQty: true, lowStockAt: true, location: { select: { name: true } } } },
        },
        orderBy: [{ product: { name: 'asc' } }, { name: 'asc' }],
      }),
      this.reservedByVariant(),
    ]);
    return variants.map((v) => {
      const inv = v.inventory;
      const figures = {
        physical: inv?.physicalQty ?? 0,
        reserved: reserved.get(v.id) ?? 0,
        damaged: inv?.damagedQty ?? 0,
        quarantined: inv?.quarantinedQty ?? 0,
      };
      const available = availableStock(figures);
      const flags: StockRowDto['flags'] = [];
      if (!inv) flags.push('NOT_TRACKED');
      else {
        if (available === 0) flags.push('OUT_OF_STOCK');
        else if (inv.lowStockAt !== null && available <= inv.lowStockAt) flags.push('LOW_STOCK');
        // Customers can order more than the warehouse can supply.
        if (v.availableQty > available) flags.push('AVAILABILITY_MISMATCH');
      }
      return {
        variantId: v.id,
        productId: v.product.id,
        sku: v.sku,
        productName: v.product.name,
        variantName: v.name,
        brand: v.product.brand?.name ?? null,
        category: v.product.category?.name ?? null,
        ...figures,
        available,
        sellable: v.availableQty,
        lowStockAt: inv?.lowStockAt ?? null,
        location: inv?.location?.name ?? null,
        tracked: !!inv,
        flags,
      };
    });
  }

  summarize(rows: StockRowDto[]): StockSummaryDto {
    const tracked = rows.filter((r) => r.tracked);
    const sum = (k: 'physical' | 'reserved' | 'damaged' | 'quarantined' | 'available') => tracked.reduce((n, r) => n + r[k], 0);
    return {
      tracked: tracked.length,
      physical: sum('physical'),
      reserved: sum('reserved'),
      damaged: sum('damaged'),
      quarantined: sum('quarantined'),
      available: sum('available'),
      lowStock: rows.filter((r) => r.flags.includes('LOW_STOCK')).length,
      outOfStock: rows.filter((r) => r.flags.includes('OUT_OF_STOCK')).length,
      mismatches: rows.filter((r) => r.flags.includes('AVAILABILITY_MISMATCH')).length,
    };
  }

  async movements(where: Prisma.StockMovementWhereInput, take = 30): Promise<StockMovementDto[]> {
    const rows = await this.prisma.stockMovement.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take,
      include: {
        actor: { select: { fullName: true, email: true } },
        order: { select: { number: true, placedAt: true } },
        stockCount: { select: { number: true } },
        exception: { select: { number: true } },
        variant: { select: { sku: true, product: { select: { name: true } } } },
      },
    });
    return rows.map((m) => ({
      id: m.id,
      kind: m.kind as StockMovementKind,
      physicalDelta: m.physicalDelta,
      damagedDelta: m.damagedDelta,
      quarantinedDelta: m.quarantinedDelta,
      reason: m.reason,
      reference: m.order
        ? orderNumber(m.order.number, m.order.placedAt)
        : m.stockCount
          ? `SC-${String(m.stockCount.number).padStart(5, '0')}`
          : m.exception
            ? `EX-${String(m.exception.number).padStart(5, '0')}`
            : null,
      actor: personName(m.actor),
      createdAt: m.createdAt.toISOString(),
      sku: m.variant.sku,
      productName: m.variant.product.name,
    }));
  }

  /* ---------------- Changing stock ---------------- */

  /**
   * The only way stock quantities change. Must run inside a transaction: the variant's level row is
   * locked (SELECT ... FOR UPDATE) so two changes to the same product can't interleave.
   */
  async applyMovement(tx: Prisma.TransactionClient, m: MovementInput): Promise<MovementResult> {
    const dp = m.physicalDelta ?? 0;
    const dd = m.damagedDelta ?? 0;
    const dq = m.quarantinedDelta ?? 0;
    if (dp === 0 && dd === 0 && dq === 0) throw new BadRequestException('Nothing to change');

    await tx.inventoryLevel.upsert({ where: { variantId: m.variantId }, update: {}, create: { variantId: m.variantId } });
    const [row] = await tx.$queryRaw<LevelRow[]>`
      SELECT physical_qty, damaged_qty, quarantined_qty FROM inventory_levels WHERE variant_id = ${m.variantId}::uuid FOR UPDATE`;
    const reserved = (await this.reservedByVariant(tx, [m.variantId])).get(m.variantId) ?? 0;

    const physical = row.physical_qty + dp;
    const damaged = row.damaged_qty + dd;
    const quarantined = row.quarantined_qty + dq;
    if (physical < 0) throw new ConflictException('Physical stock cannot go below zero');
    if (damaged < 0) throw new ConflictException('There are not that many damaged units');
    if (quarantined < 0) throw new ConflictException('There are not that many quarantined units');
    if (damaged + quarantined > physical) throw new ConflictException('Damaged and quarantined units cannot exceed physical stock');
    const free = physical - reserved - damaged - quarantined;
    const freeDelta = dp - dd - dq;
    if (free < 0 && freeDelta < 0 && m.protectAvailable !== false) {
      throw new ConflictException(`Not enough available stock: ${Math.max(0, row.physical_qty - reserved - row.damaged_qty - row.quarantined_qty)} units are free`);
    }

    await tx.inventoryLevel.update({
      where: { variantId: m.variantId },
      data: { physicalQty: physical, damagedQty: damaged, quarantinedQty: quarantined },
    });
    await tx.stockMovement.create({
      data: {
        variantId: m.variantId,
        kind: m.kind,
        physicalDelta: dp,
        damagedDelta: dd,
        quarantinedDelta: dq,
        reason: clean(m.reason),
        orderId: m.orderId ?? null,
        stockCountId: m.stockCountId ?? null,
        exceptionId: m.exceptionId ?? null,
        actorId: m.actorId,
      },
    });
    return { physical, damaged, quarantined, reserved, available: Math.max(0, free), shortage: free < 0 };
  }

  /**
   * Called when an order leaves the warehouse (out for delivery): its reserved units now leave
   * physical stock. Untracked products are skipped. A shortfall is recorded as an exception
   * instead of blocking the delivery.
   */
  async recordDispatch(tx: Prisma.TransactionClient, orderId: string, actorId: string | null): Promise<void> {
    const items = await tx.orderItem.findMany({ where: { orderId, variantId: { not: null } }, select: { variantId: true, quantity: true, sku: true } });
    for (const item of items) {
      const variantId = item.variantId as string;
      const level = await tx.inventoryLevel.findUnique({ where: { variantId } });
      if (!level) continue;
      if (level.physicalQty - level.damagedQty - level.quarantinedQty >= item.quantity) {
        await this.applyMovement(tx, { variantId, kind: 'DISPATCHED', physicalDelta: -item.quantity, orderId, actorId, protectAvailable: false });
      } else {
        await tx.businessException.create({
          data: {
            area: 'STOCK',
            type: 'UNUSUAL_STOCK_CHANGE',
            severity: 'HIGH',
            status: 'OPEN',
            department: 'STOCK_MANAGER',
            title: `${item.sku}: dispatched more than the recorded physical stock`,
            details: 'The order left the warehouse, but the recorded good stock was lower than the quantity. Check the stock records.',
            variantId,
            orderId,
            expectedQty: item.quantity,
            actualQty: Math.max(0, level.physicalQty - level.damagedQty - level.quarantinedQty),
            actions: { create: { action: 'RAISED', note: 'Detected automatically at dispatch', actorRoles: [] } },
          },
        });
      }
    }
  }

  /* ---------------- Stock Manager actions (contract: stock.count) ---------------- */

  async move(
    user: AuthUser,
    variantId: string,
    action: 'RECEIVE' | 'DAMAGE' | 'WRITE_OFF' | 'QUARANTINE' | 'RELEASE' | 'RESTOCK_RETURN',
    quantity: number,
    reason: string,
  ): Promise<MovementResult> {
    if (!Number.isInteger(quantity) || quantity <= 0) throw new BadRequestException('Enter a quantity of 1 or more');
    if (!clean(reason)) throw new BadRequestException('Give a reason for this stock change');
    const variant = await this.prisma.productVariant.findUnique({ where: { id: variantId }, select: { id: true, sku: true } });
    if (!variant) throw new NotFoundException('Product not found');
    const q = quantity;
    const plan: Record<typeof action, Omit<MovementInput, 'variantId' | 'actorId'>> = {
      RECEIVE: { kind: 'RECEIVED', physicalDelta: q },
      DAMAGE: { kind: 'MARKED_DAMAGED', damagedDelta: q },
      WRITE_OFF: { kind: 'WRITTEN_OFF', physicalDelta: -q, damagedDelta: -q },
      QUARANTINE: { kind: 'QUARANTINED', quarantinedDelta: q },
      RELEASE: { kind: 'RELEASED_FROM_QUARANTINE', quarantinedDelta: -q },
      RESTOCK_RETURN: { kind: 'RETURN_RESTOCKED', physicalDelta: q },
    };
    return this.prisma.$transaction(async (tx) => {
      const result = await this.applyMovement(tx, { variantId, actorId: user.id, reason, ...plan[action] });
      await this.audit.record(
        { ...actorOf(user), action: `stock.${action.toLowerCase()}`, entityType: 'ProductVariant', entityId: variantId, newValues: { sku: variant.sku, quantity: q, ...result }, reason },
        tx,
      );
      return result;
    });
  }

  /** Stock Manager: warning level and location of a product. Not a quantity change. */
  async configure(user: AuthUser, variantId: string, input: { lowStockAt?: number | null; locationId?: string | null }) {
    const before = await this.prisma.inventoryLevel.findUnique({ where: { variantId } });
    if (input.locationId) {
      const location = await this.prisma.stockLocation.findFirst({ where: { id: input.locationId, isActive: true } });
      if (!location) throw new BadRequestException('Choose an active stock location');
    }
    return this.prisma.$transaction(async (tx) => {
      const after = await tx.inventoryLevel.upsert({
        where: { variantId },
        update: { lowStockAt: input.lowStockAt, locationId: input.locationId },
        create: { variantId, lowStockAt: input.lowStockAt ?? null, locationId: input.locationId ?? null },
      });
      await this.audit.record(
        {
          ...actorOf(user),
          action: 'stock.configure',
          entityType: 'ProductVariant',
          entityId: variantId,
          oldValues: before ? { lowStockAt: before.lowStockAt, locationId: before.locationId } : null,
          newValues: { lowStockAt: after.lowStockAt, locationId: after.locationId },
        },
        tx,
      );
      return after;
    });
  }
}
