/**
 * Typed Frontend API Client for Stock Manager (`/workspace/stock/*`) & Quality Control (`/qc/*`).
 *
 * Every function calls the real NestJS backend through Next.js's `/api` proxy (`apiFetch`),
 * attaching the signed-in user's Supabase JWT token. Payloads strictly match the NestJS DTOs
 * (`whitelist: true, forbidNonWhitelisted: true`).
 */
import type {
  ActivityBoardDto,
  CollectionBoardDto,
  CountBatchDto,
  ExceptionDto,
  ExceptionSeverity,
  ExceptionType,
  OrderCollectionDto,
  PackingOrderDto,
  PreparationBoardDto,
  ReceiptSource,
  ReceivingBoardDto,
  ReturnBoardDto,
  ReturnCaseDto,
  StaffCountBoardDto,
  StockAction,
  StockDetailDto,
  StockReceiptDto,
  StockReportDto,
  WarehouseInventoryDto,
} from '@bossone/shared';
import { apiFetch } from './api';

/* ==========================================================================
 * Response Types (matching NestJS Warehouse & QC services)
 * ========================================================================== */

export interface WarehouseDashboardDto {
  hub: string;
  kpis: {
    totalSkus: number;
    trackedSkus: number;
    pickTasksTotal: number;
    pickTasksCompleted: number;
    pickTasksPending: number;
    reservedUnits: number;
    restockAlerts: number;
    grnCountToday: number;
    grnUnitsToday: number;
    quarantineLots: number;
    quarantineUnits: number;
  };
  quickCards: {
    movementsToday: number;
    activeCountBatches: number;
    pendingApprovalBatches: number;
    returnsAwaitingClassification: number;
    criticalExceptions: number;
    mediumExceptions: number;
  };
  activities: {
    id: string;
    at: string;
    sku: string;
    text: string;
    type: 'inbound' | 'shortage' | 'returns' | 'dispatch' | 'audit';
    href: string;
  }[];
}

export interface OrderForCollectionDto {
  orderId: string;
  orderNumber: string;
  customer: string | null;
  branch: string;
  status: string;
  placedAt: string;
  billRef: string;
  note: string;
  collectionId: string | null;
  collectionStatus: 'DRAFT' | 'CONFIRMED' | null;
  items: {
    orderItemId: string;
    sku: string;
    productName: string;
    variantName: string;
    packLabel: string | null;
    unitsPerPack: number | null;
    moq: number | null;
    unitPrice: string;
    orderedQty: number;
    pickedQty: number;
    note: string | null;
  }[];
}

export interface CountCandidateDto {
  variantId: string;
  sku: string;
  productName: string;
  variantName: string;
  unitsPerPack: number | null;
  systemQty: number;
  location: { id: string; code: string; name: string } | null;
}

export interface StaffGoalItemDto {
  id: string;
  reference: string;
  name: string;
  description: string | null;
  scope: 'INDIVIDUAL' | 'TEAM';
  role: string;
  metric: string;
  target: number;
  current: number;
  progressPercent: number;
  startDate: string;
  deadline: string;
  reviewPeriod: string | null;
  instructions: string | null;
  status: 'ACTIVE' | 'OVERDUE' | 'COMPLETED' | 'NOT_COMPLETED' | 'WITHDRAWN';
  closedAt: string | null;
  feedback: string | null;
  assignedBy: string;
  revisions: { id: string; reason: string | null; changedBy: string; at: string }[];
}

export interface StaffGoalsResponseDto {
  items: StaffGoalItemDto[];
  summary: {
    active: number;
    overdue: number;
    completed: number;
    missed: number;
    total: number;
    completionPercent: number;
  };
}

export interface QcOrderCardDto {
  orderId: string;
  orderNumber: string;
  customer: string;
  branch: string;
  status: string;
  placedAt: string;
  units: number;
  lines: number;
  packed: boolean;
  cartons: number;
  sealId: string | null;
  packedBy: string | null;
  isReinspection: boolean;
  awaitingStockRework?: boolean;
  segregationBlocked: boolean;
  latestInspection: {
    id: string;
    reference: string;
    result: 'IN_PROGRESS' | 'PASSED' | 'FAILED';
    stickerRef: string | null;
    inspector: string | null;
    completedAt: string | null;
    note: string | null;
  } | null;
}

