import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  awaitingClassification,
  RETURN_NEXT_ROLE,
  returnCaseOpen,
  type ReturnBoardDto,
  type ReturnBoardRowDto,
  type ReturnCaseDto,
  type ReturnCaseStatus,
  type ReturnClassification,
  type ReturnLineDto,
  type ReturnOutcome,
  type Role,
} from '@bossone/shared';
import { orderNumber } from '@bossone/shared';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth-user';
import { actorOf, personName } from '../common/actor';
import { ExceptionsService } from '../exceptions/exceptions.service';
import { InventoryService } from '../inventory/inventory.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

const CASE = {
  order: { select: { id: true, number: true, placedAt: true, shipLabel: true, user: { select: { fullName: true, email: true } } } },
  inspection: { select: { note: true, submittedAt: true, customer: { select: { fullName: true, email: true } } } },
  decidedBy: { select: { fullName: true, email: true } },
  receivedBy: { select: { fullName: true, email: true } },
  qcBy: { select: { fullName: true, email: true } },
  classifiedBy: { select: { fullName: true, email: true } },
  closedBy: { select: { fullName: true, email: true } },
  lines: {
    orderBy: { orderItem: { sku: 'asc' } },
    include: { orderItem: { select: { id: true, sku: true, productName: true, variantName: true, packLabel: true, unitsPerPack: true, unitPrice: true, variantId: true } } },
  },
  events: { orderBy: { createdAt: 'asc' }, include: { actor: { select: { fullName: true, email: true } } } },
} satisfies Prisma.ReturnCaseInclude;

type CaseRow = Prisma.ReturnCaseGetPayload<{ include: typeof CASE }>;

/** "RT-00012". */
function reference(n: number): string {
  return `RT-${String(n).padStart(5, '0')}`;
}

function money(v: Prisma.Decimal | number | string): number {
  return Number(v);
}

/**
 * Customer returns (§14.2). One case per order, moving through the departments one recorded step at
 * a time: the customer asks, the Accountant decides the financial outcome and whether the goods
 * come back, the Stock Manager receives them, QC verifies what arrived, the Stock Manager
 * classifies every unit, and the Accountant closes the case.
 *
 * This service never decides anything by itself. Returned units go back on sale only through the
 * Stock Manager's classification, which is applied as an ordinary, audited stock movement; the
 * money is only ever handled by the Accountant's own refund and credit-note workflow.
 */
