import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { countBlockers, ownerRef, packsOf, type CountBatchDto, type CountDraftLineInput, type StaffCountBoardDto } from '@bossone/shared';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth-user';
import { actorOf, clean, personName } from '../common/actor';
import { StorageService } from '../common/storage/storage.service';
import { PrismaService } from '../prisma/prisma.service';
import { STOCK_EVIDENCE_BUCKET } from './stock-counts.service';

const batchInclude = {
  submittedBy: { select: { fullName: true, email: true } },
  witness: { select: { fullName: true, email: true } },
  decidedBy: { select: { fullName: true, email: true } },
  location: { select: { name: true, code: true } },
  lines: {
    orderBy: { variant: { sku: 'asc' } },
    include: { variant: { select: { sku: true, name: true, unitsPerPack: true, product: { select: { name: true } } } } },
  },
} satisfies Prisma.StockCountInclude;
type BatchRecord = Prisma.StockCountGetPayload<{ include: typeof batchInclude }>;

export interface SaveDraftInput {
  id?: string;
  note?: string;
  witnessId?: string;
  locationId?: string;
  lines: CountDraftLineInput[];
}

/**
 * UI11 Physical Stock Count & Reconciliation — the counting side of workflow 5.2.
 *
 * A draft is the counter's working copy: it belongs to the person who started it, the Owner never
 * sees it, and saving one changes no stock. Submitting hands it to the Owner through the existing
 * stock-count workflow, which is the only thing that can turn a difference into a movement — and
 * only after the Owner approves it. The system quantity on each line is written by the server, so
 * typing a counted figure can never rewrite what the system believes it holds.
 */