export interface QcHistoryItemDto {
  id: string;
  reference: string;
  orderId: string;
  orderNumber: string;
  customer: string;
  result: 'IN_PROGRESS' | 'PASSED' | 'FAILED';
  reinspection: boolean;
  stickerRef: string | null;
  note: string | null;
  inspector: string;
  startedAt: string;
  completedAt: string | null;
  passedUnits: number;
  failedUnits: number;
}

export interface QcQuarantineLotDto {
  variantId: string;
  sku: string;
  productName: string;
  variantName: string;
  brandName: string | null;
  packLabel: string | null;
  unitsPerPack: number | null;
  location: string;
  physicalQty: number;
  reservedQty: number;
  damagedQty: number;
  quarantinedQty: number;
  availableQty: number;
  holdReason: string;
  heldBy: string;
  heldAt: string;
}

export interface QcQuarantineBoardDto {
  lots: QcQuarantineLotDto[];
  totalUnits: number;
  history: {
    id: string;
    at: string;
    kind: string;
    sku: string;
    productName: string;
    quarantinedDelta: number;
    damagedDelta: number;
    reason: string | null;
    actor: string;
  }[];
}

export interface QcBoardDto {
  stats: {
    pendingCount: number;
    reinspectionCount: number;
    handoverReadyCount: number;
    returnsAwaitingQc: number;
    quarantineLotsCount: number;
    quarantineUnitsTotal: number;
    passedToday: number;
    failedToday: number;
    passRatePercent: number;
  };
  pending: QcOrderCardDto[];
  reinspections: QcOrderCardDto[];
  handover: QcOrderCardDto[];
  quarantineLots: QcQuarantineLotDto[];
  history: QcHistoryItemDto[];
}

export interface QcOrderDetailDto {
  orderId: string;
  orderNumber: string;
  status: string;
  placedAt: string;
  customer: string;
  branch: string;
  segregationBlocked: boolean;
  packing: {
    cartons: number;
    sealId: string | null;
    note: string | null;
    status: string;
    packedBy: string | null;
  } | null;
  collectionOfficer: string | null;
  items: {
    orderItemId: string;
    sku: string;
    productName: string;
    variantName: string;
    packLabel: string | null;
    unitsPerPack: number | null;
    orderedQty: number;
    collectedQty: number;
    previous: {
      passedQty: number;
      failedQty: number;
      labelOk: boolean;
      quantityOk: boolean;
      sealOk: boolean;
      conditionOk: boolean;
      expiryOk: boolean;
      defectNote: string | null;
    } | null;
  }[];
  inspections: {
    id: string;
    reference: string;
    result: 'IN_PROGRESS' | 'PASSED' | 'FAILED';
    reinspection: boolean;
    stickerRef: string | null;
    note: string | null;
    inspector: string | null;
    startedAt: string;
    completedAt: string | null;
  }[];
}

/* ==========================================================================
 * Helpers
 * ========================================================================== */

function qs(params: Record<string, string | number | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      sp.set(k, String(v));
    }
  }
  const str = sp.toString();
  return str ? `?${str}` : '';
}

/* ==========================================================================
 * 1. Stock Manager Warehouse API (`/staff/warehouse/*` & `/staff/stock/*`)
 * ========================================================================== */