@Injectable()
export class ReturnsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly inventory: InventoryService,
    private readonly exceptions: ExceptionsService,
    private readonly notifications: NotificationsService,
  ) {}

  /* ---------------- Reading ---------------- */

  private lines(row: CaseRow): ReturnLineDto[] {
    return row.lines.map((l) => ({
      orderItemId: l.orderItemId,
      sku: l.orderItem.sku,
      productName: l.orderItem.productName,
      variantName: l.orderItem.variantName,
      packLabel: l.orderItem.packLabel,
      unitsPerPack: l.orderItem.unitsPerPack,
      requestedQty: l.requestedQty,
      verifiedQty: l.verifiedQty,
      qcNote: l.qcNote,
      qcGoodQty: l.qcGoodQty ?? null,
      qcDamagedQty: l.qcDamagedQty ?? null,
      qcReviewQty: l.qcReviewQty ?? null,
      restockedQty: l.restockedQty,
      quarantinedQty: l.quarantinedQty,
      damagedQty: l.damagedQty,
      unitPrice: l.orderItem.unitPrice.toFixed(2),
    }));
  }

  private dto(row: CaseRow): ReturnCaseDto {
    const lines = this.lines(row);
    const verified = row.lines.every((l) => l.verifiedQty === null) ? null : row.lines.reduce((n, l) => n + (l.verifiedQty ?? 0), 0);
    return {
      id: row.id,
      reference: reference(row.number),
      orderId: row.orderId,
      orderNumber: orderNumber(row.order.number, row.order.placedAt),
      status: row.status as ReturnCaseStatus,
      nextRole: RETURN_NEXT_ROLE[row.status as ReturnCaseStatus],
      requestedOutcome: row.requestedOutcome as ReturnOutcome,
      customerNote: row.customerNote,
      createdAt: row.createdAt.toISOString(),
      decidedOutcome: (row.decidedOutcome as ReturnOutcome | null) ?? null,
      returnAuthorised: row.returnAuthorised,
      decisionNote: row.decisionNote,
      decidedBy: personName(row.decidedBy),
      decidedAt: row.decidedAt?.toISOString() ?? null,
      receivedBy: personName(row.receivedBy),
      receivedAt: row.receivedAt?.toISOString() ?? null,
      qcBy: personName(row.qcBy),
      qcAt: row.qcAt?.toISOString() ?? null,
      qcNote: row.qcNote,
      classifiedBy: personName(row.classifiedBy),
      classifiedAt: row.classifiedAt?.toISOString() ?? null,
      closedBy: personName(row.closedBy),
      closedAt: row.closedAt?.toISOString() ?? null,
      closingNote: row.closingNote,
      lines,
      deliveryReport: row.inspection
        ? {
            note: row.inspection.note,
            submittedAt: row.inspection.submittedAt?.toISOString() ?? null,
            reportedBy: personName(row.inspection.customer),
          }
        : null,
      events: row.events.map((e) => ({
        id: e.id,
        status: e.status as ReturnCaseStatus,
        note: e.note,
        actor: personName(e.actor),
        actorRole: (e.actorRole as Role | null) ?? null,
        at: e.createdAt.toISOString(),
      })),
      totals: {
        requested: lines.reduce((n, l) => n + l.requestedQty, 0),
        verified,
        classified: lines.reduce((n, l) => n + l.restockedQty + l.quarantinedQty + l.damagedQty, 0),
        value: lines.reduce((n, l) => n + l.requestedQty * money(l.unitPrice), 0).toFixed(2),
      },
    };
  }

  private async load(id: string): Promise<CaseRow> {
    const row = await this.prisma.returnCase.findUnique({ where: { id }, include: CASE });
    if (!row) throw new NotFoundException('That return was not found');
    return row;
  }

  /** The customer's own case for an order, or null when they have not asked for one. */
  async forCustomer(userId: string, orderId: string): Promise<ReturnCaseDto | null> {
    const row = await this.prisma.returnCase.findFirst({ where: { orderId, customerId: userId }, include: CASE });
    return row ? this.dto(row) : null;
  }

  /** Staff read of one case (any role that owns a step, plus the Owner). */
  async get(id: string): Promise<ReturnCaseDto> {
    return this.dto(await this.load(id));
  }

  /* ---------------- Step 3: the customer asks ---------------- */

  /**
   * The customer says which outcome they are asking for. Only possible once the delivery
   * inspection is submitted and records at least one damaged, missing, incorrect or refused unit —
   * the quantities come from that inspection, so a customer can never ask for more than they
   * reported.
   */
  async request(user: AuthUser, orderId: string, input: { requestedOutcome: ReturnOutcome; note?: string }): Promise<ReturnCaseDto> {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, userId: user.id },
      select: {
        id: true,
        number: true,
        placedAt: true,
        inspection: {
          select: {
            id: true,
            status: true,
            lines: { select: { orderItemId: true, damaged: true, missing: true, incorrect: true, rejected: true } },
          },
        },
        returnCase: { select: { id: true } },
      },
    });
    if (!order) throw new NotFoundException('That order was not found');
    if (order.returnCase) throw new ConflictException('You have already asked about this order');
    const inspection = order.inspection;
    if (!inspection || inspection.status !== 'SUBMITTED') throw new BadRequestException('Submit the delivery report first');
    const affected = inspection.lines
      .map((l) => ({ orderItemId: l.orderItemId, qty: l.damaged + l.missing + l.incorrect + l.rejected }))
      .filter((l) => l.qty > 0);
    if (!affected.length) throw new BadRequestException('Your delivery report records no problem with this order');

    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.returnCase.create({
        data: {
          orderId: order.id,
          customerId: user.id,
          inspectionId: inspection.id,
          requestedOutcome: input.requestedOutcome,
          customerNote: input.note?.trim() || null,
          lines: { create: affected.map((l) => ({ orderItemId: l.orderItemId, requestedQty: l.qty })) },
          events: { create: { status: 'OPEN', note: input.note?.trim() || null, actorId: user.id, actorRole: 'CUSTOMER' } },
        },
        include: CASE,
      });
      await this.audit.record(
        { ...actorOf(user), action: 'return.request', entityType: 'ReturnCase', entityId: row.id, newValues: { order: orderNumber(order.number, order.placedAt), outcome: input.requestedOutcome, units: affected.reduce((n, l) => n + l.qty, 0) } },
        tx,
      );
      return row;
    });
    await this.notifications.notify(user.id, 'RETURN_REQUESTED', {
      orderId: order.id,
      orderNumber: orderNumber(order.number, order.placedAt),
      returnReference: reference(created.number),
      outcome: input.requestedOutcome,
    });
    return this.dto(created);
  }

  /* ---------------- Step 4: the Accountant decides ---------------- */

  /**
   * The Accountant records the financial outcome and whether the goods physically come back.
   * Authorising a return puts the case in the Stock Manager's hands; deciding against one closes
   * the physical side immediately, while the financial outcome still stands.
   */
  async decide(
    user: AuthUser,
    id: string,
    input: { outcome: ReturnOutcome; returnAuthorised: boolean; note: string },
  ): Promise<ReturnCaseDto> {
    if (!user.permissions.has('returns.decide')) throw new ForbiddenException('Only the Accountant decides a customer return');
    const note = input.note?.trim();
    if (!note || note.length < 3) throw new BadRequestException('Give a reason for the decision');
    const row = await this.load(id);
    if (row.status !== 'OPEN') throw new ConflictException('This return has already been decided');
    const status: ReturnCaseStatus = input.returnAuthorised ? 'AWAITING_RETURN' : 'NO_RETURN_REQUIRED';

    const next = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.returnCase.update({
        where: { id },
        data: {
          status,
          decidedOutcome: input.outcome,
          returnAuthorised: input.returnAuthorised,
          decisionNote: note,
          decidedById: user.id,
          decidedAt: new Date(),
          events: { create: { status, note, actorId: user.id, actorRole: user.roles[0] ?? null } },
        },
        include: CASE,
      });
      await this.audit.record(
        {
          ...actorOf(user),
          action: 'return.decision',
          entityType: 'ReturnCase',
          entityId: id,
          oldValues: { status: row.status, requestedOutcome: row.requestedOutcome },
          newValues: { status, outcome: input.outcome, returnAuthorised: input.returnAuthorised },
          reason: note,
        },
        tx,
      );
      return updated;
    });
    await this.notifications.notify(row.customerId, 'RETURN_DECIDED', {
      orderId: row.orderId,
      orderNumber: orderNumber(row.order.number, row.order.placedAt),
      returnReference: reference(row.number),
      outcome: input.outcome,
      reason: note,
    });
    return this.dto(next);
  }

  /* ---------------- Steps 5-8: warehouse and QC ---------------- */

  /**
   * The Stock Manager records that the returned goods are back in the warehouse. From here the
   * units are held out of stock until they are classified, and an exception is raised so the Owner
   * can see a return sitting unclassified.
   */
  async received(user: AuthUser, id: string, note?: string): Promise<ReturnCaseDto> {
    if (!user.permissions.has('inventory.adjust')) throw new ForbiddenException('Only the Stock Manager receives returned stock');
    const row = await this.load(id);
    if (row.status !== 'AWAITING_RETURN') throw new ConflictException('This return is not waiting for the goods');

    const next = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.returnCase.update({
        where: { id },
        data: {
          status: 'RECEIVED',
          receivedById: user.id,
          receivedAt: new Date(),
          events: { create: { status: 'RECEIVED', note: note?.trim() || null, actorId: user.id, actorRole: user.roles[0] ?? null } },
        },
        include: CASE,
      });
      await this.audit.record({ ...actorOf(user), action: 'return.received', entityType: 'ReturnCase', entityId: id, newValues: { units: row.lines.reduce((n, l) => n + l.requestedQty, 0) }, reason: note }, tx);
      return updated;
    });
    await this.raiseClassificationException(user, next);
    return this.dto(next);
  }

  /** QC records how many units actually arrived and what they found. */
  async verify(user: AuthUser, id: string, input: { lines: { orderItemId: string; verifiedQty: number; note?: string; qcGoodQty?: number; qcDamagedQty?: number; qcReviewQty?: number }[]; note?: string }): Promise<ReturnCaseDto> {
    if (!user.permissions.has('qc.inspect')) throw new ForbiddenException('Only Quality Control verifies returned stock');
    const row = await this.load(id);
    if (row.status !== 'RECEIVED') throw new ConflictException('This return is not waiting for Quality Control');
    if (!input.lines?.length) throw new BadRequestException('Record what arrived');
    const byItem = new Map(row.lines.map((l) => [l.orderItemId, l]));
    for (const l of input.lines) {
      const line = byItem.get(l.orderItemId);
      if (!line) throw new BadRequestException('That product is not on this return');
      if (!Number.isInteger(l.verifiedQty) || l.verifiedQty < 0) throw new BadRequestException('Quantities must be whole numbers');
      if (l.verifiedQty > line.requestedQty) throw new BadRequestException(`The customer reported ${line.requestedQty} units of ${l.orderItemId}`);
      // When a condition breakdown is given it must add up to the verified figure, so the
      // Stock Manager's downstream classification cannot inherit a split that is already wrong.
      const cond = [l.qcGoodQty, l.qcDamagedQty, l.qcReviewQty];
      const any = cond.some((v) => v !== undefined && v !== null);
      if (any) {
        const sum = cond.reduce<number>((n, v) => n + (v ?? 0), 0);
        if (cond.some((v) => v !== undefined && v !== null && (!Number.isInteger(v) || (v as number) < 0))) {
          throw new BadRequestException('Condition quantities must be whole numbers of 0 or more');
        }
        if (sum !== l.verifiedQty) throw new BadRequestException(`QC’s condition quantities must add up to the ${l.verifiedQty} units you verified for ${l.orderItemId}`);
      }
    }

    const next = await this.prisma.$transaction(async (tx) => {
      for (const l of input.lines) {
        const cond = { qcGoodQty: l.qcGoodQty ?? null, qcDamagedQty: l.qcDamagedQty ?? null, qcReviewQty: l.qcReviewQty ?? null };
        await tx.returnCaseLine.update({ where: { caseId_orderItemId: { caseId: id, orderItemId: l.orderItemId } }, data: { verifiedQty: l.verifiedQty, qcNote: l.note?.trim() || null, ...cond } });
      }
      const updated = await tx.returnCase.update({
        where: { id },
        data: {
          status: 'QC_VERIFIED',
          qcById: user.id,
          qcAt: new Date(),
          qcNote: input.note?.trim() || null,
          events: { create: { status: 'QC_VERIFIED', note: input.note?.trim() || null, actorId: user.id, actorRole: user.roles[0] ?? null } },
        },
        include: CASE,
      });
      await this.audit.record(
        { ...actorOf(user), action: 'return.verified', entityType: 'ReturnCase', entityId: id, newValues: { lines: input.lines.map((l) => ({ orderItemId: l.orderItemId, verifiedQty: l.verifiedQty })) }, reason: input.note },
        tx,
      );
      return updated;
    });
    return this.dto(next);
  }

  /**
   * The Stock Manager's final classification (§14.2 step 8). Every verified unit must be accounted
   * for as restocked, quarantined or damaged. Restocked units are added back to physical stock,
   * quarantined and damaged units are added to physical stock and held in their bucket, so none of
   * them is available to sell. Each product's change is one audited stock movement.
   */
  async classify(
    user: AuthUser,
    id: string,
    input: { lines: { orderItemId: string; restockedQty: number; quarantinedQty: number; damagedQty: number }[]; note: string },
  ): Promise<ReturnCaseDto> {
    if (!user.permissions.has('inventory.adjust')) throw new ForbiddenException('Only the Stock Manager classifies returned stock');
    const note = input.note?.trim();
    if (!note || note.length < 3) throw new BadRequestException('Give a reason for the classification');
    const row = await this.load(id);
    if (row.status !== 'QC_VERIFIED') throw new ConflictException('Quality Control has not verified this return yet');
    const byItem = new Map(row.lines.map((l) => [l.orderItemId, l]));
    for (const l of input.lines) {
      const line = byItem.get(l.orderItemId);
      if (!line) throw new BadRequestException('That product is not on this return');
      for (const n of [l.restockedQty, l.quarantinedQty, l.damagedQty]) {
        if (!Number.isInteger(n) || n < 0) throw new BadRequestException('Quantities must be whole numbers');
      }
      const total = l.restockedQty + l.quarantinedQty + l.damagedQty;
      if (total !== (line.verifiedQty ?? 0)) throw new BadRequestException(`Account for all ${line.verifiedQty ?? 0} verified units of ${line.orderItem.sku}`);
    }

    const next = await this.prisma.$transaction(async (tx) => {
      for (const l of input.lines) {
        const line = byItem.get(l.orderItemId)!;
        await tx.returnCaseLine.update({
          where: { caseId_orderItemId: { caseId: id, orderItemId: l.orderItemId } },
          data: { restockedQty: l.restockedQty, quarantinedQty: l.quarantinedQty, damagedQty: l.damagedQty },
        });
        const variantId = line.orderItem.variantId;
        const physicalDelta = l.restockedQty + l.quarantinedQty + l.damagedQty;
        if (!variantId || physicalDelta === 0) continue;
        await this.inventory.applyMovement(tx, {
          variantId,
          kind: 'RETURN_RESTOCKED',
          physicalDelta,
          damagedDelta: l.damagedQty,
          quarantinedDelta: l.quarantinedQty,
          orderId: row.orderId,
          reason: `${reference(row.number)}: ${note}`,
          actorId: user.id,
        });
      }
      const updated = await tx.returnCase.update({
        where: { id },
        data: {
          status: 'CLASSIFIED',
          classifiedById: user.id,
          classifiedAt: new Date(),
          events: { create: { status: 'CLASSIFIED', note, actorId: user.id, actorRole: user.roles[0] ?? null } },
        },
        include: CASE,
      });
      await this.audit.record(
        { ...actorOf(user), action: 'return.classified', entityType: 'ReturnCase', entityId: id, newValues: { lines: input.lines }, reason: note },
        tx,
      );
      return updated;
    });
    await this.resolveClassificationException(user, next);
    return this.dto(next);
  }

  /** The Accountant closes the case once the financial outcome has been carried out. */
  async close(user: AuthUser, id: string, note: string): Promise<ReturnCaseDto> {
    if (!user.permissions.has('returns.decide')) throw new ForbiddenException('Only the Accountant closes a customer return');
    const text = note?.trim();
    if (!text || text.length < 3) throw new BadRequestException('Say what was done');
    const row = await this.load(id);
    if (row.status !== 'CLASSIFIED' && row.status !== 'NO_RETURN_REQUIRED') throw new ConflictException('This return is not ready to be closed');

    const next = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.returnCase.update({
        where: { id },
        data: {
          status: 'CLOSED',
          closedById: user.id,
          closedAt: new Date(),
          closingNote: text,
          events: { create: { status: 'CLOSED', note: text, actorId: user.id, actorRole: user.roles[0] ?? null } },
        },
        include: CASE,
      });
      await this.audit.record({ ...actorOf(user), action: 'return.closed', entityType: 'ReturnCase', entityId: id, oldValues: { status: row.status }, newValues: { status: 'CLOSED' }, reason: text }, tx);
      return updated;
    });
    await this.notifications.notify(row.customerId, 'RETURN_COMPLETED', {
      orderId: row.orderId,
      orderNumber: orderNumber(row.order.number, row.order.placedAt),
      returnReference: reference(row.number),
      outcome: (row.decidedOutcome as string | null) ?? row.requestedOutcome,
      reason: text,
    });
    return this.dto(next);
  }

  /* ---------------- Owner oversight ---------------- */

  /** Read-only board for the Owner: what is open, what is waiting to be classified, and for how long. */
  async board(filter: { status?: string; q?: string } = {}): Promise<ReturnBoardDto> {
    const where: Prisma.ReturnCaseWhereInput = {};
    if (filter.status === 'OPEN_ONLY') where.status = { notIn: ['CLOSED'] };
    else if (filter.status === 'AWAITING_CLASSIFICATION') where.status = { in: ['RECEIVED', 'QC_VERIFIED'] };
    else if (filter.status && filter.status !== 'ALL') where.status = filter.status as never;
    const q = filter.q?.trim();
    if (q) {
      where.OR = [
        { order: { shipLabel: { contains: q, mode: 'insensitive' } } },
        { order: { user: { fullName: { contains: q, mode: 'insensitive' } } } },
        { customerNote: { contains: q, mode: 'insensitive' } },
        ...(/^\d+$/.test(q) ? [{ number: Number(q) }, { order: { number: Number(q) } }] : []),
      ];
    }

    const [rows, closed] = await Promise.all([
      this.prisma.returnCase.findMany({ where, orderBy: [{ createdAt: 'desc' }], take: 200, include: CASE }),
      this.prisma.returnCase.findMany({
        where: { status: 'CLOSED', closedAt: { gte: new Date(Date.now() - 30 * 86_400_000) } },
        select: { createdAt: true, closedAt: true },
      }),
    ]);

    const now = Date.now();
    const board: ReturnBoardRowDto[] = rows.map((r) => {
      const units = r.lines.reduce((n, l) => n + l.requestedQty, 0);
      const value = r.lines.reduce((n, l) => n + l.requestedQty * money(l.orderItem.unitPrice), 0);
      return {
        id: r.id,
        reference: reference(r.number),
        orderId: r.orderId,
        orderNumber: orderNumber(r.order.number, r.order.placedAt),
        customer: personName(r.order.user),
        branch: r.order.shipLabel,
        status: r.status as ReturnCaseStatus,
        nextRole: RETURN_NEXT_ROLE[r.status as ReturnCaseStatus],
        requestedOutcome: r.requestedOutcome as ReturnOutcome,
        decidedOutcome: (r.decidedOutcome as ReturnOutcome | null) ?? null,
        units,
        value: value.toFixed(2),
        createdAt: r.createdAt.toISOString(),
        ageHours: Math.max(0, (now - r.createdAt.getTime()) / 3_600_000),
        awaitingClassification: awaitingClassification(r.status as ReturnCaseStatus),
      };
    });

    const waiting = board.filter((r) => r.awaitingClassification);
    const statuses = new Map<ReturnCaseStatus, { cases: number; units: number }>();
    for (const r of board) {
      const s = statuses.get(r.status) ?? { cases: 0, units: 0 };
      s.cases += 1;
      s.units += r.units;
      statuses.set(r.status, s);
    }
    const hours = closed.filter((c) => c.closedAt).map((c) => (c.closedAt!.getTime() - c.createdAt.getTime()) / 3_600_000);

    return {
      rows: board,
      open: board.filter((r) => returnCaseOpen(r.status)).length,
      awaitingClassification: waiting.length,
      unitsAwaiting: waiting.reduce((n, r) => n + r.units, 0),
      valueAwaiting: waiting.length ? waiting.reduce((n, r) => n + money(r.value), 0).toFixed(2) : null,
      closedThisMonth: closed.length,
      averageHours: hours.length ? hours.reduce((a, b) => a + b, 0) / hours.length : null,
      byStatus: [...statuses.entries()].map(([status, s]) => ({ status, ...s })),
    };
  }

  /** Figures the Owner's stock oversight folds into its own view. */
  async oversight(): Promise<{ open: number; awaitingClassification: number; units: number; oldestHours: number | null }> {
    const rows = await this.prisma.returnCase.findMany({
      where: { status: { notIn: ['CLOSED'] } },
      select: { status: true, createdAt: true, lines: { select: { requestedQty: true } } },
    });
    const waiting = rows.filter((r) => awaitingClassification(r.status as ReturnCaseStatus));
    const oldest = waiting.length ? Math.max(...waiting.map((r) => Date.now() - r.createdAt.getTime())) / 3_600_000 : null;
    return {
      open: rows.length,
      awaitingClassification: waiting.length,
      units: waiting.reduce((n, r) => n + r.lines.reduce((m, l) => m + l.requestedQty, 0), 0),
      oldestHours: oldest,
    };
  }

  /* ---------------- Exception plumbing ---------------- */

  /**
   * Returned goods that are in the warehouse but not yet classified are a stock exception, so the
   * Owner sees them in the places they already watch. Raised by the Stock Manager's own action, so
   * the exception carries their name, and resolved when they classify.
   */
  private async raiseClassificationException(user: AuthUser, row: CaseRow): Promise<void> {
    const units = row.lines.reduce((n, l) => n + l.requestedQty, 0);
    const first = row.lines[0];
    try {
      await this.exceptions.raise(user, {
        type: 'RETURN_AWAITING_CLASSIFICATION',
        severity: units >= 24 ? 'HIGH' : 'MEDIUM',
        title: `${reference(row.number)}: ${units} returned unit${units === 1 ? '' : 's'} to classify`,
        details: `Returned goods from order ${orderNumber(row.order.number, row.order.placedAt)} are in the warehouse. Quality Control verifies them, then the Stock Manager classifies every unit as restocked, quarantined or damaged.`,
        orderId: row.orderId,
        variantId: first?.orderItem.variantId ?? undefined,
        expectedQty: units,
      });
    } catch {
      // Oversight must never block the warehouse step; the case itself is already recorded.
    }
  }

  /** Closes the oversight exception once every unit has been classified. */
  private async resolveClassificationException(user: AuthUser, row: CaseRow): Promise<void> {
    const open = await this.prisma.businessException.findFirst({
      where: { type: 'RETURN_AWAITING_CLASSIFICATION', orderId: row.orderId, status: { notIn: ['RESOLVED'] } },
      select: { id: true },
    });
    if (!open) return;
    try {
      await this.exceptions.departmentUpdate(user, open.id, 'RESOLVE', `${reference(row.number)}: every returned unit classified`);
    } catch {
      // The classification stands either way; the Owner can still close the exception by hand.
    }
  }

  /** Used by tests and screens that need the label without loading a case. */
  static reference = reference;

  /** Exposed so a caller can ask which classifications exist without importing the enum. */
  static classifications: readonly ReturnClassification[] = ['RESTOCK', 'QUARANTINE', 'DAMAGED'];
}
