import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ownerRef, type StockCountDto, type StockCountStatus } from '@bossone/shared';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../auth/auth-user';
import { AuditService } from '../audit/audit.service';
import { actorOf, clean, personName } from '../common/actor';
import { StorageService } from '../common/storage/storage.service';
import { PrismaService } from '../prisma/prisma.service';
import { InventoryService } from './inventory.service';

/** Private bucket for stock-count and exception evidence photos. */
export const STOCK_EVIDENCE_BUCKET = 'stock-evidence';

const countInclude = {
  submittedBy: { select: { fullName: true, email: true } },
  decidedBy: { select: { fullName: true, email: true } },
  revises: { select: { number: true } },
  lines: { include: { variant: { select: { sku: true, name: true, product: { select: { name: true } } } } } },
} satisfies Prisma.StockCountInclude;
type CountRecord = Prisma.StockCountGetPayload<{ include: typeof countInclude }>;

export type CountDecision = 'APPROVE' | 'REJECT' | 'REQUEST_CORRECTION';

/**
 * Physical stock counts (workflow 5.2). The Stock Manager counts and submits; the Owner decides.
 * Approved differences are applied as COUNT_ADJUSTMENT movements. The counted figures and the
 * decision are never changed afterwards.
 */
@Injectable()
export class StockCountsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly inventory: InventoryService,
    private readonly storage: StorageService,
  ) {}

  /** Stock Manager submits a count. The system quantity is taken by the server at submission. */
  async submit(
    user: AuthUser,
    input: { note?: string; revisesId?: string; lines: { variantId: string; countedQty: number; reason?: string; evidencePath?: string }[] },
  ): Promise<StockCountDto> {
    if (input.lines.length === 0) throw new BadRequestException('Add at least one counted product');
    const ids = input.lines.map((l) => l.variantId);
    if (new Set(ids).size !== ids.length) throw new BadRequestException('Each product can appear only once in a count');
    for (const l of input.lines) {
      if (!Number.isInteger(l.countedQty) || l.countedQty < 0) throw new BadRequestException('Counted quantities must be whole numbers of 0 or more');
      if (l.evidencePath && !l.evidencePath.startsWith(`${user.id}/`)) throw new BadRequestException('Upload the evidence photo first');
    }
    const levels = await this.prisma.inventoryLevel.findMany({ where: { variantId: { in: ids } } });
    const variants = await this.prisma.productVariant.count({ where: { id: { in: ids } } });
    if (variants !== ids.length) throw new BadRequestException('One of the products no longer exists');
    const system = new Map(levels.map((l) => [l.variantId, l.physicalQty]));
    for (const l of input.lines) {
      if ((system.get(l.variantId) ?? 0) !== l.countedQty && !clean(l.reason)) {
        throw new BadRequestException('Give a reason for every difference');
      }
    }

    const created = await this.prisma.$transaction(async (tx) => {
      if (input.revisesId) {
        // A correction replaces a count the Owner returned; the returned count stays as it was.
        const original = await tx.stockCount.findUnique({ where: { id: input.revisesId }, include: { revisedBy: true } });
        if (!original || original.status !== 'CORRECTION_REQUESTED') throw new BadRequestException('Only a count returned for correction can be revised');
        if (original.revisedBy) throw new ConflictException('This count has already been corrected');
      }
      const count = await tx.stockCount.create({
        data: {
          note: clean(input.note),
          revisesId: input.revisesId ?? null,
          submittedById: user.id,
          lines: {
            create: input.lines.map((l) => ({
              variantId: l.variantId,
              systemQty: system.get(l.variantId) ?? 0,
              countedQty: l.countedQty,
              reason: clean(l.reason),
              evidencePath: l.evidencePath ?? null,
            })),
          },
        },
      });
      await this.audit.record({ ...actorOf(user), action: 'stock_count.submit', entityType: 'StockCount', entityId: count.id, newValues: { lines: input.lines.length } }, tx);
      return count;
    });
    return this.get(created.id);
  }

  /**
   * Counts that have left the counter's hands. Drafts are the counter's own working copy and are
   * never listed here, so the Owner's screens can never show a count nobody has submitted.
   */
  async list(status?: StockCountStatus, submittedById?: string): Promise<StockCountDto[]> {
    const rows = await this.prisma.stockCount.findMany({
      where: {
        // `status` is the Owner-facing set, which has no DRAFT in it; with no filter, drafts are still excluded.
        ...(status ? { status } : { status: { not: 'DRAFT' as const } }),
        ...(submittedById ? { submittedById } : {}),
      },
      orderBy: { submittedAt: 'desc' },
      take: 100,
      include: countInclude,
    });
    return Promise.all(rows.map((r) => this.toDto(r)));
  }

  async get(id: string): Promise<StockCountDto> {
    const row = await this.prisma.stockCount.findUnique({ where: { id }, include: countInclude });
    if (!row) throw new NotFoundException('Stock count not found');
    return this.toDto(row);
  }

  /**
   * Owner decision. The conditional update (status still SUBMITTED) stops a double click or two
   * people deciding at once. Approval applies each difference to physical stock.
   */
  async decide(owner: AuthUser, id: string, decision: CountDecision, note?: string): Promise<StockCountDto> {
    const reason = clean(note);
    if (decision !== 'APPROVE' && !reason) throw new BadRequestException('Give a reason for this decision');
    const status: StockCountStatus = decision === 'APPROVE' ? 'APPROVED' : decision === 'REJECT' ? 'REJECTED' : 'CORRECTION_REQUESTED';

    await this.prisma.$transaction(async (tx) => {
      const moved = await tx.stockCount.updateMany({
        where: { id, status: 'SUBMITTED' },
        data: { status, decidedById: owner.id, decidedAt: new Date(), decisionNote: reason },
      });
      if (moved.count === 0) {
        const exists = await tx.stockCount.findUnique({ where: { id }, select: { status: true } });
        if (!exists) throw new NotFoundException('Stock count not found');
        throw new ConflictException('This count has already been decided');
      }
      if (decision === 'APPROVE') {
        const lines = await tx.stockCountLine.findMany({ where: { countId: id }, include: { variant: { select: { sku: true } } } });
        for (const line of lines) {
          const delta = line.countedQty - line.systemQty;
          if (delta === 0) continue;
          const result = await this.inventory.applyMovement(tx, {
            variantId: line.variantId,
            kind: 'COUNT_ADJUSTMENT',
            physicalDelta: delta,
            stockCountId: id,
            reason: line.reason ?? 'Approved stock count',
            actorId: owner.id,
            protectAvailable: false,
          });
          if (result.shortage) {
            // The counted stock is less than open orders need: the Stock Manager must resolve it.
            await tx.businessException.create({
              data: {
                area: 'STOCK',
                type: 'AVAILABILITY_PROBLEM',
                severity: 'HIGH',
                department: 'STOCK_MANAGER',
                title: `${line.variant.sku}: counted stock is below reserved orders`,
                details: `After the approved count, physical stock is ${result.physical} but open orders reserve ${result.reserved}.`,
                variantId: line.variantId,
                expectedQty: result.reserved,
                actualQty: result.physical,
                raisedById: owner.id,
                actions: { create: { action: 'RAISED', note: 'Raised when the stock count was approved', actorId: owner.id, actorRoles: [...owner.roles] } },
              },
            });
          }
        }
      }
      await this.audit.record(
        { ...actorOf(owner), action: `stock_count.${decision.toLowerCase()}`, entityType: 'StockCount', entityId: id, oldValues: { status: 'SUBMITTED' }, newValues: { status }, reason },
        tx,
      );
    });
    return this.get(id);
  }

  private async toDto(r: CountRecord): Promise<StockCountDto> {
    const urls = await this.storage
      .signedUrls(STOCK_EVIDENCE_BUCKET, r.lines.map((l) => l.evidencePath).filter((p): p is string => !!p))
      .catch(() => [] as (string | null)[]);
    let u = 0;
    const lines = r.lines.map((l) => ({
      variantId: l.variantId,
      sku: l.variant.sku,
      productName: l.variant.product.name,
      variantName: l.variant.name,
      systemQty: l.systemQty,
      countedQty: l.countedQty,
      difference: l.countedQty - l.systemQty,
      reason: l.reason,
      evidenceUrl: l.evidencePath ? (urls[u++] ?? null) : null,
    }));
    return {
      id: r.id,
      reference: ownerRef('SC', r.number),
      status: r.status as StockCountStatus,
      note: r.note,
      submittedBy: personName(r.submittedBy) ?? 'Staff member',
      submittedAt: r.submittedAt.toISOString(),
      decidedBy: personName(r.decidedBy),
      decidedAt: r.decidedAt?.toISOString() ?? null,
      decisionNote: r.decisionNote,
      revisesReference: r.revises ? ownerRef('SC', r.revises.number) : null,
      lines,
      totalDifference: lines.reduce((n, l) => n + l.difference, 0),
    };
  }
}