@Injectable()
export class CountDraftsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly storage: StorageService,
  ) {}

  private async dto(r: BatchRecord): Promise<CountBatchDto> {
    const paths = r.lines.map((l) => l.evidencePath).filter((p): p is string => !!p);
    const urls = await this.storage.signedUrls(STOCK_EVIDENCE_BUCKET, paths).catch(() => [] as (string | null)[]);
    let u = 0;
    const lines = r.lines.map((l) => ({
      variantId: l.variantId,
      sku: l.variant.sku,
      productName: l.variant.product.name,
      variantName: l.variant.name,
      unitsPerPack: l.variant.unitsPerPack ?? null,
      systemQty: l.systemQty,
      countedQty: l.countedQty,
      reason: l.reason,
      evidencePath: l.evidencePath,
      evidenceUrl: l.evidencePath ? (urls[u++] ?? null) : null,
    }));
    return {
      id: r.id,
      reference: ownerRef('SC', r.number),
      status: r.status,
      note: r.note,
      submittedBy: personName(r.submittedBy),
      submittedAt: r.status === 'DRAFT' ? null : r.submittedAt.toISOString(),
      witness: personName(r.witness),
      witnessId: r.witnessId,
      location: r.location ? `${r.location.name} (${r.location.code})` : null,
      locationId: r.locationId,
      decidedBy: personName(r.decidedBy),
      decidedAt: r.decidedAt?.toISOString() ?? null,
      decisionNote: r.decisionNote,
      lines,
      variance: lines.reduce((n, l) => n + (l.countedQty - l.systemQty), 0),
      matched: lines.filter((l) => l.countedQty === l.systemQty).length,
      blocking: r.status === 'DRAFT' ? countBlockers(lines) : [],
    };
  }

  /** Everything this counter may see: their own drafts, plus every submitted and decided count. */
  async board(user: AuthUser): Promise<StaffCountBoardDto> {
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);

    const rows = await this.prisma.stockCount.findMany({
      where: { OR: [{ status: 'DRAFT', submittedById: user.id }, { status: { not: 'DRAFT' } }] },
      orderBy: { submittedAt: 'desc' },
      take: 60,
      include: batchInclude,
    });
    const batches = await Promise.all(rows.map((r) => this.dto(r)));

    const decided = batches.filter((b) => b.decidedAt && new Date(b.decidedAt) >= monthStart);
    const lines = decided.flatMap((b) => b.lines);
    return {
      batches,
      stats: {
        drafts: batches.filter((b) => b.status === 'DRAFT').length,
        submitted: batches.filter((b) => b.status === 'SUBMITTED').length,
        decidedThisMonth: decided.length,
        varianceThisMonth: decided.reduce((n, b) => n + b.variance, 0),
        matchedPercent: lines.length ? Math.round((lines.filter((l) => l.countedQty === l.systemQty).length / lines.length) * 1000) / 10 : null,
      },
    };
  }

  /** One batch. A draft is only ever returned to the person who started it. */
  async batch(user: AuthUser, id: string): Promise<CountBatchDto> {
    const row = await this.prisma.stockCount.findUnique({ where: { id }, include: batchInclude });
    if (!row) throw new NotFoundException('Stock count not found');
    if (row.status === 'DRAFT' && row.submittedById !== user.id) throw new ForbiddenException('That draft belongs to another counter');
    return this.dto(row);
  }

  /**
   * Create or replace a draft. The lines sent become the draft's lines, so removing a product is
   * simply leaving it out. Nothing here touches stock.
   */
  async saveDraft(user: AuthUser, input: SaveDraftInput): Promise<CountBatchDto> {
    const ids = input.lines.map((l) => l.variantId);
    if (new Set(ids).size !== ids.length) throw new BadRequestException('Each product can appear only once in a count');
    for (const l of input.lines) {
      if (!Number.isInteger(l.countedQty) || l.countedQty < 0) throw new BadRequestException('Counted quantities must be whole numbers of 0 or more');
      if (l.evidencePath && !l.evidencePath.startsWith(`${user.id}/`)) throw new BadRequestException('Upload the evidence photo first');
    }
    if (ids.length) {
      const known = await this.prisma.productVariant.count({ where: { id: { in: ids } } });
      if (known !== ids.length) throw new BadRequestException('One of the products no longer exists');
    }
    if (input.witnessId) {
      if (input.witnessId === user.id) throw new BadRequestException('The witness has to be someone other than the counter');
      const witness = await this.prisma.user.count({ where: { id: input.witnessId, userType: 'STAFF', status: 'ACTIVE' } });
      if (!witness) throw new BadRequestException('That witness is not an active staff member');
    }
    // The server reads the system quantity; the counter only supplies what they counted.
    const levels = await this.prisma.inventoryLevel.findMany({ where: { variantId: { in: ids } }, select: { variantId: true, physicalQty: true } });
    const system = new Map(levels.map((l) => [l.variantId, l.physicalQty]));

    const data = {
      note: clean(input.note),
      witnessId: input.witnessId ?? null,
      locationId: input.locationId ?? null,
    };
    const lineData = input.lines.map((l) => ({
      variantId: l.variantId,
      systemQty: system.get(l.variantId) ?? 0,
      countedQty: l.countedQty,
      reason: clean(l.reason),
      evidencePath: l.evidencePath ?? null,
    }));

    const id = await this.prisma.$transaction(async (tx) => {
      if (input.id) {
        const existing = await tx.stockCount.findUnique({ where: { id: input.id }, select: { status: true, submittedById: true } });
        if (!existing) throw new NotFoundException('Stock count not found');
        if (existing.status !== 'DRAFT') throw new BadRequestException('A submitted count can no longer be edited');
        if (existing.submittedById !== user.id) throw new ForbiddenException('That draft belongs to another counter');
        await tx.stockCount.update({ where: { id: input.id }, data });
        await tx.stockCountLine.deleteMany({ where: { countId: input.id } });
        if (lineData.length) await tx.stockCountLine.createMany({ data: lineData.map((l) => ({ ...l, countId: input.id! })) });
        return input.id;
      }
      const created = await tx.stockCount.create({
        data: { ...data, status: 'DRAFT', submittedById: user.id, lines: { create: lineData } },
      });
      await this.audit.record({ ...actorOf(user), action: 'stock_count.draft', entityType: 'StockCount', entityId: created.id }, tx);
      return created.id;
    });
    return this.batch(user, id);
  }

  /**
   * Hand the draft to the Owner. The system quantities are re-read at this moment, because stock
   * may have moved while the floor was being counted, and every rule is re-checked server-side —
   * the screen's own check is a convenience, never the thing that decides.
   */
  async submitDraft(user: AuthUser, id: string): Promise<CountBatchDto> {
    const row = await this.prisma.stockCount.findUnique({
      where: { id },
      include: {
        lines: {
          include: {
            variant: { select: { sku: true, product: { select: { name: true } } } },
          },
        },
      },
    });
    if (!row) throw new NotFoundException('Stock count not found');
    if (row.status !== 'DRAFT') throw new BadRequestException('This count has already been submitted');
    if (row.submittedById !== user.id) throw new ForbiddenException('That draft belongs to another counter');

    const levels = await this.prisma.inventoryLevel.findMany({
      where: { variantId: { in: row.lines.map((l) => l.variantId) } },
      select: { variantId: true, physicalQty: true },
    });
    const system = new Map(levels.map((l) => [l.variantId, l.physicalQty]));
    const fresh = row.lines.map((l) => ({ ...l, systemQty: system.get(l.variantId) ?? 0 }));

    const blocking = countBlockers(fresh);
    if (blocking.includes('NO_LINES')) throw new BadRequestException('Add at least one counted product');
    if (blocking.includes('NEGATIVE')) throw new BadRequestException('Counted quantities must be whole numbers of 0 or more');
    if (blocking.includes('REASON_REQUIRED')) throw new BadRequestException('Give a reason for every difference');

    const ref = ownerRef('SC', row.number);
    const discrepantLines = fresh.filter((l) => l.countedQty !== l.systemQty);

    await this.prisma.$transaction(async (tx) => {
      for (const l of fresh) {
        await tx.stockCountLine.update({ where: { id: l.id }, data: { systemQty: l.systemQty } });
      }
      const moved = await tx.stockCount.updateMany({ where: { id, status: 'DRAFT' }, data: { status: 'SUBMITTED', submittedAt: new Date() } });
      if (moved.count === 0) throw new BadRequestException('This count has already been submitted');

      for (const l of discrepantLines) {
        const diff = l.countedQty - l.systemQty;
        await tx.businessException.create({
          data: {
            area: 'STOCK',
            type: 'COUNT_DISCREPANCY',
            severity: Math.abs(diff) >= 10 ? 'HIGH' : 'MEDIUM',
            status: 'OWNER_DECISION_REQUIRED',
            department: 'STOCK_MANAGER',
            title: `${l.variant.sku}: Count ${ref} discrepancy (${diff > 0 ? `+${diff}` : diff} units)`,
            details: `Physical count ${ref} recorded ${l.countedQty} units vs ${l.systemQty} system units for ${l.variant.product.name} (${l.variant.sku}). Reason: ${l.reason ?? 'Floor count variance'}. Escalated to Main Owner for ledger adjustment approval.`,
            variantId: l.variantId,
            expectedQty: l.systemQty,
            actualQty: l.countedQty,
            proposedPhysicalDelta: diff,
            raisedById: user.id,
            actions: {
              create: {
                actorId: user.id,
                actorRoles: [...user.roles],
                action: 'RAISED',
                note: `Submitted count ${ref} discrepancy (${diff > 0 ? `+${diff}` : diff} units): ${l.reason ?? 'Variance reported'}`,
              },
            },
          },
        });
      }

      await this.audit.record(
        { ...actorOf(user), action: 'stock_count.submit', entityType: 'StockCount', entityId: id, newValues: { lines: fresh.length, discrepancies: discrepantLines.length } },
        tx,
      );
    });
    return this.batch(user, id);
  }

  /**
   * Products the counter can add to a draft, with the pack figure so the floor can count in
   * cartons. The system quantity is shown but never pre-filled as the counted quantity: that
   * would invite confirming the figure instead of counting it.
   */
  async candidates(q: string | undefined, locationId: string | undefined, take = 25) {
    const term = q?.trim();
    const rows = await this.prisma.inventoryLevel.findMany({
      where: {
        ...(locationId ? { locationId } : {}),
        ...(term
          ? {
              variant: {
                OR: [
                  { sku: { contains: term, mode: 'insensitive' as const } },
                  { name: { contains: term, mode: 'insensitive' as const } },
                  { product: { name: { contains: term, mode: 'insensitive' as const } } },
                ],
              },
            }
          : {}),
      },
      take,
      orderBy: { variant: { sku: 'asc' } },
      select: {
        physicalQty: true,
        variantId: true,
        variant: { select: { sku: true, name: true, unitsPerPack: true, product: { select: { name: true } } } },
      },
    });
    return rows.map((r) => ({
      variantId: r.variantId,
      sku: r.variant.sku,
      productName: r.variant.product.name,
      variantName: r.variant.name,
      unitsPerPack: r.variant.unitsPerPack ?? null,
      systemQty: r.physicalQty,
      systemPacks: packsOf(r.physicalQty, r.variant.unitsPerPack ?? null),
    }));
  }
}
