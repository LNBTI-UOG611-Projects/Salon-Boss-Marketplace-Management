import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  orderNumber,
  packsOf,
  type CollectionBoardDto,
  type OrderCollectionDto,
  type PackingOrderDto,
  type PreparationBoardDto,
} from '@bossone/shared';
import type { AuthUser } from '../auth/auth-user';
import { AuditService } from '../audit/audit.service';
import { actorOf, clean, colomboDayStart, colomboToday, personName } from '../common/actor';
import { PrismaService } from '../prisma/prisma.service';
import type { SaveCollectionDto, SavePackingDto } from './dto';

/** Formats collection reference as COL-2026-0001. */
export function collectionNumber(num: number, createdAt: Date): string {
  return `COL-${createdAt.getUTCFullYear()}-${String(num).padStart(4, '0')}`;
}

/**
 * Warehouse Order Fulfilment Service:
 * - Stage 1 (UI02 Reservations & Orders): Pick & record physical units collected per customer order (`OrderCollection`).
 *   Confirming a collection transitions the `Order` to `PICKED` and automatically escalates any line shortage
 *   (`pickedQty < orderedQty`) as a `BusinessException` for Owner & Accountant visibility.
 * - Stage 2 (UI05 Order Preparation & Packing): Record master cartons, tamper seal ID, and packing notes (`OrderPacking`),
 *   then confirm custody handoff so Quality Control (`QcModule`) can inspect the sealed parcel.
 */
