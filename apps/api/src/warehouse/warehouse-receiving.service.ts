import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { packsOf, type ReceivingBoardDto, type StockReceiptDto } from '@bossone/shared';
import type { AuthUser } from '../auth/auth-user';
import { AuditService } from '../audit/audit.service';
import { actorOf, clean, colomboDayStart, colomboToday, personName } from '../common/actor';
import { InventoryService } from '../inventory/inventory.service';
import { PrismaService } from '../prisma/prisma.service';
import type { SaveReceiptDto } from './dto';

/** Formats running receipt number as GRN-2026-0001. */
export function grnNumber(num: number, createdAt: Date): string {
  return `GRN-${createdAt.getUTCFullYear()}-${String(num).padStart(4, '0')}`;
}

/**
 * Inbound & Receiving Service (UI02 - Goods Received Notes).
 *
 * Workflow:
 * 1. Stock Manager creates/saves a DRAFT receipt recording documented vs physically counted units.
 * 2. When confirmed (`confirmReceipt`), every line with `actualQty > 0` increases `InventoryLevel.physicalQty`
 *    via `InventoryService.applyMovement` (writing an immutable `StockMovement` of kind `RECEIVED`).
 * 3. Any discrepancy (`actualQty !== documentedQty`) automatically raises a `BusinessException` for Owner oversight.
 */
