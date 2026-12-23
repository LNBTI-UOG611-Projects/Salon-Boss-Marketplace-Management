import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { availableStock, orderNumber } from '@bossone/shared';
import type { AuthUser } from '../auth/auth-user';
import { AuditService } from '../audit/audit.service';
import { actorOf, clean, colomboDayStart, colomboToday, personName } from '../common/actor';
import { InventoryService } from '../inventory/inventory.service';
import { PrismaService } from '../prisma/prisma.service';
import type { ResolveQuarantineLotDto, SubmitQcInspectionDto } from './dto';

/** Formats running QC inspection number as QC-00012. */
export function qcNumber(num: number): string {
  return `QC-${String(num).padStart(5, '0')}`;
}

/**
 * Quality Controller Service (Workflow 7 & Quarantine Clearance).
 *
 * Connected directly with Stock Manager:
 * 1. Outbound Orders: Stock Manager packs order (`OrderPacking.status = CONFIRMED`) -> QC inspects:
 *    - `PASSED`: transitions `Order` to `QC_PASSED` (moves to Passed & Handover queue; visible as `QC_PASSED` in Stock Manager).
 *    - `FAILED`: unlocks `OrderPacking` (`status = DRAFT`) so Stock Manager can re-pack, raises a `STOCK` `BusinessException`
 *      for Stock Manager rework, and places defective physical/seal-failed units into Warehouse Quarantine (`QUARANTINED`).
 * 2. Customer Returns: Stock Manager receives return (`RECEIVED`) -> QC verifies condition (`/manage/returns/:id/verify` -> `QC_VERIFIED`)
 *    -> Stock Manager classifies units into Restock / Quarantine / Damaged.
 * 3. Warehouse Quarantine Lots (`inventory_levels.quarantined_qty > 0`): QC inspects quarantined SKUs and either releases
 *    cleared units back to sellable stock (`RELEASED_FROM_QUARANTINE`) or rejects defective units to Damaged (`MARKED_DAMAGED`).
 */