@Injectable()
export class WarehouseFulfilmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /* ========================================================================
   * 1. Order Stock Collection (Reservations & Orders)
   * ======================================================================== */

  async collectionBoard(q?: string): Promise<CollectionBoardDto> {
    const [openOrders, collections] = await Promise.all([
      this.prisma.order.findMany({
        where: { status: { in: ['PLACED', 'PICKED', 'QC_PASSED'] } },
        orderBy: { placedAt: 'desc' },
        take: 60,
        include: {
          user: {
            select: {
              fullName: true,
              email: true,
              salons: { take: 1, select: { tradeName: true, branchTag: true, city: true } },
            },
          },
          collection: { select: { id: true, status: true } },
        },
      }),
      this.prisma.orderCollection.findMany({
        orderBy: { createdAt: 'desc' },
        take: 60,
        include: {
          officer: { select: { fullName: true, email: true } },
          order: {
            select: {
              id: true,
              number: true,
              placedAt: true,
              status: true,
              shipCity: true,
              shipLabel: true,
              user: {
                select: {
                  fullName: true,
                  email: true,
                  salons: { take: 1, select: { tradeName: true, branchTag: true, city: true } },
                },
              },
            },
          },
          lines: {
            include: {
              orderItem: {
                select: {
                  id: true,
                  sku: true,
                  productName: true,
                  variantName: true,
                  packLabel: true,
                  unitsPerPack: true,
                  unitPrice: true,
                  variant: { select: { moq: true } },
                },
              },
            },
          },
          evidence: { orderBy: { createdAt: 'asc' } },
        },
      }),
    ]);

    const mappedCollections = collections.map((c) => this.mapCollection(c));
    const term = q?.trim().toLowerCase();

    const awaiting = openOrders
      .filter((o) => o.status === 'PLACED' && o.collection?.status !== 'CONFIRMED')
      .map((o) => {
        const salon = o.user.salons[0];
        return {
          orderId: o.id,
          orderNumber: orderNumber(o.number, o.placedAt),
          customer: salon?.tradeName ?? personName(o.user),
          branch: salon?.branchTag ?? o.shipCity,
          placedAt: o.placedAt.toISOString(),
          status: o.status,
          units: o.unitCount,
          lines: o.itemCount,
          collectionId: o.collection?.id ?? null,
          collectionStatus: o.collection?.status ?? null,
        };
      });

    const filteredRecords = term
      ? mappedCollections.filter((c) =>
          `${c.orderNumber} ${c.reference} ${c.customer ?? ''} ${c.billRef ?? ''}`.toLowerCase().includes(term),
        )
      : mappedCollections;

    const filteredAwaiting = term
      ? awaiting.filter((a) => `${a.orderNumber} ${a.customer ?? ''} ${a.branch}`.toLowerCase().includes(term))
      : awaiting;

    const todayStart = colomboDayStart(colomboToday());
    const todayConfirmed = mappedCollections.filter(
      (c) => c.status === 'CONFIRMED' && c.confirmedAt && new Date(c.confirmedAt) >= todayStart,
    );
    const unitsToday = todayConfirmed.reduce((s, c) => s + c.totals.picked, 0);
    const packsToday = todayConfirmed.reduce(
      (s, c) =>
        s + c.lines.reduce((acc, l) => acc + Math.floor(packsOf(l.pickedQty, l.unitsPerPack) ?? 0), 0),
      0,
    );
    const shortFlagged = mappedCollections.reduce((s, c) => s + c.totals.shortLines, 0);
    const confirmedAll = mappedCollections.filter((c) => c.status === 'CONFIRMED');
    const documented = confirmedAll.filter((c) => !!c.billRef).length;

    return {
      awaiting: filteredAwaiting,
      records: filteredRecords,
      stats: {
        awaiting: awaiting.length,
        unitsToday,
        packsToday,
        shortFlagged,
        documentedPercent: confirmedAll.length > 0 ? Math.round((documented / confirmedAll.length) * 1000) / 10 : 100,
      },
    };
  }

  /** Gets or initializes order items for starting/editing a collection on one order. */
  async getOrderForCollection(orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: { include: { variant: { select: { moq: true } } } },
        user: {
          select: {
            fullName: true,
            email: true,
            salons: { take: 1, select: { tradeName: true, branchTag: true, city: true } },
          },
        },
        collection: { include: { lines: true } },
      },
    });
    if (!order) throw new NotFoundException('Order not found');
    const salon = order.user.salons[0];
    return {
      orderId: order.id,
      orderNumber: orderNumber(order.number, order.placedAt),
      customer: salon?.tradeName ?? personName(order.user),
      branch: salon?.branchTag ?? order.shipCity,
      status: order.status,
      placedAt: order.placedAt.toISOString(),
      billRef: order.collection?.billRef ?? `WH-BILL-${String(9000 + order.number)}`,
      note: order.collection?.note ?? '',
      collectionId: order.collection?.id ?? null,
      collectionStatus: order.collection?.status ?? null,
      items: order.items.map((it) => {
        const existing = order.collection?.lines.find((l) => l.orderItemId === it.id);
        return {
          orderItemId: it.id,
          sku: it.sku,
          productName: it.productName,
          variantName: it.variantName,
          packLabel: it.packLabel,
          unitsPerPack: it.unitsPerPack,
          moq: it.variant?.moq ?? null,
          unitPrice: it.unitPrice.toFixed(2),
          orderedQty: it.quantity,
          pickedQty: existing ? existing.pickedQty : it.quantity,
          note: existing?.note ?? null,
        };
      }),
    };
  }

  /** Saves a DRAFT collection record for an order. */
  async saveCollectionDraft(user: AuthUser, dto: SaveCollectionDto): Promise<OrderCollectionDto> {
    const order = await this.prisma.order.findUnique({
      where: { id: dto.orderId },
      include: { items: true, collection: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (order.collection?.status === 'CONFIRMED') {
      throw new ConflictException('Order collection is already confirmed and locked');
    }

    const itemMap = new Map(order.items.map((i) => [i.id, i]));
    for (const line of dto.lines) {
      const item = itemMap.get(line.orderItemId);
      if (!item) throw new BadRequestException('Invalid order line item');
      if (line.pickedQty > item.quantity) {
        throw new BadRequestException(`Picked quantity (${line.pickedQty}) cannot exceed ordered quantity (${item.quantity}) for ${item.sku}`);
      }
    }

    const collectionId = await this.prisma.$transaction(async (tx) => {
      if (order.collection) {
        await tx.orderCollectionLine.deleteMany({ where: { collectionId: order.collection.id } });
        const updated = await tx.orderCollection.update({
          where: { id: order.collection.id },
          data: {
            billRef: clean(dto.billRef),
            note: clean(dto.note),
            officerId: user.id,
            lines: {
              create: dto.lines.map((l) => ({
                orderItemId: l.orderItemId,
                orderedQty: itemMap.get(l.orderItemId)!.quantity,
                pickedQty: l.pickedQty,
                note: clean(l.note),
              })),
            },
          },
        });
        return updated.id;
      }

      const created = await tx.orderCollection.create({
        data: {
          orderId: order.id,
          billRef: clean(dto.billRef) ?? `WH-BILL-${String(9000 + order.number)}`,
          note: clean(dto.note),
          status: 'DRAFT',
          officerId: user.id,
          lines: {
            create: dto.lines.map((l) => ({
              orderItemId: l.orderItemId,
              orderedQty: itemMap.get(l.orderItemId)!.quantity,
              pickedQty: l.pickedQty,
              note: clean(l.note),
            })),
          },
        },
      });
      return created.id;
    });

    return this.getCollection(collectionId);
  }

  /**
   * Confirms an OrderCollection:
   * - Marks collection `CONFIRMED`
   * - Moves order status from `PLACED` -> `PICKED` and appends an `OrderEvent`
   * - Automatically raises a `BusinessException` (`COLLECTION_SHORTAGE`) for any short-picked SKU
   */
  async confirmCollection(user: AuthUser, collectionId: string): Promise<OrderCollectionDto> {
    const col = await this.prisma.orderCollection.findUnique({
      where: { id: collectionId },
      include: {
        order: true,
        lines: { include: { orderItem: true } },
      },
    });
    if (!col) throw new NotFoundException('Order collection not found');
    if (col.status === 'CONFIRMED') throw new ConflictException('Collection already confirmed');

    const ordNum = orderNumber(col.order.number, col.order.placedAt);

    await this.prisma.$transaction(async (tx) => {
      await tx.orderCollection.update({
        where: { id: collectionId },
        data: { status: 'CONFIRMED', confirmedAt: new Date() },
      });

      if (col.order.status === 'PLACED') {
        await tx.order.update({
          where: { id: col.orderId },
          data: { status: 'PICKED' },
        });
        await tx.orderEvent.create({
          data: {
            orderId: col.orderId,
            status: 'PICKED',
            actorId: user.id,
            note: `Stock collected (${col.billRef ?? 'Warehouse Bill'})`,
          },
        });
      }

      for (const line of col.lines) {
        if (line.pickedQty < line.orderedQty) {
          const short = line.orderedQty - line.pickedQty;
          await tx.businessException.create({
            data: {
              area: 'STOCK',
              type: 'COLLECTION_SHORTAGE',
              severity: short >= 12 ? 'CRITICAL' : 'HIGH',
              status: 'OWNER_DECISION_REQUIRED',
              department: 'STOCK_MANAGER',
              title: `${line.orderItem.sku}: Collection shortage (-${short} units) on ${ordNum}`,
              details: `Ordered ${line.orderedQty} units of ${line.orderItem.productName}; collected ${line.pickedQty} units.${line.note ? ` Officer note: ${line.note}` : ''}`,
              variantId: line.orderItem.variantId,
              orderId: col.orderId,
              expectedQty: line.orderedQty,
              actualQty: line.pickedQty,
              raisedById: user.id,
              actions: {
                create: {
                  actorId: user.id,
                  actorRoles: [...user.roles],
                  action: 'RAISED',
                  note: `Auto-raised during order collection for ${ordNum}`,
                },
              },
            },
          });
        }
      }

      await this.audit.record(
        {
          ...actorOf(user),
          action: 'warehouse.collection_confirm',
          entityType: 'OrderCollection',
          entityId: collectionId,
          newValues: { orderNumber: ordNum, lines: col.lines.length },
        },
        tx,
      );
    });

    return this.getCollection(collectionId);
  }

  async getCollection(id: string): Promise<OrderCollectionDto> {
    const c = await this.prisma.orderCollection.findUnique({
      where: { id },
      include: {
        officer: { select: { fullName: true, email: true } },
        order: {
          select: {
            id: true,
            number: true,
            placedAt: true,
            status: true,
            shipCity: true,
            shipLabel: true,
            user: {
              select: {
                fullName: true,
                email: true,
                salons: { take: 1, select: { tradeName: true, branchTag: true, city: true } },
              },
            },
          },
        },
        lines: {
          include: {
            orderItem: {
              select: {
                id: true,
                sku: true,
                productName: true,
                variantName: true,
                packLabel: true,
                unitsPerPack: true,
                unitPrice: true,
                variant: { select: { moq: true } },
              },
            },
          },
        },
        evidence: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!c) throw new NotFoundException('Collection record not found');
    return this.mapCollection(c);
  }

  /* ========================================================================
   * 2. Order Preparation & Packing (UI05 -> QC Handoff)
   * ======================================================================== */

  async preparationBoard(q?: string) {
    const orders = await this.prisma.order.findMany({
      where: { status: { in: ['PICKED', 'QC_PASSED'] } },
      orderBy: { placedAt: 'desc' },
      take: 40,
      include: {
        user: {
          select: {
            fullName: true,
            email: true,
            salons: { take: 1, select: { tradeName: true, branchTag: true, city: true } },
          },
        },
        items: {
          include: { variant: { select: { moq: true } } },
        },
        collection: {
          include: {
            officer: { select: { fullName: true, email: true } },
            order: {
              select: {
                id: true,
                number: true,
                placedAt: true,
                status: true,
                shipCity: true,
                shipLabel: true,
                user: {
                  select: {
                    fullName: true,
                    email: true,
                    salons: { take: 1, select: { tradeName: true, branchTag: true, city: true } },
                  },
                },
              },
            },
            lines: {
              include: {
                orderItem: {
                  select: {
                    id: true,
                    sku: true,
                    productName: true,
                    variantName: true,
                    packLabel: true,
                    unitsPerPack: true,
                    unitPrice: true,
                    variant: { select: { moq: true } },
                  },
                },
              },
            },
            evidence: { orderBy: { createdAt: 'asc' } },
          },
        },
        packing: {
          include: {
            packedBy: { select: { fullName: true, email: true } },
            evidence: { orderBy: { createdAt: 'asc' } },
          },
        },
        qcInspections: {
          orderBy: { startedAt: 'desc' },
          take: 1,
          select: { result: true, stickerRef: true, note: true, completedAt: true },
        },
      },
    });

    const mapped = orders.map((o) => {
      const salon = o.user.salons[0];
      const collection = o.collection ? this.mapCollection(o.collection) : null;
      const packing = o.packing
        ? {
            id: o.packing.id,
            cartons: o.packing.cartons,
            sealId: o.packing.sealId,
            note: o.packing.note,
            status: o.packing.status,
            packedBy: personName(o.packing.packedBy) ?? 'Stock Officer',
            confirmedAt: o.packing.confirmedAt ? o.packing.confirmedAt.toISOString() : null,
            evidence: o.packing.evidence.map((e) => ({
              id: e.id,
              url: null,
              fileName: e.fileName,
              mimeType: e.mimeType,
              size: e.size,
              caption: e.caption,
              at: e.createdAt.toISOString(),
            })),
          }
        : null;

      const readiness = [
        { key: 'COLLECTION_CONFIRMED', done: collection?.status === 'CONFIRMED' || o.status === 'PICKED' },
        { key: 'CARTONS_RECORDED', done: (packing?.cartons ?? 1) >= 1 },
        { key: 'SEAL_APPLIED', done: !!packing?.sealId },
      ];

      const latestQc = o.qcInspections[0] ?? null;

      return {
        orderId: o.id,
        orderNumber: orderNumber(o.number, o.placedAt),
        customer: salon?.tradeName ?? personName(o.user),
        branch: `${salon?.branchTag ? `${salon.branchTag} · ` : ''}${o.shipCity}`,
        placedAt: o.placedAt.toISOString(),
        status: o.status,
        units: o.unitCount,
        lines: o.itemCount,
        collection,
        packing,
        readiness,
        canSendToQc: o.status === 'PICKED' && packing?.status !== 'CONFIRMED',
        latestQc: latestQc
          ? {
              result: latestQc.result,
              stickerRef: latestQc.stickerRef,
              note: latestQc.note,
              completedAt: latestQc.completedAt ? latestQc.completedAt.toISOString() : null,
            }
          : null,
      };
    });

    const term = q?.trim().toLowerCase();
    const filtered = term
      ? mapped.filter((o) => `${o.orderNumber} ${o.customer ?? ''} ${o.branch}`.toLowerCase().includes(term))
      : mapped;

    const todayStart = colomboDayStart(colomboToday());
    const awaiting = mapped.filter((o) => o.status === 'PICKED' && o.packing?.status !== 'CONFIRMED').length;
    const packedToday = mapped.filter(
      (o) => o.packing?.confirmedAt && new Date(o.packing.confirmedAt) >= todayStart,
    ).length;
    const shortResolved = mapped.filter((o) => (o.collection?.totals.shortLines ?? 0) > 0).length;

    return {
      orders: filtered,
      stats: {
        awaiting,
        packedToday,
        sentToQcToday: packedToday,
        shortResolved,
      },
    };
  }

  /** Saves or confirms packing (cartons, tamper seal ID, notes) and marks the order ready in the QC queue. */
  async saveAndConfirmPacking(
    user: AuthUser,
    orderId: string,
    dto: SavePackingDto,
    confirm: boolean,
  ) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { packing: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (order.packing?.status === 'CONFIRMED' && confirm) {
      throw new ConflictException('Order packing is already confirmed and transferred to QC');
    }

    const seal = clean(dto.sealId) ?? `SEAL-WH01-${String(1000 + order.number)}`;
    const status = confirm ? 'CONFIRMED' : 'DRAFT';

    await this.prisma.$transaction(async (tx) => {
      const packed = await tx.orderPacking.upsert({
        where: { orderId },
        update: {
          cartons: dto.cartons,
          sealId: seal,
          note: clean(dto.note),
          status,
          packedById: user.id,
          confirmedAt: confirm ? new Date() : null,
        },
        create: {
          orderId,
          cartons: dto.cartons,
          sealId: seal,
          note: clean(dto.note),
          status,
          packedById: user.id,
          confirmedAt: confirm ? new Date() : null,
        },
      });

      if (confirm) {
        await this.audit.record(
          {
            ...actorOf(user),
            action: 'warehouse.packing_handoff_qc',
            entityType: 'OrderPacking',
            entityId: packed.id,
            newValues: {
              orderId,
              orderNumber: orderNumber(order.number, order.placedAt),
              cartons: dto.cartons,
              sealId: seal,
            },
          },
          tx,
        );
      }
    });

    const board = await this.preparationBoard();
    return board.orders.find((o) => o.orderId === orderId) ?? null;
  }

  private mapCollection(c: {
    id: string;
    number: number;
    orderId: string;
    billRef: string | null;
    billPath: string | null;
    status: 'DRAFT' | 'CONFIRMED';
    note: string | null;
    confirmedAt: Date | null;
    createdAt: Date;
    officer: { fullName: string | null; email: string | null };
    order: {
      id: string;
      number: number;
      placedAt: Date;
      status: string;
      shipCity: string;
      shipLabel: string;
      user: {
        fullName: string | null;
        email: string | null;
        salons: { tradeName: string; branchTag: string | null; city: string }[];
      };
    };
    lines: {
      orderItemId: string;
      orderedQty: number;
      pickedQty: number;
      note: string | null;
      orderItem: {
        id: string;
        sku: string;
        productName: string;
        variantName: string;
        packLabel: string | null;
        unitsPerPack: number | null;
        unitPrice: { toString(): string; toFixed(n: number): string };
        variant: { moq: number } | null;
      };
    }[];
    evidence: {
      id: string;
      fileName: string;
      mimeType: string;
      size: number;
      caption: string | null;
      createdAt: Date;
    }[];
  }): OrderCollectionDto {
    const salon = c.order.user.salons[0];
    const lines = c.lines.map((l) => ({
      orderItemId: l.orderItemId,
      sku: l.orderItem.sku,
      productName: l.orderItem.productName,
      variantName: l.orderItem.variantName,
      packLabel: l.orderItem.packLabel,
      unitsPerPack: l.orderItem.unitsPerPack,
      moq: l.orderItem.variant?.moq ?? null,
      unitPrice: l.orderItem.unitPrice.toFixed(2),
      orderedQty: l.orderedQty,
      pickedQty: l.pickedQty,
      note: l.note,
      difference: l.pickedQty - l.orderedQty,
    }));

    const ordered = lines.reduce((s, l) => s + l.orderedQty, 0);
    const picked = lines.reduce((s, l) => s + l.pickedQty, 0);
    const shortUnits = lines.reduce((s, l) => s + Math.max(0, l.orderedQty - l.pickedQty), 0);
    const shortLines = lines.filter((l) => l.pickedQty < l.orderedQty).length;
    const value = lines.reduce((s, l) => s + Number(l.unitPrice) * l.pickedQty, 0);

    return {
      id: c.id,
      reference: collectionNumber(c.number, c.createdAt),
      orderId: c.orderId,
      orderNumber: orderNumber(c.order.number, c.order.placedAt),
      customer: salon?.tradeName ?? personName(c.order.user),
      branch: salon?.branchTag ?? c.order.shipCity,
      placedAt: c.order.placedAt.toISOString(),
      orderStatus: c.order.status,
      billRef: c.billRef,
      billUrl: c.billPath,
      status: c.status,
      note: c.note,
      officer: personName(c.officer) ?? 'Stock Officer',
      confirmedAt: c.confirmedAt ? c.confirmedAt.toISOString() : null,
      lines,
      evidence: c.evidence.map((e) => ({
        id: e.id,
        url: null,
        fileName: e.fileName,
        mimeType: e.mimeType,
        size: e.size,
        caption: e.caption,
        at: e.createdAt.toISOString(),
      })),
      totals: {
        ordered,
        picked,
        shortUnits,
        shortLines,
        value: value.toFixed(2),
      },
    };
  }
}
