import { Injectable, NotFoundException } from '@nestjs/common';
import {
  availableStock,
  orderNumber,
  packsOf,
  type ActivityBoardDto,
  type ActivityRowDto,
  type StockDetailDto,
  type StockMovementKind,
  type StockMovementRowDto,
  type StockReportDto,
  type WarehouseInventoryDto,
  type WarehouseRowDto,
} from '@bossone/shared';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../auth/auth-user';
import { colomboDayStart, colomboToday, personName } from '../common/actor';
import { InventoryService, RESERVED_ORDER_STATUSES } from '../inventory/inventory.service';
import { PRODUCT_IMAGES_BUCKET, StorageService } from '../common/storage/storage.service';
import { PrismaService } from '../prisma/prisma.service';
import type { ActivityQueryDto, WarehouseInventoryQueryDto } from './dto';
import { grnNumber } from './warehouse-receiving.service';

/**
 * Stock Manager Overview, Inventory Catalog, Lot Detail, Activity Ledger, Reports & Goals Service.
 *
 * Every metric is computed directly from live PostgreSQL tables (`InventoryLevel`, `StockMovement`,
 * `Order`, `StockReceipt`, `StockCount`, `ReturnCase`, `BusinessException`, `Goal`) so dashboard,
 * inventory, and reports never drift out of sync.
 */
