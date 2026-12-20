import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { orderNumber } from '@bossone/shared';
import type { AuthUser } from '../auth/auth-user';
import { AuditService } from '../audit/audit.service';
import { actorOf, clean, colomboDayStart, colomboToday, personName } from '../common/actor';
import { PrismaService } from '../prisma/prisma.service';
import type { SubmitQcInspectionDto } from './dto';

/** Formats running QC inspection number as QC-00012. */
export function qcNumber(num: number): string {
  return `QC-${String(num).padStart(5, '0')}`;
}

/**
 * Quality Controller Service (Workflow 7).
 *
 * Enforces Segregation of Duties:
 * The staff member who collected (`OrderCollection.officerId`) or packed (`OrderPacking.packedById`)
 * an order is strictly prohibited from completing the QC inspection for that same order.
 */
@Injectable()
export class QcService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Returns the complete QC operational board: pending orders, reinspections, handover queue, and history. */
  async board(user: AuthUser) {
    const todayStart = colomboDayStart(colomboToday());

    const [orders, inspections, returnsAwaitingQc] = await Promise.all([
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
    ]);

    const mappedOrders = orders.map((o) => {
      const salon = o.user.salons[0];
      const latestQc = o.qcInspections[0] ?? null;
      const sameOfficer =
        o.packing?.packedById === user.id || o.collection?.officerId === user.id;

      return {
        orderId: o.id,
        orderNumber: orderNumber(o.number, o.placedAt),
        customer: salon?.tradeName ?? personName(o.user) ?? 'Salon Customer',
        branch: salon?.branchTag ?? o.shipCity,
        status: o.status,
        placedAt: o.placedAt.toISOString(),
        units: o.unitCount,
        lines: o.itemCount,
        packed: o.packing?.status === 'CONFIRMED',
        cartons: o.packing?.cartons ?? 1,
        sealId: o.packing?.sealId ?? null,
        packedBy: personName(o.packing?.packedBy) ?? personName(o.collection?.officer),
        isReinspection: latestQc?.result === 'FAILED',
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

    const pending = mappedOrders.filter((o) => o.status === 'PICKED' && !o.isReinspection);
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
      history,
    };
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
   * - Validates passed + failed quantities against collected quantities.
   * - On PASSED: updates `Order.status = 'QC_PASSED'` and records `OrderEvent`.
   * - On FAILED: keeps `Order.status = 'PICKED'` and raises a `BusinessException` for Stock Manager rework.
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
      throw new ConflictException(`Order is currently ${order.status}; only PICKED orders can be QC-inspected`);
    }

    // Segregation of Duties rule (packages/shared/src/roles.ts)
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
      if (dto.result === 'PASSED' && line.failedQty > 0) {
        throw new BadRequestException('Cannot mark overall order QC PASSED while one or more lines have failed units');
      }
    }

    const hadPriorFailure = order.qcInspections[0]?.result === 'FAILED';
    const ordNum = orderNumber(order.number, order.placedAt);
    const sticker = clean(dto.stickerRef) ?? (dto.result === 'PASSED' ? `QC-STK-${order.number}` : null);

    const createdId = await this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const inspection = await tx.qcInspection.create({
        data: {
          orderId: order.id,
          result: dto.result,
          reinspection: hadPriorFailure,
          inspectorId: user.id,
          startedAt: now,
          completedAt: now,
          stickerRef: sticker,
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
            note: `QC Passed (${qcNumber(inspection.number)}${sticker ? ` · Sticker ${sticker}` : ''})`,
          },
        });
      } else {
        const failedUnits = dto.lines.reduce((s, l) => s + l.failedQty, 0);
        await tx.businessException.create({
          data: {
            area: 'ORDERS',
            type: 'QC_FAILURE_REPEATED',
            severity: 'HIGH',
            status: 'SENT_TO_DEPARTMENT',
            department: 'STOCK_MANAGER',
            title: `${ordNum}: Failed QC inspection (${failedUnits} defective/mismatched units)`,
            details: clean(dto.note) ?? 'QC rejected packed order; requires warehouse repacking and reinspection.',
            orderId: order.id,
            raisedById: user.id,
            actions: {
              create: {
                actorId: user.id,
                actorRoles: [...user.roles],
                action: 'RAISED',
                note: `QC Failed (${qcNumber(inspection.number)})`,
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
          newValues: { orderNumber: ordNum, result: dto.result, stickerRef: sticker },
        },
        tx,
      );

      return inspection.id;
    });

    return { inspectionId: createdId, detail: await this.orderDetail(user, orderId) };
  }
}