export const warehouseApi = {
  /** Live Stock Manager Dashboard overview KPIs & activity feed. */
  dashboard: () => apiFetch<WarehouseDashboardDto>('/staff/warehouse/dashboard'),

  /** Paginated warehouse inventory catalog with deduction breakdown & pack tiers. */
  inventory: (params: {
    q?: string;
    filter?: 'ALL' | 'AVAILABLE' | 'LOW' | 'OUT' | 'HIDDEN';
    tier?: 'ALL' | 'retail' | 'bulk';
    page?: number;
    pageSize?: number;
  } = {}) => apiFetch<WarehouseInventoryDto>(`/staff/warehouse/inventory${qs(params)}`),

  /** Detailed stock ledger, before/after movements, and open reservations for one SKU. */
  variantDetail: (variantIdOrSku: string) =>
    apiFetch<StockDetailDto>(`/staff/warehouse/inventory/${encodeURIComponent(variantIdOrSku)}`),

  /** Direct stock movement (`RECEIVE`, `DAMAGE`, `QUARANTINE`, `RELEASE`, `WRITE_OFF`). */
  moveStock: (variantId: string, body: { action: StockAction; quantity: number; reason: string }) =>
    apiFetch(`/staff/stock/${variantId}/move`, { method: 'POST', body: JSON.stringify(body) }),

  /** Update low-stock threshold or warehouse location for a variant. */
  updateStockSettings: (variantId: string, body: { lowStockAt?: number | null; locationId?: string | null }) =>
    apiFetch(`/staff/stock/${variantId}/settings`, { method: 'PUT', body: JSON.stringify(body) }),

  /* ---- Inbound Receiving (GRN) ---- */
  receipts: (params: { source?: string; q?: string } = {}) =>
    apiFetch<ReceivingBoardDto>(`/staff/warehouse/receipts${qs(params)}`),

  saveReceiptDraft: (body: {
    id?: string;
    source: ReceiptSource;
    consignor: string;
    reference?: string;
    locationId?: string;
    note?: string;
    lines: { variantId: string; documentedQty: number; actualQty: number; note?: string }[];
  }) => apiFetch<StockReceiptDto>('/staff/warehouse/receipts', { method: 'POST', body: JSON.stringify(body) }),

  confirmReceipt: (id: string) =>
    apiFetch<StockReceiptDto>(`/staff/warehouse/receipts/${id}/confirm`, { method: 'POST' }),

  /* ---- Order Stock Collection (Reservations & Orders) ---- */
  collections: (q?: string) => apiFetch<CollectionBoardDto>(`/staff/warehouse/collections${qs({ q })}`),

  orderForCollection: (orderId: string) =>
    apiFetch<OrderForCollectionDto>(`/staff/warehouse/collections/order/${orderId}`),

  saveCollectionDraft: (body: {
    orderId: string;
    billRef?: string;
    note?: string;
    lines: { orderItemId: string; pickedQty: number; note?: string }[];
  }) => apiFetch<OrderCollectionDto>('/staff/warehouse/collections', { method: 'POST', body: JSON.stringify(body) }),

  confirmCollection: (collectionId: string) =>
    apiFetch<OrderCollectionDto>(`/staff/warehouse/collections/${collectionId}/confirm`, { method: 'POST' }),

  /* ---- Order Preparation & Packing ---- */
  preparation: (q?: string) => apiFetch<PreparationBoardDto>(`/staff/warehouse/preparation${qs({ q })}`),

  savePackingDraft: (orderId: string, body: { cartons: number; sealId?: string; note?: string }) =>
    apiFetch<PackingOrderDto>(`/staff/warehouse/preparation/${orderId}/draft`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  confirmPacking: (orderId: string, body: { cartons: number; sealId?: string; note?: string }) =>
    apiFetch<PackingOrderDto>(`/staff/warehouse/preparation/${orderId}/confirm`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  /* ---- Physical Stock Counting (UI11) ---- */
  countBoard: () => apiFetch<StaffCountBoardDto>('/staff/stock/count-board'),

  countCandidates: (params: { q?: string; locationId?: string; take?: number } = {}) =>
    apiFetch<CountCandidateDto[]>(`/staff/stock/count-candidates${qs(params)}`),

  saveCountDraft: (body: {
    id?: string;
    note?: string;
    witnessId?: string;
    locationId?: string;
    lines: { variantId: string; countedQty: number; reason?: string; evidencePath?: string }[];
  }) => apiFetch<CountBatchDto>('/staff/stock/count-board/draft', { method: 'POST', body: JSON.stringify(body) }),

  submitCountDraft: (id: string) =>
    apiFetch<CountBatchDto>(`/staff/stock/count-board/${id}/submit`, { method: 'POST' }),

  /* ---- Activity History, Reports & Goals ---- */
  activity: (params: { q?: string; kind?: string; page?: number; pageSize?: number } = {}) =>
    apiFetch<ActivityBoardDto>(`/staff/warehouse/activity${qs(params)}`),

  reports: (days = 30) => apiFetch<StockReportDto>(`/staff/warehouse/reports${qs({ days })}`),

  myGoals: () => apiFetch<StaffGoalsResponseDto>('/staff/goals/mine'),
};

/* ==========================================================================
 * 2. Returns & Exceptions API (`/manage/returns/*` & `/staff/exceptions/*`)
 * ========================================================================== */

export const returnsApi = {
  board: (params: { status?: string; q?: string } = {}) =>
    apiFetch<ReturnBoardDto>(`/manage/returns${qs(params)}`),

  getOne: (id: string) => apiFetch<ReturnCaseDto>(`/manage/returns/${id}`),

  markReceived: (id: string, note?: string) =>
    apiFetch<ReturnCaseDto>(`/manage/returns/${id}/received`, {
      method: 'POST',
      body: JSON.stringify(note ? { note } : {}),
    }),

  qcVerify: (
    id: string,
    body: {
      lines: {
        orderItemId: string;
        verifiedQty: number;
        qcGoodQty?: number;
        qcDamagedQty?: number;
        qcReviewQty?: number;
        note?: string;
      }[];
      note?: string;
    },
  ) => apiFetch<ReturnCaseDto>(`/manage/returns/${id}/verify`, { method: 'POST', body: JSON.stringify(body) }),

  classify: (
    id: string,
    body: {
      lines: { orderItemId: string; restockedQty: number; quarantinedQty: number; damagedQty: number }[];
      note: string;
    },
  ) => apiFetch<ReturnCaseDto>(`/manage/returns/${id}/classify`, { method: 'POST', body: JSON.stringify(body) }),
};

export const exceptionsApi = {
  list: (params: { status?: string; area?: string; take?: number } = {}) =>
    apiFetch<ExceptionDto[]>(`/staff/exceptions${qs(params)}`),

  raise: (body: {
    type: ExceptionType;
    severity: ExceptionSeverity;
    title: string;
    details?: string;
    variantId?: string;
    orderId?: string;
    expectedQty?: number;
    actualQty?: number;
    needsOwnerDecision?: boolean;
  }) => apiFetch<ExceptionDto>('/staff/exceptions', { method: 'POST', body: JSON.stringify(body) }),

  update: (id: string, body: { action: 'NOTE' | 'RESOLVE'; note: string }) =>
    apiFetch<ExceptionDto>(`/staff/exceptions/${id}/update`, { method: 'POST', body: JSON.stringify(body) }),
};

/* ==========================================================================
 * 3. Quality Control API (`/staff/qc/*`)
 * ========================================================================== */

export const qcApi = {
  board: () => apiFetch<QcBoardDto>('/staff/qc/board'),

  orderDetail: (orderId: string) => apiFetch<QcOrderDetailDto>(`/staff/qc/orders/${orderId}`),

  submitInspection: (
    orderId: string,
    body: {
      result: 'PASSED' | 'FAILED';
      stickerRef?: string;
      note?: string;
      lines: {
        orderItemId: string;
        passedQty: number;
        failedQty: number;
        labelOk: boolean;
        quantityOk: boolean;
        sealOk: boolean;
        conditionOk: boolean;
        expiryOk: boolean;
        defectNote?: string;
      }[];
    },
  ) =>
    apiFetch<{ inspectionId: string; detail: QcOrderDetailDto }>(`/staff/qc/orders/${orderId}/inspect`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  quarantine: () => apiFetch<QcQuarantineBoardDto>('/staff/qc/quarantine'),

  resolveQuarantine: (
    variantId: string,
    body: { releaseQty: number; damageQty: number; note: string },
  ) =>
    apiFetch<QcQuarantineBoardDto>(`/staff/qc/quarantine/${variantId}/resolve`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  myGoals: () => apiFetch<StaffGoalsResponseDto>('/staff/qc/goals'),
};