@Injectable()
export class WarehouseDashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventory: InventoryService,
    private readonly storage: StorageService,
  ) {}

  /* ========================================================================
   * 1. Dashboard Overview (UI01)
   * ======================================================================== */

  async dashboard() {
    const todayStart = colomboDayStart(colomboToday());

    const [
      rows,
      ordersOpen,
      collectionsToday,
      receiptsToday,
      movementsTodayCount,
      countsActive,
      countsSubmitted,
      returnsAwaitingClass,
      exceptionsOpen,
      recentMovements,
      recentExceptions,
      locations,
    ] = await Promise.all([
      this.allWarehouseRows(),
      this.prisma.order.count({ where: { status: 'PLACED' } }),
      this.prisma.orderCollection.count({ where: { status: 'CONFIRMED', confirmedAt: { gte: todayStart } } }),
      this.prisma.stockReceipt.findMany({
        where: { createdAt: { gte: todayStart } },
        include: { lines: true },
      }),
      this.prisma.stockMovement.count({ where: { createdAt: { gte: todayStart } } }),
      this.prisma.stockCount.count({ where: { status: 'DRAFT' } }),
      this.prisma.stockCount.count({ where: { status: 'SUBMITTED' } }),
      this.prisma.returnCase.count({
        where: { status: { in: ['RECEIVED', 'QC_VERIFIED'] } },
      }),
      this.prisma.businessException.findMany({
        where: { area: 'STOCK', status: { not: 'RESOLVED' } },
        select: { severity: true },
      }),
      this.prisma.stockMovement.findMany({
        orderBy: { createdAt: 'desc' },
        take: 12,
        include: {
          variant: { select: { sku: true, product: { select: { name: true } } } },
          order: { select: { number: true, placedAt: true } },
        },
      }),
      this.prisma.businessException.findMany({
        where: { area: 'STOCK' },
        orderBy: { detectedAt: 'desc' },
        take: 5,
        include: { variant: { select: { sku: true } } },
      }),
      this.prisma.stockLocation.findFirst({ where: { isActive: true }, orderBy: { createdAt: 'asc' } }),
    ]);

    const tracked = rows.filter((r) => r.figures.physical > 0 || r.lowStockAt !== null);
    const totalSkus = rows.length;
    const reservedUnits = rows.reduce((s, r) => s + r.figures.reserved, 0);
    const restockAlerts = rows.filter((r) => r.state === 'LOW' || r.state === 'OUT').length;
    const quarantineSkus = rows.filter((r) => r.figures.quarantined > 0).length;
    const quarantineUnits = rows.reduce((s, r) => s + r.figures.quarantined, 0);
    const grnUnitsToday = receiptsToday.reduce(
      (s, r) => s + r.lines.reduce((ls, l) => ls + l.actualQty, 0),
      0,
    );

    const criticalExceptions = exceptionsOpen.filter(
      (e) => e.severity === 'CRITICAL' || e.severity === 'HIGH',
    ).length;
    const mediumExceptions = exceptionsOpen.length - criticalExceptions;

    // Combine recent stock movements & exceptions into one chronological stream
    const stream = [
      ...recentMovements.map((m) => {
        const isInbound = m.kind === 'RECEIVED' || m.kind === 'RETURN_RESTOCKED';
        const isReturn = m.kind === 'RETURN_RESTOCKED' || m.kind === 'QUARANTINED';
        const ordRef = m.order ? ` for ${orderNumber(m.order.number, m.order.placedAt)}` : '';
        const delta = m.physicalDelta !== 0 ? m.physicalDelta : m.damagedDelta !== 0 ? m.damagedDelta : m.quarantinedDelta;
        return {
          id: m.id,
          at: m.createdAt.toISOString(),
          sku: m.variant.sku,
          text: `${m.variant.product.name} — ${m.kind.replaceAll('_', ' ').toLowerCase()} (${delta > 0 ? `+${delta}` : delta} units)${ordRef}${m.reason ? ` · ${m.reason}` : ''}`,
          type: isReturn ? 'returns' : isInbound ? 'inbound' : m.kind === 'DISPATCHED' ? 'dispatch' : 'audit',
          href: isInbound ? '/workspace/stock/inbound' : isReturn ? '/workspace/stock/returns' : '/workspace/stock/activity',
        };
      }),
      ...recentExceptions.map((ex) => ({
        id: ex.id,
        at: ex.detectedAt.toISOString(),
        sku: ex.variant?.sku ?? `EX-${String(ex.number).padStart(4, '0')}`,
        text: `${ex.title}`,
        type: 'shortage' as const,
        href: '/workspace/stock/exceptions',
      })),
    ]
      .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
      .slice(0, 12);

    return {
      hub: locations ? `${locations.name} • ${locations.code}` : 'Colombo Central DC • WH01',
      kpis: {
        totalSkus,
        trackedSkus: tracked.length,
        pickTasksTotal: ordersOpen + collectionsToday,
        pickTasksCompleted: collectionsToday,
        pickTasksPending: ordersOpen,
        reservedUnits,
        restockAlerts,
        grnCountToday: receiptsToday.length,
        grnUnitsToday,
        quarantineLots: quarantineSkus,
        quarantineUnits,
      },
      quickCards: {
        movementsToday: movementsTodayCount,
        activeCountBatches: countsActive,
        pendingApprovalBatches: countsSubmitted,
        returnsAwaitingClassification: returnsAwaitingClass,
        criticalExceptions,
        mediumExceptions,
      },
      activities: stream,
    };
  }

  /* ========================================================================
   * 2. Warehouse Inventory Catalog (UI03) & Lot Detail (UI04)
   * ======================================================================== */

  async allWarehouseRows(): Promise<WarehouseRowDto[]> {
    const [variants, reservedMap] = await Promise.all([
      this.prisma.productVariant.findMany({
        where: { product: { status: { not: 'DISCONTINUED' } } },
        include: {
          product: {
            select: {
              id: true,
              name: true,
              status: true,
              customerVisible: true,
              brandId: true,
              brand: { select: { id: true, name: true } },
              categoryId: true,
              category: { select: { id: true, name: true } },
              images: { take: 1, orderBy: { sortOrder: 'asc' }, select: { storagePath: true } },
            },
          },
          inventory: {
            include: { location: { select: { code: true, name: true } } },
          },
        },
        orderBy: [{ product: { name: 'asc' } }, { name: 'asc' }],
      }),
      this.inventory.reservedByVariant(),
    ]);

    return variants.map((v) => {
      const inv = v.inventory;
      const figures = {
        physical: inv?.physicalQty ?? 0,
        reserved: reservedMap.get(v.id) ?? 0,
        damaged: inv?.damagedQty ?? 0,
        quarantined: inv?.quarantinedQty ?? 0,
      };
      const available = availableStock(figures);
      const lowAt = inv?.lowStockAt ?? Math.max(12, v.moq * 2);
      const state: WarehouseRowDto['state'] =
        available <= 0 ? 'OUT' : available <= lowAt ? 'LOW' : 'AVAILABLE';
      const imgPath = v.product.images[0]?.storagePath ?? null;

      return {
        variantId: v.id,
        productId: v.product.id,
        brandId: v.product.brandId,
        categoryId: v.product.categoryId,
        categoryName: v.product.category?.name ?? null,
        sku: v.sku,
        productName: v.product.name,
        variantName: v.name,
        brandName: v.product.brand?.name ?? null,
        imageUrl: imgPath ? this.storage.publicUrl(PRODUCT_IMAGES_BUCKET, imgPath) : null,
        packLabel: v.packLabel,
        unitsPerPack: v.unitsPerPack,
        moq: v.moq,
        orderIncrement: v.orderIncrement,
        price: v.price ? v.price.toFixed(2) : null,
        figures,
        available,
        lowStockAt: inv?.lowStockAt ?? null,
        location: inv?.location ? { code: inv.location.code, name: inv.location.name } : null,
        customerVisible: v.product.customerVisible && v.isActive && v.product.status === 'ACTIVE',
        state,
      };
    });
  }

  async warehouseInventory(query: WarehouseInventoryQueryDto): Promise<WarehouseInventoryDto> {
    const [all, locations] = await Promise.all([
      this.allWarehouseRows(),
      this.prisma.stockLocation.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } }),
    ]);

    const summary = {
      tracked: all.length,
      physical: all.reduce((s, r) => s + r.figures.physical, 0),
      available: all.reduce((s, r) => s + r.available, 0),
      reserved: all.reduce((s, r) => s + r.figures.reserved, 0),
      damaged: all.reduce((s, r) => s + r.figures.damaged, 0),
      quarantined: all.reduce((s, r) => s + r.figures.quarantined, 0),
      lowStock: all.filter((r) => r.state === 'LOW').length,
      outOfStock: all.filter((r) => r.state === 'OUT').length,
      hidden: all.filter((r) => !r.customerVisible).length,
      packs: all.reduce((s, r) => s + Math.floor(packsOf(r.figures.physical, r.unitsPerPack) ?? 0), 0),
    };

    const term = query.q?.trim().toLowerCase();
    const filtered = all.filter((r) => {
      if (term && !`${r.sku} ${r.productName} ${r.variantName} ${r.brandName ?? ''} ${r.categoryName ?? ''}`.toLowerCase().includes(term)) {
        return false;
      }
      if (query.filter === 'AVAILABLE' && r.state !== 'AVAILABLE') return false;
      if (query.filter === 'LOW' && r.state !== 'LOW') return false;
      if (query.filter === 'OUT' && r.state !== 'OUT') return false;
      if (query.filter === 'HIDDEN' && r.customerVisible) return false;
      if (query.tier === 'retail' && (r.unitsPerPack ?? 12) > 12) return false;
      if (query.tier === 'bulk' && (r.unitsPerPack ?? 0) < 24) return false;
      return true;
    });

    const pageSize = query.pageSize ?? 25;
    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const page = Math.max(1, Math.min(query.page ?? 1, totalPages));
    const rows = filtered.slice((page - 1) * pageSize, page * pageSize);

    const locStats = locations.map((loc) => {
      const matching = all.filter((r) => r.location?.code === loc.code);
      return {
        code: loc.code,
        name: loc.name,
        variants: matching.length,
        units: matching.reduce((s, r) => s + r.figures.physical, 0),
      };
    });

    const brandsMap = new Map<string, string>();
    const catsMap = new Map<string, string>();
    for (const r of all) {
      if (r.brandId && r.brandName) brandsMap.set(r.brandId, r.brandName);
      if (r.categoryId && r.categoryName) catsMap.set(r.categoryId, r.categoryName);
    }

    return {
      rows,
      total: filtered.length,
      page,
      pageSize,
      summary,
      locations: locStats,
      brands: [...brandsMap.entries()].map(([id, name]) => ({ id, name })),
      categories: [...catsMap.entries()].map(([id, name]) => ({ id, name })),
      variants: [...new Set(all.map((r) => r.variantName))],
    };
  }

  /** Detailed stock ledger & active reservations for one variant (UI04 Warehouse Lots). */
  async variantDetail(variantIdOrSku: string): Promise<StockDetailDto> {
    const all = await this.allWarehouseRows();
    const row =
      all.find((r) => r.variantId === variantIdOrSku || r.sku.toLowerCase() === variantIdOrSku.toLowerCase()) ??
      all[0];
    if (!row) throw new NotFoundException('No warehouse SKU found');

    const [rawMovements, openOrderItems] = await Promise.all([
      this.prisma.stockMovement.findMany({
        where: { variantId: row.variantId },
        orderBy: { createdAt: 'desc' },
        take: 40,
        include: { actor: { select: { fullName: true, email: true } } },
      }),
      this.prisma.orderItem.findMany({
        where: {
          variantId: row.variantId,
          order: { status: { in: [...RESERVED_ORDER_STATUSES] } },
        },
        include: {
          order: {
            select: {
              id: true,
              number: true,
              status: true,
              placedAt: true,
              user: {
                select: {
                  fullName: true,
                  email: true,
                  salons: { take: 1, select: { tradeName: true } },
                },
              },
            },
          },
        },
        orderBy: { order: { placedAt: 'desc' } },
      }),
    ]);

    // Walk backwards from current physical balance to derive exact before/after per movement
    let runningAfter = row.figures.physical;
    const movements: StockMovementRowDto[] = rawMovements.map((m) => {
      const after = runningAfter;
      const before = after - m.physicalDelta;
      runningAfter = before;
      return {
        id: m.id,
        at: m.createdAt.toISOString(),
        kind: m.kind,
        physicalDelta: m.physicalDelta,
        damagedDelta: m.damagedDelta,
        quarantinedDelta: m.quarantinedDelta,
        reason: m.reason,
        actor: personName(m.actor),
        physicalBefore: Math.max(0, before),
        physicalAfter: Math.max(0, after),
      };
    });

    const reservations = openOrderItems.map((it) => ({
      orderId: it.order.id,
      orderNumber: orderNumber(it.order.number, it.order.placedAt),
      customer: it.order.user.salons[0]?.tradeName ?? personName(it.order.user),
      quantity: it.quantity,
      status: it.order.status,
      placedAt: it.order.placedAt.toISOString(),
    }));

    return { row, movements, reservations };
  }

  /* ========================================================================
   * 3. Immutable Stock Activity History (UI09)
   * ======================================================================== */

  async activityBoard(query: ActivityQueryDto): Promise<ActivityBoardDto> {
    const where: Prisma.StockMovementWhereInput = {};
    if (query.kind && query.kind !== 'ALL') {
      where.kind = query.kind as Prisma.EnumStockMovementKindFilter['equals'];
    }
    if (query.q?.trim()) {
      const term = query.q.trim();
      where.OR = [
        { reason: { contains: term, mode: 'insensitive' } },
        { variant: { sku: { contains: term, mode: 'insensitive' } } },
        { variant: { product: { name: { contains: term, mode: 'insensitive' } } } },
      ];
    }

    const pageSize = query.pageSize ?? 30;
    const page = Math.max(1, query.page ?? 1);

    const [total, rawRows, allWindow] = await Promise.all([
      this.prisma.stockMovement.count({ where }),
      this.prisma.stockMovement.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          actor: { select: { id: true, fullName: true, email: true, roles: { select: { role: true } } } },
          variant: { select: { id: true, sku: true, name: true, unitsPerPack: true, product: { select: { name: true } } } },
          order: { select: { id: true, number: true, placedAt: true } },
        },
      }),
      this.prisma.stockMovement.findMany({
        take: 300,
        orderBy: { createdAt: 'desc' },
        include: { actor: { select: { id: true, fullName: true, email: true } } },
      }),
    ]);

    const rows: ActivityRowDto[] = rawRows.map((m) => ({
      id: m.id,
      at: m.createdAt.toISOString(),
      kind: m.kind as StockMovementKind,
      actor: personName(m.actor),
      actorRole: m.actor?.roles[0]?.role ?? null,
      variantId: m.variant.id,
      sku: m.variant.sku,
      productName: m.variant.product.name,
      variantName: m.variant.name,
      unitsPerPack: m.variant.unitsPerPack,
      physicalDelta: m.physicalDelta,
      damagedDelta: m.damagedDelta,
      quarantinedDelta: m.quarantinedDelta,
      reason: m.reason,
      orderId: m.order?.id ?? null,
      orderNumber: m.order ? orderNumber(m.order.number, m.order.placedAt) : null,
      stockCountId: m.stockCountId,
      exceptionId: m.exceptionId,
    }));

    const operatorsMap = new Map<string, string>();
    let adjustments = 0;
    let fulfilment = 0;
    let unitsIn = 0;
    let unitsOut = 0;

    for (const m of allWindow) {
      if (m.actor) {
        operatorsMap.set(m.actor.id, personName(m.actor) ?? 'Staff');
      }
      if (['COUNT_ADJUSTMENT', 'CORRECTION', 'MARKED_DAMAGED', 'WRITTEN_OFF', 'QUARANTINED', 'RELEASED_FROM_QUARANTINE'].includes(m.kind)) {
        adjustments++;
      }
      if (['RECEIVED', 'DISPATCHED', 'RETURN_RESTOCKED'].includes(m.kind)) {
        fulfilment++;
      }
      if (m.physicalDelta > 0) unitsIn += m.physicalDelta;
      if (m.physicalDelta < 0) unitsOut += Math.abs(m.physicalDelta);
    }

    return {
      rows,
      total,
      page,
      pageSize,
      stats: {
        movements: allWindow.length,
        adjustments,
        fulfilment,
        unitsIn,
        unitsOut,
      },
      operators: [...operatorsMap.entries()].map(([id, name]) => ({ id, name })),
    };
  }

  /* ========================================================================
   * 4. Stock Reports & Analytics (UI08)
   * ======================================================================== */

  async reports(days = 30): Promise<StockReportDto> {
    const now = new Date();
    const fromDate = new Date(now.getTime() - days * 86_400_000);

    const [inv, movements, collections, packings, receipts, activity] = await Promise.all([
      this.warehouseInventory({ pageSize: 1 }),
      this.prisma.stockMovement.findMany({ where: { createdAt: { gte: fromDate } } }),
      this.prisma.orderCollection.findMany({
        where: { status: 'CONFIRMED', confirmedAt: { gte: fromDate } },
        include: { lines: true },
      }),
      this.prisma.orderPacking.count({ where: { status: 'CONFIRMED', confirmedAt: { gte: fromDate } } }),
      this.prisma.stockReceipt.findMany({
        where: { status: 'CONFIRMED', confirmedAt: { gte: fromDate } },
        include: { lines: true },
      }),
      this.activityBoard({ pageSize: 8 }),
    ]);

    let unitsIn = 0;
    let unitsOut = 0;
    const byKindMap = new Map<StockMovementKind, { movements: number; units: number }>();

    for (const m of movements) {
      const k = m.kind as StockMovementKind;
      if (m.physicalDelta > 0) unitsIn += m.physicalDelta;
      if (m.physicalDelta < 0) unitsOut += Math.abs(m.physicalDelta);
      const cur = byKindMap.get(k) ?? { movements: 0, units: 0 };
      cur.movements += 1;
      cur.units += Math.abs(m.physicalDelta || m.damagedDelta || m.quarantinedDelta);
      byKindMap.set(k, cur);
    }

    const unitsPicked = collections.reduce((s, c) => s + c.lines.reduce((ls, l) => ls + l.pickedQty, 0), 0);
    const unitsOrdered = collections.reduce((s, c) => s + c.lines.reduce((ls, l) => ls + l.orderedQty, 0), 0);
    const shortageUnits = Math.max(0, unitsOrdered - unitsPicked);
    const unitsReceived = receipts.reduce((s, r) => s + r.lines.reduce((ls, l) => ls + l.actualQty, 0), 0);

    const allRows = await this.allWarehouseRows();
    const attention = allRows
      .filter((r) => r.state === 'LOW' || r.state === 'OUT')
      .slice(0, 12)
      .map((r) => ({
        variantId: r.variantId,
        sku: r.sku,
        productName: r.productName,
        available: r.available,
        lowStockAt: r.lowStockAt,
        unitsPerPack: r.unitsPerPack,
      }));

    return {
      period: {
        from: fromDate.toISOString(),
        to: now.toISOString(),
        label: `Last ${days} Days`,
      },
      stock: {
        physical: inv.summary.physical,
        reserved: inv.summary.reserved,
        damaged: inv.summary.damaged,
        quarantined: inv.summary.quarantined,
        available: inv.summary.available,
        packs: inv.summary.packs,
        skus: inv.summary.tracked,
        availablePercent:
          inv.summary.physical > 0 ? Math.round((inv.summary.available / inv.summary.physical) * 1000) / 10 : null,
      },
      movement: {
        unitsIn,
        unitsOut,
        byKind: [...byKindMap.entries()].map(([kind, v]) => ({ kind, ...v })),
      },
      work: {
        collectionsConfirmed: collections.length,
        unitsPicked,
        shortageUnits,
        shortagePercent: unitsOrdered > 0 ? Math.round((shortageUnits / unitsOrdered) * 1000) / 10 : 0,
        packingsConfirmed: packings,
        sentToQc: packings,
        receiptsConfirmed: receipts.length,
        unitsReceived,
      },
      attention,
      recent: activity.rows,
    };
  }

  /* ========================================================================
   * 5. Staff Assigned Goals & History (UI06 & UI07)
   * ======================================================================== */

  async myGoals(user: AuthUser) {
    const goals = await this.prisma.goal.findMany({
      where: {
        OR: [
          { assigneeId: user.id },
          { scope: 'TEAM', role: { in: user.roles } },
        ],
      },
      orderBy: [{ status: 'asc' }, { deadline: 'asc' }],
      include: {
        createdBy: { select: { fullName: true, email: true } },
        revisions: {
          orderBy: { createdAt: 'desc' },
          include: { changedBy: { select: { fullName: true, email: true } } },
        },
      },
    });

    // Live metric progress calculation from real warehouse & QC activity
    const [receiptsCount, collectionsCount, countsCount, qcCount] = await Promise.all([
      this.prisma.stockReceipt.count({ where: { receivedById: user.id, status: 'CONFIRMED' } }),
      this.prisma.orderCollection.count({ where: { officerId: user.id, status: 'CONFIRMED' } }),
      this.prisma.stockCount.count({ where: { submittedById: user.id, status: { not: 'DRAFT' } } }),
      this.prisma.qcInspection.count({ where: { inspectorId: user.id, result: { in: ['PASSED', 'FAILED'] } } }),
    ]);

    const now = new Date();
    const mapped = goals.map((g) => {
      const liveValue =
        g.resultValue ??
        (g.metric === 'ORDERS_PREPARED'
          ? collectionsCount + receiptsCount
          : g.metric.includes('RECEIPT') || g.metric.includes('GRN')
          ? receiptsCount
          : g.metric.includes('COUNT')
          ? countsCount
          : g.metric.includes('QC')
          ? qcCount
          : collectionsCount);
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

    const active = mapped.filter((g) => g.status === 'ACTIVE').length;
    const overdue = mapped.filter((g) => g.status === 'OVERDUE').length;
    const completed = mapped.filter((g) => g.status === 'COMPLETED').length;
    const missed = mapped.filter((g) => g.status === 'NOT_COMPLETED').length;

    return {
      items: mapped,
      summary: {
        active,
        overdue,
        completed,
        missed,
        total: mapped.length,
        completionPercent: completed + missed > 0 ? Math.round((completed / (completed + missed)) * 100) : 100,
      },
      helperRef: grnNumber(1, now),
    };
  }
}