@Injectable()
export class WarehouseReceivingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventory: InventoryService,
    private readonly audit: AuditService,
  ) {}

  /** Returns the full Inbound Receiving board: all receipts + today's KPI summary. */
  async board(source?: string, q?: string): Promise<ReceivingBoardDto> {
    const receipts = await this.prisma.stockReceipt.findMany({
      where: source && source !== 'ALL' ? { source: source as 'EXTERNAL_PO' | 'OWNER_HUB' | 'INTERNAL_TRANSFER' } : {},
      orderBy: { createdAt: 'desc' },
      take: 60,
      include: {
        receivedBy: { select: { fullName: true, email: true } },
        location: { select: { code: true, name: true } },
        lines: {
          include: {
            variant: {
              select: {
                id: true,
                sku: true,
                name: true,
                packLabel: true,
                unitsPerPack: true,
                product: { select: { name: true } },
              },
            },
          },
        },
        evidence: { orderBy: { createdAt: 'asc' } },
      },
    });

    const mapped = receipts.map((r) => this.mapReceipt(r));
    const term = q?.trim().toLowerCase();
    const filtered = term
      ? mapped.filter((r) =>
          `${r.reference} ${r.consignor} ${r.documentRef ?? ''} ${r.lines.map((l) => `${l.sku} ${l.productName}`).join(' ')}`
            .toLowerCase()
            .includes(term),
        )
      : mapped;

    const todayStart = colomboDayStart(colomboToday());
    const todayRows = mapped.filter((r) => new Date(r.createdAt) >= todayStart);
    const todayUnits = todayRows.reduce((sum, r) => sum + r.totals.actual, 0);
    const todayPacks = todayRows.reduce(
      (sum, r) =>
        sum +
        r.lines.reduce((acc, l) => acc + Math.floor(packsOf(l.actualQty, l.unitsPerPack) ?? 0), 0),
      0,
    );
    const variances = mapped.filter((r) => r.totals.variance !== 0).length;
    const confirmed = mapped.filter((r) => r.status === 'CONFIRMED');
    const documentedCount = confirmed.filter((r) => !!r.documentRef).length;

    return {
      rows: filtered,
      today: {
        receipts: todayRows.length,
        units: todayUnits,
        packs: todayPacks,
      },
      variances,
      documentedPercent: confirmed.length > 0 ? Math.round((documentedCount / confirmed.length) * 100) : 100,
    };
  }

  /** Creates a new DRAFT receipt or updates an existing DRAFT receipt. */
  async saveDraft(user: AuthUser, dto: SaveReceiptDto): Promise<StockReceiptDto> {
    if (!clean(dto.consignor)) throw new BadRequestException('Supplier / consignor name is required');

    // Verify all variants exist
    const variantIds = [...new Set(dto.lines.map((l) => l.variantId))];
    const foundVariants = await this.prisma.productVariant.count({ where: { id: { in: variantIds } } });
    if (foundVariants !== variantIds.length) {
      throw new BadRequestException('One or more selected SKU variants do not exist');
    }

    if (dto.id) {
      const existing = await this.prisma.stockReceipt.findUnique({ where: { id: dto.id } });
      if (!existing) throw new NotFoundException('GRN receipt not found');
      if (existing.status === 'CONFIRMED') {
        throw new ConflictException('Confirmed GRN receipts are locked and cannot be edited');
      }

      await this.prisma.$transaction(async (tx) => {
        await tx.stockReceiptLine.deleteMany({ where: { receiptId: existing.id } });
        await tx.stockReceipt.update({
          where: { id: existing.id },
          data: {
            source: dto.source,
            consignor: dto.consignor.trim(),
            reference: clean(dto.reference),
            locationId: dto.locationId ?? null,
            note: clean(dto.note),
            lines: {
              create: dto.lines.map((l) => ({
                variantId: l.variantId,
                documentedQty: l.documentedQty,
                actualQty: l.actualQty,
                note: clean(l.note),
              })),
            },
          },
        });
      });
      return this.getOne(existing.id);
    }

    const created = await this.prisma.stockReceipt.create({
      data: {
        source: dto.source,
        consignor: dto.consignor.trim(),
        reference: clean(dto.reference),
        locationId: dto.locationId ?? null,
        note: clean(dto.note),
        status: 'DRAFT',
        receivedById: user.id,
        lines: {
          create: dto.lines.map((l) => ({
            variantId: l.variantId,
            documentedQty: l.documentedQty,
            actualQty: l.actualQty,
            note: clean(l.note),
          })),
        },
      },
    });

    return this.getOne(created.id);
  }

  /**
   * Confirms a DRAFT GRN receipt:
   * - Locks the receipt as CONFIRMED
   * - Adds physically counted units (`actualQty`) to `InventoryLevel` via `StockMovement` (`RECEIVED`)
   * - Raises a `BusinessException` automatically for any line with a quantity deficit/surplus
   */
  async confirmReceipt(user: AuthUser, id: string): Promise<StockReceiptDto> {
    const receipt = await this.prisma.stockReceipt.findUnique({
      where: { id },
      include: {
        lines: { include: { variant: { select: { sku: true, product: { select: { name: true } } } } } },
      },
    });
    if (!receipt) throw new NotFoundException('GRN receipt not found');
    if (receipt.status === 'CONFIRMED') throw new ConflictException('Receipt is already confirmed');
    if (receipt.lines.length === 0) throw new BadRequestException('Cannot confirm an empty receipt');

    const grnRef = grnNumber(receipt.number, receipt.createdAt);

    await this.prisma.$transaction(async (tx) => {
      await tx.stockReceipt.update({
        where: { id },
        data: { status: 'CONFIRMED', confirmedAt: new Date() },
      });

      for (const line of receipt.lines) {
        if (line.actualQty > 0) {
          await this.inventory.applyMovement(tx, {
            variantId: line.variantId,
            kind: 'RECEIVED',
            physicalDelta: line.actualQty,
            reason: `Inbound ${grnRef} (${receipt.consignor}${receipt.reference ? ` · ${receipt.reference}` : ''})`,
            actorId: user.id,
          });
        }

        if (receipt.locationId) {
          await tx.inventoryLevel.updateMany({
            where: { variantId: line.variantId, locationId: null },
            data: { locationId: receipt.locationId },
          });
        }

        // Auto-escalate dock receiving discrepancy to BusinessException
        if (line.actualQty !== line.documentedQty) {
          const diff = line.actualQty - line.documentedQty;
          await tx.businessException.create({
            data: {
              area: 'STOCK',
              type: 'BILL_QUANTITY_DIFFERENCE',
              severity: Math.abs(diff) >= 12 ? 'HIGH' : 'MEDIUM',
              status: 'OWNER_DECISION_REQUIRED',
              department: 'STOCK_MANAGER',
              title: `${line.variant.sku}: Inbound ${grnRef} variance (${diff > 0 ? `+${diff}` : diff} units)`,
              details: `Consignor ${receipt.consignor} documented ${line.documentedQty} units of ${line.variant.product.name}, physically counted ${line.actualQty} units.${line.note ? ` Note: ${line.note}` : ''}`,
              variantId: line.variantId,
              expectedQty: line.documentedQty,
              actualQty: line.actualQty,
              raisedById: user.id,
              actions: {
                create: {
                  actorId: user.id,
                  actorRoles: [...user.roles],
                  action: 'RAISED',
                  note: `Auto-flagged on GRN confirmation (${grnRef})`,
                },
              },
            },
          });
        }
      }

      await this.audit.record(
        {
          ...actorOf(user),
          action: 'warehouse.grn_confirm',
          entityType: 'StockReceipt',
          entityId: id,
          newValues: { reference: grnRef, lines: receipt.lines.length },
        },
        tx,
      );
    });

    return this.getOne(id);
  }

  async getOne(id: string): Promise<StockReceiptDto> {
    const r = await this.prisma.stockReceipt.findUnique({
      where: { id },
      include: {
        receivedBy: { select: { fullName: true, email: true } },
        location: { select: { code: true, name: true } },
        lines: {
          include: {
            variant: {
              select: {
                id: true,
                sku: true,
                name: true,
                packLabel: true,
                unitsPerPack: true,
                product: { select: { name: true } },
              },
            },
          },
        },
        evidence: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!r) throw new NotFoundException('GRN receipt not found');
    return this.mapReceipt(r);
  }

  private mapReceipt(r: {
    id: string;
    number: number;
    source: 'EXTERNAL_PO' | 'OWNER_HUB' | 'INTERNAL_TRANSFER';
    consignor: string;
    reference: string | null;
    billPath: string | null;
    status: 'DRAFT' | 'CONFIRMED';
    note: string | null;
    createdAt: Date;
    confirmedAt: Date | null;
    receivedBy: { fullName: string | null; email: string | null };
    location: { code: string; name: string } | null;
    lines: {
      variantId: string;
      documentedQty: number;
      actualQty: number;
      note: string | null;
      variant: {
        id: string;
        sku: string;
        name: string;
        packLabel: string | null;
        unitsPerPack: number | null;
        product: { name: string };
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
  }): StockReceiptDto {
    const lines = r.lines.map((l) => ({
      variantId: l.variantId,
      sku: l.variant.sku,
      productName: l.variant.product.name,
      variantName: l.variant.name,
      packLabel: l.variant.packLabel,
      unitsPerPack: l.variant.unitsPerPack,
      documentedQty: l.documentedQty,
      actualQty: l.actualQty,
      note: l.note,
    }));
    const documented = lines.reduce((s, l) => s + l.documentedQty, 0);
    const actual = lines.reduce((s, l) => s + l.actualQty, 0);
    const shortLines = lines.filter((l) => l.actualQty < l.documentedQty).length;

    return {
      id: r.id,
      reference: grnNumber(r.number, r.createdAt),
      source: r.source,
      consignor: r.consignor,
      documentRef: r.reference,
      billUrl: r.billPath,
      location: r.location,
      status: r.status,
      note: r.note,
      receivedBy: personName(r.receivedBy) ?? 'Stock Officer',
      createdAt: r.createdAt.toISOString(),
      confirmedAt: r.confirmedAt ? r.confirmedAt.toISOString() : null,
      lines,
      evidence: r.evidence.map((e) => ({
        id: e.id,
        url: null,
        fileName: e.fileName,
        mimeType: e.mimeType,
        size: e.size,
        caption: e.caption,
        at: e.createdAt.toISOString(),
      })),
      totals: {
        documented,
        actual,
        variance: actual - documented,
        lines: lines.length,
        shortLines,
      },
    };
  }
}
