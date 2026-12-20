import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  EXCEPTION_TYPES,
  orderNumber,
  ownerRef,
  type ExceptionArea,
  type ExceptionDto,
  type ExceptionSeverity,
  type ExceptionStatus,
  type ExceptionType,
  type Role,
} from '@bossone/shared';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../auth/auth-user';
import { AuditService } from '../audit/audit.service';
import { actorOf, clean, personName } from '../common/actor';
import { StorageService } from '../common/storage/storage.service';
import { InventoryService } from '../inventory/inventory.service';
import { STOCK_EVIDENCE_BUCKET } from '../inventory/stock-counts.service';
import { PrismaService } from '../prisma/prisma.service';

const person = { select: { fullName: true, email: true } } as const;
const exceptionInclude = {
  raisedBy: person,
  variant: { select: { sku: true, name: true, product: { select: { name: true } } } },
  order: { select: { id: true, number: true, placedAt: true } },
  actions: { orderBy: { createdAt: 'asc' }, include: { actor: person } },
} satisfies Prisma.BusinessExceptionInclude;
type ExceptionRecord = Prisma.BusinessExceptionGetPayload<{ include: typeof exceptionInclude }>;

export type OwnerExceptionDecision = 'REQUEST_INFO' | 'SEND_TO_DEPARTMENT' | 'RECORD_DECISION' | 'APPROVE_CORRECTION' | 'REJECT_CORRECTION' | 'RESOLVE';

export interface RaiseInput {
  type: ExceptionType;
  severity: ExceptionSeverity;
  title: string;
  details?: string;
  variantId?: string;
  orderId?: string;
  expectedQty?: number;
  actualQty?: number;
  expectedAmount?: number;
  actualAmount?: number;
  proposedPhysicalDelta?: number;
  evidencePaths?: string[];
  needsOwnerDecision?: boolean;
}

export interface ExceptionFilter {
  area?: ExceptionArea;
  status?: ExceptionStatus | 'UNRESOLVED';
  type?: string;
  department?: Role;
  variantId?: string;
  from?: string;
  to?: string;
}

/**
 * Business exceptions (sections 5.3, 5.4, 7.2, 9). Departments record and investigate them; the
 * Owner takes only business-level decisions. Every step is added to the exception's timeline.
 */