@Injectable()
export class QcService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventory: InventoryService,
    private readonly audit: AuditService,
  ) {}

  /** Returns the complete QC operational board: pending orders, reinspections, handover queue, quarantine lots, and history. */
  async board(user: AuthUser) {
    const todayStart = colomboDayStart(colomboToday());

    const [orders, inspections, returnsAwaitingQc, quarantineData] = await Promise.all([
      this.prisma.order.findMany({
        where: { status: { in: ['PICKED', 'QC_PASSED', 'OUT_FOR_DELIVERY'] } },
        orderBy: { placedAt: 'desc' },
        take: 50,
        include: {
          user: {
            select: {
              fullName: true,
              email: true,
              salons: { take: 1, select: { tradeName: true, branchTag: true, city: true } },
            },
          },
          collection: {
            include: { officer: { select: { id: true, fullName: true, email: true } } },
          },
          packing: {
            include: { packedBy: { select: { id: true, fullName: true, email: true } } },
          },
          qcInspections: {
            orderBy: { startedAt: 'desc' },
            take: 2,
            include: { inspector: { select: { fullName: true, email: true } } },
          },
        },
      }),
      this.prisma.qcInspection.findMany({
        orderBy: { startedAt: 'desc' },
        take: 40,
        include: {
          inspector: { select: { fullName: true, email: true } },
          order: {
            select: {
              id: true,
              number: true,
              placedAt: true,
              status: true,
              unitCount: true,
              itemCount: true,
              shipCity: true,
              user: {
                select: {
                  fullName: true,
                  email: true,
                  salons: { take: 1, select: { tradeName: true, branchTag: true } },
                },
              },
            },
          },
          lines: true,
        },
      }),
      this.prisma.returnCase.count({ where: { status: 'RECEIVED' } }),
      this.quarantineBoard(),
    ]);

    const mappedOrders = orders.map((o) => {
      const salon = o.user.salons[0];
      const latestQc = o.qcInspections[0] ?? null;
      const sameOfficer =
        o.packing?.packedById === user.id || o.collection?.officerId === user.id;
      const packed = o.packing?.status === 'CONFIRMED';
      const isReinspection = latestQc?.result === 'FAILED';

      return {
        orderId: o.id,
        orderNumber: orderNumber(o.number, o.placedAt),
        customer: salon?.tradeName ?? personName(o.user) ?? 'Salon Customer',
        branch: salon?.branchTag ?? o.shipCity,
        status: o.status,
        placedAt: o.placedAt.toISOString(),
        units: o.unitCount,
        lines: o.itemCount,
        packed,
        cartons: o.packing?.cartons ?? 1,
        sealId: o.packing?.sealId ?? null,
        packedBy: personName(o.packing?.packedBy) ?? personName(o.collection?.officer),
        isReinspection,
        /** True when QC failed the order and Stock Manager has not yet confirmed re-packing. */
        awaitingStockRework: isReinspection && !packed,
        segregationBlocked: sameOfficer,
        latestInspection: latestQc
          ? {
              id: latestQc.id,
              reference: qcNumber(latestQc.number),
              result: latestQc.result,
              stickerRef: latestQc.stickerRef,
              inspector: personName(latestQc.inspector),
              completedAt: latestQc.completedAt ? latestQc.completedAt.toISOString() : null,
              note: latestQc.note,
            }
          : null,
      };
    });

    // Sort packed orders (transferred from Stock Manager Order Preparation) first
    const pending = mappedOrders
      .filter((o) => o.status === 'PICKED' && !o.isReinspection)
      .sort((a, b) => Number(b.packed) - Number(a.packed));
    const reinspections = mappedOrders.filter((o) => o.status === 'PICKED' && o.isReinspection);
    const handover = mappedOrders.filter((o) => o.status === 'QC_PASSED');

    const completedToday = inspections.filter(
      (ins) => ins.completedAt && ins.completedAt >= todayStart && ins.result !== 'IN_PROGRESS',
    );
    const passedToday = completedToday.filter((ins) => ins.result === 'PASSED').length;
    const failedToday = completedToday.filter((ins) => ins.result === 'FAILED').length;

    const history = inspections.map((ins) => {
      const salon = ins.order.user.salons[0];
      return {
        id: ins.id,
        reference: qcNumber(ins.number),
        orderId: ins.order.id,
        orderNumber: orderNumber(ins.order.number, ins.order.placedAt),
        customer: salon?.tradeName ?? personName(ins.order.user) ?? 'Salon Customer',
        result: ins.result,
        reinspection: ins.reinspection,
        stickerRef: ins.stickerRef,
        note: ins.note,
        inspector: personName(ins.inspector) ?? 'QC Officer',
        startedAt: ins.startedAt.toISOString(),
        completedAt: ins.completedAt ? ins.completedAt.toISOString() : null,
        passedUnits: ins.lines.reduce((s, l) => s + l.passedQty, 0),
        failedUnits: ins.lines.reduce((s, l) => s + l.failedQty, 0),
      };
    });

    return {
      stats: {
        pendingCount: pending.length,
        reinspectionCount: reinspections.length,
        handoverReadyCount: handover.length,
        returnsAwaitingQc,
        quarantineLotsCount: quarantineData.lots.length,
        quarantineUnitsTotal: quarantineData.totalUnits,
        passedToday,
        failedToday,
        passRatePercent:
          passedToday + failedToday > 0
            ? Math.round((passedToday / (passedToday + failedToday)) * 1000) / 10
            : 100,
      },
      pending,
      reinspections,
      handover,
      quarantineLots: quarantineData.lots,
      history,
    };
  }

  /** Lists all warehouse SKUs currently holding quarantined units (`quarantined_qty > 0`) plus recent QC clearances. */
  async quarantineBoard() {
    const [levels, reservedMap, recentMovements] = await Promise.all([
      this.prisma.inventoryLevel.findMany({
        where: { quarantinedQty: { gt: 0 } },
        include: {
          location: { select: { code: true, name: true } },
          variant: {
            select: {
              id: true,
              sku: true,
              name: true,
              packLabel: true,
              unitsPerPack: true,
              product: { select: { id: true, name: true, brand: { select: { name: true } } } },
              stockMovements: {
                where: { kind: 'QUARANTINED' },
                orderBy: { createdAt: 'desc' },
                take: 1,
                include: { actor: { select: { fullName: true, email: true } } },
              },
            },
          },
        },
        orderBy: { quarantinedQty: 'desc' },
      }),
      this.inventory.reservedByVariant(),
      this.prisma.stockMovement.findMany({
        where: { kind: { in: ['QUARANTINED', 'RELEASED_FROM_QUARANTINE', 'MARKED_DAMAGED'] } },
        orderBy: { createdAt: 'desc' },
        take: 15,
        include: {
          actor: { select: { fullName: true, email: true } },
          variant: { select: { id: true, sku: true, name: true, product: { select: { name: true } } } },
        },
      }),
    ]);

    const lots = levels.map((lvl) => {
      const reserved = reservedMap.get(lvl.variantId) ?? 0;
      const lastHold = lvl.variant.stockMovements[0] ?? null;
      return {
        variantId: lvl.variantId,
        sku: lvl.variant.sku,
        productName: lvl.variant.product.name,
        variantName: lvl.variant.name,
        brandName: lvl.variant.product.brand?.name ?? null,
        packLabel: lvl.variant.packLabel,
        unitsPerPack: lvl.variant.unitsPerPack,
        location: lvl.location ? `${lvl.location.code} · ${lvl.location.name}` : 'WH01 Quarantine Bay',
        physicalQty: lvl.physicalQty,
        reservedQty: reserved,
        damagedQty: lvl.damagedQty,
        quarantinedQty: lvl.quarantinedQty,
        availableQty: availableStock({
          physical: lvl.physicalQty,
          reserved,
          damaged: lvl.damagedQty,
          quarantined: lvl.quarantinedQty,
        }),
        holdReason: lastHold?.reason ?? 'Held in Quarantine Bay awaiting QC inspection',
        heldBy: personName(lastHold?.actor) ?? 'Stock Manager',
        heldAt: lastHold ? lastHold.createdAt.toISOString() : lvl.updatedAt.toISOString(),
      };
    });

    const history = recentMovements.map((m) => ({
      id: m.id,
      at: m.createdAt.toISOString(),
      kind: m.kind,
      sku: m.variant.sku,
      productName: m.variant.product.name,
      quarantinedDelta: m.quarantinedDelta,
      damagedDelta: m.damagedDelta,
      reason: m.reason,
      actor: personName(m.actor) ?? 'Staff',
    }));

    return {
      lots,
      totalUnits: lots.reduce((s, l) => s + l.quarantinedQty, 0),
      history,
    };
  }

  /**
   * QC inspects and resolves quarantined units for a SKU:
   * - `releaseQty`: returns cleared units back to sellable Available stock (`RELEASED_FROM_QUARANTINE`).
   * - `damageQty`: moves rejected defective units from Quarantine to Damaged stock (`MARKED_DAMAGED`)
   *   and notifies Stock Manager via a `DAMAGED_STOCK` BusinessException for write-off.
   */
  async resolveQuarantineLot(user: AuthUser, variantId: string, dto: ResolveQuarantineLotDto) {
    const total = dto.releaseQty + dto.damageQty;
    if (total <= 0) {
      throw new BadRequestException('Enter at least 1 unit to release to sellable stock or reject as damaged');
    }

    const level = await this.prisma.inventoryLevel.findUnique({
      where: { variantId },
      include: { variant: { select: { sku: true, product: { select: { name: true } } } } },
    });
    if (!level || level.quarantinedQty <= 0) {
      throw new NotFoundException('This SKU currently has no units in quarantine');
    }
    if (total > level.quarantinedQty) {
      throw new BadRequestException(
        `Cannot resolve ${total} units; only ${level.quarantinedQty} units of ${level.variant.sku} are currently in quarantine`,
      );
    }

    const noteText = clean(dto.note) ?? 'QC quarantine inspection completed';

    await this.prisma.$transaction(
      async (tx) => {
        if (dto.releaseQty > 0) {
        await this.inventory.applyMovement(tx, {
          variantId,
          kind: 'RELEASED_FROM_QUARANTINE',
          quarantinedDelta: -dto.releaseQty,
          actorId: user.id,
          protectAvailable: false,
          reason: `QC Cleared Quarantine (+${dto.releaseQty} sellable): ${noteText}`,
        });
      }

      if (dto.damageQty > 0) {
        await this.inventory.applyMovement(tx, {
          variantId,
          kind: 'MARKED_DAMAGED',
          quarantinedDelta: -dto.damageQty,
          damagedDelta: dto.damageQty,
          actorId: user.id,
          protectAvailable: false,
          reason: `QC Rejected Quarantine (${dto.damageQty} damaged): ${noteText}`,
        });

        await tx.businessException.create({
          data: {
            area: 'STOCK',
            type: 'DAMAGED_STOCK',
            severity: dto.damageQty >= 12 ? 'HIGH' : 'MEDIUM',
            status: 'SENT_TO_DEPARTMENT',
            department: 'STOCK_MANAGER',
            title: `${level.variant.sku}: QC rejected ${dto.damageQty} quarantined units as Damaged`,
            details: `QC inspected quarantined stock of ${level.variant.product.name} (${level.variant.sku}): ${dto.releaseQty} released to sellable stock, ${dto.damageQty} marked Damaged for Stock Manager write-off. Note: ${noteText}`,
            variantId,
            expectedQty: total,
            actualQty: dto.releaseQty,
            raisedById: user.id,
            actions: {
              create: {
                actorId: user.id,
                actorRoles: [...user.roles],
                action: 'RAISED',
                note: `QC Quarantine Inspection: ${dto.damageQty} defective units moved to Damaged`,
              },
            },
          },
        });
      }

      await this.audit.record(
        {
          ...actorOf(user),
          action: 'qc.quarantine_resolved',
          entityType: 'InventoryLevel',
          entityId: variantId,
          newValues: {
            sku: level.variant.sku,
            releaseQty: dto.releaseQty,
            damageQty: dto.damageQty,
            note: noteText,
          },
        },
        tx,
        );
      },
      { maxWait: 20_000, timeout: 45_000 },
    );

    return this.quarantineBoard();
  }

  /** Loads full line-item inspection details for a specific order. */
  async orderDetail(user: AuthUser, orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        user: {
          select: {
            fullName: true,
            email: true,
            salons: { take: 1, select: { tradeName: true, branchTag: true, city: true } },
          },
        },
        items: true,
        collection: {
          include: {
            officer: { select: { id: true, fullName: true, email: true } },
            lines: true,
          },
        },
        packing: {
          include: { packedBy: { select: { id: true, fullName: true, email: true } } },
        },
        qcInspections: {
          orderBy: { startedAt: 'desc' },
          include: {
            inspector: { select: { fullName: true, email: true } },
            lines: true,
          },
        },
      },
    });
    if (!order) throw new NotFoundException('Order not found');

    const salon = order.user.salons[0];
    const latest = order.qcInspections[0] ?? null;
    const sameOfficer =
      order.packing?.packedById === user.id || order.collection?.officerId === user.id;

    return {
      orderId: order.id,
      orderNumber: orderNumber(order.number, order.placedAt),
      status: order.status,
      placedAt: order.placedAt.toISOString(),
      customer: salon?.tradeName ?? personName(order.user) ?? 'Salon Customer',
      branch: `${salon?.branchTag ? `${salon.branchTag} · ` : ''}${order.shipCity}`,
      segregationBlocked: sameOfficer,
      packing: order.packing
        ? {
            cartons: order.packing.cartons,
            sealId: order.packing.sealId,
            note: order.packing.note,
            status: order.packing.status,
            packedBy: personName(order.packing.packedBy),
          }
        : null,
      collectionOfficer: personName(order.collection?.officer),
      items: order.items.map((it) => {
        const picked =
          order.collection?.lines.find((cl) => cl.orderItemId === it.id)?.pickedQty ?? it.quantity;
        const prevLine = latest?.lines.find((ql) => ql.orderItemId === it.id);
        return {
          orderItemId: it.id,
          sku: it.sku,
          productName: it.productName,
          variantName: it.variantName,
          packLabel: it.packLabel,
          unitsPerPack: it.unitsPerPack,
          orderedQty: it.quantity,
          collectedQty: picked,
          previous: prevLine
            ? {
                passedQty: prevLine.passedQty,
                failedQty: prevLine.failedQty,
                labelOk: prevLine.labelOk,
                quantityOk: prevLine.quantityOk,
                sealOk: prevLine.sealOk,
                conditionOk: prevLine.conditionOk,
                expiryOk: prevLine.expiryOk,
                defectNote: prevLine.defectNote,
              }
            : null,
        };
      }),
      inspections: order.qcInspections.map((ins) => ({
        id: ins.id,
        reference: qcNumber(ins.number),
        result: ins.result,
        reinspection: ins.reinspection,
        stickerRef: ins.stickerRef,
        note: ins.note,
        inspector: personName(ins.inspector),
        startedAt: ins.startedAt.toISOString(),
        completedAt: ins.completedAt ? ins.completedAt.toISOString() : null,
      })),
    };
  }

  /**
   * Submits a completed QC Inspection for an order:
   * - Rejects if the same user collected or packed the order (Segregation of Duties).
   * - On PASSED: updates `Order.status = 'QC_PASSED'` and records `OrderEvent`.
   * - On FAILED:
   *   1. Unlocks `OrderPacking` (`status = 'DRAFT'`) so Stock Manager sees the order back in Order Preparation for rework.
   *   2. Moves defective failed units into Warehouse Quarantine (`QUARANTINED`) when physical stock permits, so they appear in Quarantine Lots.
   *   3. Raises a `STOCK` `BusinessException` assigned to `STOCK_MANAGER`.
   */
  async submitInspection(user: AuthUser, orderId: string, dto: SubmitQcInspectionDto) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: true,
        collection: { include: { lines: true } },
        packing: true,
        qcInspections: { orderBy: { startedAt: 'desc' }, take: 1 },
      },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (order.status !== 'PICKED') {
      if (dto.result === 'PASSED' && order.status === 'QC_PASSED') {
        return {
          inspectionId: order.qcInspections[0]?.id ?? '',
          detail: await this.orderDetail(user, orderId),
        };
      }
      throw new ConflictException(`Order is currently ${order.status}; only PICKED orders can be QC-inspected`);
    }

    if (order.packing?.packedById === user.id || order.collection?.officerId === user.id) {
      throw new ForbiddenException(
        'Segregation of Duties: the same staff member cannot prepare/pack and QC-inspect the same order',
      );
    }

    const itemMap = new Map(order.items.map((i) => [i.id, i]));
    for (const line of dto.lines) {
      const ordItem = itemMap.get(line.orderItemId);
      if (!ordItem) throw new BadRequestException('Invalid order item in QC submission');
      const maxCollected =
        order.collection?.lines.find((cl) => cl.orderItemId === line.orderItemId)?.pickedQty ??
        ordItem.quantity;
      if (line.passedQty + line.failedQty > maxCollected) {
        throw new BadRequestException(
          `Passed + failed quantity (${line.passedQty + line.failedQty}) exceeds collected quantity (${maxCollected}) for ${ordItem.sku}`,
        );
      }
      if (dto.result === 'PASSED') {
        if (line.failedQty > 0 || line.passedQty !== maxCollected) {
          throw new BadRequestException(
            `Cannot mark order QC PASSED while ${ordItem.sku} has failed units (${line.failedQty}) or unverified quantity (${line.passedQty}/${maxCollected})`,
          );
        }
        if (!(line.labelOk && line.quantityOk && line.sealOk && line.conditionOk && line.expiryOk)) {
          throw new BadRequestException(
            `Cannot mark order QC PASSED while one or more 5-point checks are unchecked for ${ordItem.sku}`,
          );
        }
      }
    }

    if (dto.result === 'FAILED') {
      const anyFailure = dto.lines.some(
        (l) => l.failedQty > 0 || !(l.labelOk && l.quantityOk && l.sealOk && l.conditionOk && l.expiryOk),
      );
      if (!anyFailure) {
        throw new BadRequestException(
          'To fail an order, enter at least 1 failed unit or uncheck the failed 5-point quality parameter',
        );
      }
    }

    const hadPriorFailure = order.qcInspections[0]?.result === 'FAILED';
    const ordNum = orderNumber(order.number, order.placedAt);
    const nowYear = new Date().getUTCFullYear();
    const systemSticker =
      dto.result === 'PASSED'
        ? `HOLO-${nowYear}-${String(order.number).padStart(4, '0')}`
        : null;

    const createdId = await this.prisma.$transaction(
      async (tx) => {
        const now = new Date();
        const inspection = await tx.qcInspection.create({
          data: {
            orderId: order.id,
            result: dto.result,
            reinspection: hadPriorFailure,
            inspectorId: user.id,
            startedAt: now,
            completedAt: now,
            stickerRef: systemSticker,
            note: clean(dto.note),
            lines: {
              create: dto.lines.map((l) => ({
                orderItemId: l.orderItemId,
                passedQty: l.passedQty,
                failedQty: l.failedQty,
                labelOk: l.labelOk,
                quantityOk: l.quantityOk,
                sealOk: l.sealOk,
                conditionOk: l.conditionOk,
                expiryOk: l.expiryOk,
                defectNote: clean(l.defectNote),
                checkedAt: now,
              })),
            },
          },
        });

        if (dto.result === 'PASSED') {
          await tx.order.update({
            where: { id: order.id },
            data: { status: 'QC_PASSED' },
          });
          await tx.orderEvent.create({
            data: {
              orderId: order.id,
              status: 'QC_PASSED',
              actorId: user.id,
              note: `QC Passed (${qcNumber(inspection.number)} · Sticker ${systemSticker})`,
            },
          });
        } else {
        // 1. Return custody of packing back to Stock Manager (Order Preparation rework)
        if (order.packing) {
          await tx.orderPacking.update({
            where: { id: order.packing.id },
            data: {
              status: 'DRAFT',
              confirmedAt: null,
              note: `[QC FAILED ${qcNumber(inspection.number)}] ${clean(dto.note) ?? 'Requires warehouse rework & re-sealing'}`,
            },
          });
        }

        // 2. Place failed defective units into Warehouse Quarantine so they appear in QC & Stock Quarantine Lots
        const quarantinedSkus: string[] = [];
        for (const l of dto.lines) {
          if (l.failedQty <= 0) continue;
          const ordItem = itemMap.get(l.orderItemId);
          if (!ordItem?.variantId) continue;
          const lvl = await tx.inventoryLevel.findUnique({ where: { variantId: ordItem.variantId } });
          const unquarantinedPhysical = (lvl?.physicalQty ?? 0) - (lvl?.damagedQty ?? 0) - (lvl?.quarantinedQty ?? 0);
          const physicalTopUp = Math.max(0, l.failedQty - unquarantinedPhysical);
          await this.inventory.applyMovement(tx, {
            variantId: ordItem.variantId,
            kind: 'QUARANTINED',
            physicalDelta: physicalTopUp,
            quarantinedDelta: l.failedQty,
            orderId: order.id,
            actorId: user.id,
            protectAvailable: false,
            reason: `QC Failed ${ordNum} (${qcNumber(inspection.number)}): ${clean(l.defectNote) ?? clean(dto.note) ?? 'Defective units moved to Quarantine'}`,
          });
          quarantinedSkus.push(`${ordItem.sku} (${l.failedQty}u)`);
        }

        // 3. Raise STOCK BusinessException so Stock Manager sees it on Dashboard & Exceptions console
        const failedUnits = dto.lines.reduce((s, l) => s + l.failedQty, 0);
        const qNote = quarantinedSkus.length > 0 ? ` Quarantined defective units: ${quarantinedSkus.join(', ')}.` : '';
        await tx.businessException.create({
          data: {
            area: 'STOCK',
            type: 'DAMAGED_STOCK',
            severity: 'HIGH',
            status: 'SENT_TO_DEPARTMENT',
            department: 'STOCK_MANAGER',
            title: `${ordNum}: Failed QC (${failedUnits} failed units) — Rework & Repack Required`,
            details: `${clean(dto.note) ?? 'QC rejected packed order; replace defective items, re-seal cartons, and resubmit from Order Preparation.'}${qNote}`,
            orderId: order.id,
            raisedById: user.id,
            actions: {
              create: {
                actorId: user.id,
                actorRoles: [...user.roles],
                action: 'RAISED',
                note: `QC Failed (${qcNumber(inspection.number)}) — custody returned to Stock Manager`,
              },
            },
          },
        });
      }

      await this.audit.record(
        {
          ...actorOf(user),
          action: `qc.inspection_${dto.result.toLowerCase()}`,
          entityType: 'QcInspection',
          entityId: inspection.id,
          newValues: { orderNumber: ordNum, result: dto.result, stickerRef: systemSticker },
        },
        tx,
      );

        return inspection.id;
      },
      { maxWait: 20_000, timeout: 45_000 },
    );

    return { inspectionId: createdId, detail: await this.orderDetail(user, orderId) };
  }

  /** Assigned goals and history for Quality Control staff (`GET /staff/qc/goals`). */
  async myGoals(user: AuthUser) {
    const [goals, qcPassedCount] = await Promise.all([
      this.prisma.goal.findMany({
        where: {
          OR: [{ assigneeId: user.id }, { scope: 'TEAM', role: { in: user.roles } }],
        },
        orderBy: [{ status: 'asc' }, { deadline: 'asc' }],
        include: {
          createdBy: { select: { fullName: true, email: true } },
          revisions: {
            orderBy: { createdAt: 'desc' },
            include: { changedBy: { select: { fullName: true, email: true } } },
          },
        },
      }),
      this.prisma.qcInspection.count({ where: { inspectorId: user.id, result: 'PASSED' } }),
    ]);

    const now = new Date();
    const items = goals.map((g) => {
      const liveValue = g.resultValue ?? qcPassedCount;
      const isOverdue = g.status === 'ACTIVE' && g.deadline < now;
      const progressPct = g.target > 0 ? Math.min(100, Math.round((liveValue / g.target) * 100)) : 0;
      return {
        id: g.id,
        reference: `GL-${String(g.number).padStart(5, '0')}`,
        name: g.name,
        description: g.description,
        scope: g.scope,
        role: g.role,
        metric: g.metric,
        target: g.target,
        current: liveValue,
        progressPercent: progressPct,
        startDate: g.startDate.toISOString(),
        deadline: g.deadline.toISOString(),
        reviewPeriod: g.reviewPeriod,
        instructions: g.instructions,
        status: isOverdue ? 'OVERDUE' : g.status,
        closedAt: g.closedAt ? g.closedAt.toISOString() : null,
        feedback: g.feedback,
        assignedBy: personName(g.createdBy) ?? 'Main Owner',
        revisions: g.revisions.map((rev) => ({
          id: rev.id,
          reason: rev.reason,
          changedBy: personName(rev.changedBy) ?? 'Owner',
          at: rev.createdAt.toISOString(),
        })),
      };
    });

    const active = items.filter((g) => g.status === 'ACTIVE').length;
    const overdue = items.filter((g) => g.status === 'OVERDUE').length;
    const completed = items.filter((g) => g.status === 'COMPLETED').length;
    const missed = items.filter((g) => g.status === 'NOT_COMPLETED').length;

    return {
      items,
      summary: {
        active,
        overdue,
        completed,
        missed,
        total: items.length,
        completionPercent: completed + missed > 0 ? Math.round((completed / (completed + missed)) * 100) : 100,
      },
    };
  }
}