@Injectable()
export class ExceptionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly inventory: InventoryService,
    private readonly storage: StorageService,
  ) {}

  /** Any department records an exception. */
  async raise(user: AuthUser, input: RaiseInput): Promise<ExceptionDto> {
    const meta = EXCEPTION_TYPES[input.type];
    if (!meta) throw new BadRequestException('Choose an exception type');
    if (input.proposedPhysicalDelta !== undefined && !input.variantId) throw new BadRequestException('A stock correction needs a product');
    if (input.proposedPhysicalDelta !== undefined && !user.roles.includes('STOCK_MANAGER')) {
      throw new ForbiddenException('Only the Stock Manager can propose a stock correction');
    }
    for (const p of input.evidencePaths ?? []) {
      if (!p.startsWith(`${user.id}/`)) throw new BadRequestException('Upload the evidence first');
    }
    const status: ExceptionStatus = input.needsOwnerDecision || input.proposedPhysicalDelta !== undefined ? 'OWNER_DECISION_REQUIRED' : 'OPEN';
    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.businessException.create({
        data: {
          area: meta.area,
          type: input.type,
          severity: input.severity,
          status,
          department: meta.department,
          title: input.title.trim(),
          details: clean(input.details),
          variantId: input.variantId ?? null,
          orderId: input.orderId ?? null,
          expectedQty: input.expectedQty ?? null,
          actualQty: input.actualQty ?? null,
          expectedAmount: input.expectedAmount ?? null,
          actualAmount: input.actualAmount ?? null,
          proposedPhysicalDelta: input.proposedPhysicalDelta ?? null,
          evidencePaths: input.evidencePaths ?? [],
          raisedById: user.id,
          actions: { create: { action: 'RAISED', note: clean(input.details), actorId: user.id, actorRoles: [...user.roles] } },
        },
      });
      await this.audit.record({ ...actorOf(user), action: 'exception.raise', entityType: 'BusinessException', entityId: row.id, newValues: { type: input.type, status } }, tx);
      return row;
    });
    return this.get(created.id);
  }

  /** The responsible department adds a note or resolves an item that doesn't need the Owner. */
  async departmentUpdate(user: AuthUser, id: string, action: 'NOTE' | 'RESOLVE', note: string): Promise<ExceptionDto> {
    const text = clean(note);
    if (!text) throw new BadRequestException('Write a note');
    const ex = await this.prisma.businessException.findUnique({ where: { id } });
    if (!ex) throw new NotFoundException('Exception not found');
    if (!user.roles.includes(ex.department as Role)) throw new ForbiddenException('Only the responsible department can update this exception');
    if (action === 'RESOLVE' && ex.status === 'OWNER_DECISION_REQUIRED') throw new ConflictException('This exception is waiting for the Owner');
    return this.step(user, ex.id, ex.status as ExceptionStatus, action, text, action === 'RESOLVE' ? 'RESOLVED' : (ex.status === 'INFO_REQUESTED' ? 'OWNER_DECISION_REQUIRED' : (ex.status as ExceptionStatus)));
  }

  /** Owner decisions. Stock corrections are applied through the stock ledger, never typed over. */
  async ownerDecide(owner: AuthUser, id: string, decision: OwnerExceptionDecision, note: string): Promise<ExceptionDto> {
    const text = clean(note);
    if (!text) throw new BadRequestException('Write the reason for this decision');
    const ex = await this.prisma.businessException.findUnique({ where: { id } });
    if (!ex) throw new NotFoundException('Exception not found');
    if (ex.status === 'RESOLVED') throw new ConflictException('This exception is already resolved');

    switch (decision) {
      case 'REQUEST_INFO':
        return this.step(owner, id, ex.status as ExceptionStatus, 'INFO_REQUESTED', text, 'INFO_REQUESTED');
      case 'SEND_TO_DEPARTMENT':
        return this.step(owner, id, ex.status as ExceptionStatus, 'SENT_TO_DEPARTMENT', text, 'SENT_TO_DEPARTMENT');
      case 'RECORD_DECISION':
        return this.step(owner, id, ex.status as ExceptionStatus, 'DECISION', text, ex.status as ExceptionStatus);
      case 'RESOLVE':
        return this.step(owner, id, ex.status as ExceptionStatus, 'RESOLVED', text, 'RESOLVED', text);
      case 'REJECT_CORRECTION':
        if (ex.proposedPhysicalDelta === null) throw new BadRequestException('There is no proposed correction');
        return this.step(owner, id, ex.status as ExceptionStatus, 'CORRECTION_REJECTED', text, 'SENT_TO_DEPARTMENT');
      case 'APPROVE_CORRECTION': {
        if (ex.proposedPhysicalDelta === null || !ex.variantId) throw new BadRequestException('There is no proposed correction');
        const variantId = ex.variantId;
        const delta = ex.proposedPhysicalDelta;
        await this.prisma.$transaction(async (tx) => {
          const moved = await tx.businessException.updateMany({
            where: { id, status: ex.status, resolvedAt: null },
            data: { status: 'RESOLVED', resolvedAt: new Date(), resolution: text },
          });
          if (moved.count === 0) throw new ConflictException('Someone else just updated this exception');
          await this.inventory.applyMovement(tx, { variantId, kind: 'CORRECTION', physicalDelta: delta, exceptionId: id, reason: text, actorId: owner.id, protectAvailable: false });
          await tx.exceptionAction.create({ data: { exceptionId: id, action: 'CORRECTION_APPROVED', note: text, actorId: owner.id, actorRoles: [...owner.roles] } });
          await this.audit.record(
            { ...actorOf(owner), action: 'exception.approve_correction', entityType: 'BusinessException', entityId: id, oldValues: { status: ex.status }, newValues: { status: 'RESOLVED', physicalDelta: delta }, reason: text },
            tx,
          );
        });
        return this.get(id);
      }
    }
  }

  async list(f: ExceptionFilter, take = 100): Promise<ExceptionDto[]> {
    const rows = await this.prisma.businessException.findMany({
      where: this.where(f),
      orderBy: [{ detectedAt: 'desc' }],
      take,
      include: exceptionInclude,
    });
    return Promise.all(rows.map((r) => this.toDto(r)));
  }

  where(f: ExceptionFilter): Prisma.BusinessExceptionWhereInput {
    return {
      ...(f.area ? { area: f.area } : {}),
      ...(f.status === 'UNRESOLVED' ? { status: { not: 'RESOLVED' } } : f.status ? { status: f.status } : {}),
      ...(f.type ? { type: f.type } : {}),
      ...(f.department ? { department: f.department } : {}),
      ...(f.variantId ? { variantId: f.variantId } : {}),
      ...(f.from || f.to ? { detectedAt: { ...(f.from ? { gte: new Date(f.from) } : {}), ...(f.to ? { lte: new Date(f.to) } : {}) } } : {}),
    };
  }

  async get(id: string): Promise<ExceptionDto> {
    const row = await this.prisma.businessException.findUnique({ where: { id }, include: exceptionInclude });
    if (!row) throw new NotFoundException('Exception not found');
    return this.toDto(row);
  }

  /** One timeline step with a guarded status change (stops two people acting at once). */
  private async step(user: AuthUser, id: string, from: ExceptionStatus, action: string, note: string, to: ExceptionStatus, resolution?: string): Promise<ExceptionDto> {
    await this.prisma.$transaction(async (tx) => {
      const moved = await tx.businessException.updateMany({
        where: { id, status: from },
        data: { status: to, ...(to === 'RESOLVED' ? { resolvedAt: new Date(), resolution: resolution ?? note } : {}) },
      });
      if (moved.count === 0) throw new ConflictException('Someone else just updated this exception. Refresh to see it.');
      await tx.exceptionAction.create({ data: { exceptionId: id, action, note, actorId: user.id, actorRoles: [...user.roles] } });
      await this.audit.record({ ...actorOf(user), action: `exception.${action.toLowerCase()}`, entityType: 'BusinessException', entityId: id, oldValues: { status: from }, newValues: { status: to }, reason: note }, tx);
    });
    return this.get(id);
  }

  private async toDto(r: ExceptionRecord): Promise<ExceptionDto> {
    const signed: (string | null)[] = r.evidencePaths.length ? await this.storage.signedUrls(STOCK_EVIDENCE_BUCKET, r.evidencePaths).catch(() => []) : [];
    const evidenceUrls = signed.filter((u): u is string => !!u);
    return {
      id: r.id,
      reference: ownerRef('EX', r.number),
      area: r.area as ExceptionArea,
      type: r.type,
      severity: r.severity as ExceptionSeverity,
      status: r.status as ExceptionStatus,
      title: r.title,
      details: r.details,
      department: r.department as Role,
      product: r.variant ? { sku: r.variant.sku, name: `${r.variant.product.name} - ${r.variant.name}` } : null,
      order: r.order ? { id: r.order.id, number: orderNumber(r.order.number, r.order.placedAt) } : null,
      expectedQty: r.expectedQty,
      actualQty: r.actualQty,
      difference: r.expectedQty !== null && r.actualQty !== null ? r.actualQty - r.expectedQty : null,
      expectedAmount: r.expectedAmount?.toFixed(2) ?? null,
      actualAmount: r.actualAmount?.toFixed(2) ?? null,
      proposedPhysicalDelta: r.proposedPhysicalDelta,
      evidenceUrls,
      raisedBy: personName(r.raisedBy),
      detectedAt: r.detectedAt.toISOString(),
      resolvedAt: r.resolvedAt?.toISOString() ?? null,
      resolution: r.resolution,
      actions: r.actions.map((a) => ({ id: a.id, action: a.action, note: a.note, actor: personName(a.actor), actorRoles: a.actorRoles, createdAt: a.createdAt.toISOString() })),
    };
  }
}
