/**
 * Customer returns (specification §14.2).
 *
 * The delivery inspection records what the customer found wrong, with live evidence. A return case
 * is the step after it: the customer says which outcome they are asking for, then each department
 * takes its own recorded step.
 *
 *   customer asks            → OPEN
 *   Accountant decides       → AWAITING_RETURN (goods come back) or NO_RETURN_REQUIRED
 *   Stock Manager receives   → RECEIVED
 *   QC verifies              → QC_VERIFIED
 *   Stock Manager classifies → CLASSIFIED
 *   Accountant closes        → CLOSED
 *
 * Nothing moves by itself: returned units go back on sale only when the Stock Manager classifies
 * them as restocked, and the money is only ever handled by the Accountant. The Owner oversees.
 */
import type { Role } from './roles';

export const RETURN_OUTCOMES = ['REPLACEMENT', 'REFUND', 'CREDIT_NOTE'] as const;
export type ReturnOutcome = (typeof RETURN_OUTCOMES)[number];

export const RETURN_CASE_STATUSES = ['OPEN', 'AWAITING_RETURN', 'RECEIVED', 'QC_VERIFIED', 'CLASSIFIED', 'CLOSED', 'NO_RETURN_REQUIRED'] as const;
export type ReturnCaseStatus = (typeof RETURN_CASE_STATUSES)[number];

export const RETURN_CLASSIFICATIONS = ['RESTOCK', 'QUARANTINE', 'DAMAGED'] as const;
export type ReturnClassification = (typeof RETURN_CLASSIFICATIONS)[number];

/** Which role takes the next step, so every screen agrees on whose turn it is. */
export const RETURN_NEXT_ROLE: Record<ReturnCaseStatus, Role | null> = {
  OPEN: 'ACCOUNTANT',
  AWAITING_RETURN: 'STOCK_MANAGER',
  RECEIVED: 'QUALITY_CONTROLLER',
  QC_VERIFIED: 'STOCK_MANAGER',
  CLASSIFIED: 'ACCOUNTANT',
  CLOSED: null,
  NO_RETURN_REQUIRED: null,
};

/** A case is finished when no department owes it a step. */
export function returnCaseOpen(status: ReturnCaseStatus): boolean {
  return RETURN_NEXT_ROLE[status] !== null;
}

/** Units the Stock Manager still has to classify, which is what the Owner watches. */
export function awaitingClassification(status: ReturnCaseStatus): boolean {
  return status === 'RECEIVED' || status === 'QC_VERIFIED';
}

export interface ReturnLineDto {
  orderItemId: string;
  sku: string;
  productName: string;
  variantName: string;
  packLabel: string | null;
  unitsPerPack: number | null;
  /** Units the customer reported as damaged, missing, incorrect or refused. */
  requestedQty: number;
  /** Units QC actually received and checked. Null until QC has verified. */
  verifiedQty: number | null;
  qcNote: string | null;
  /** QC's condition breakdown of the verified units. Null until QC has filled them in. */
  qcGoodQty: number | null;
  qcDamagedQty: number | null;
  qcReviewQty: number | null;
  restockedQty: number;
  quarantinedQty: number;
  damagedQty: number;
  /** Unit price on the order, kept so the value of a return can be shown. */
  unitPrice: string;
}

export interface ReturnEventDto {
  id: string;
  status: ReturnCaseStatus;
  note: string | null;
  actor: string | null;
  actorRole: Role | null;
  at: string;
}

export interface ReturnCaseDto {
  id: string;
  reference: string;
  orderId: string;
  orderNumber: string;
  status: ReturnCaseStatus;
  /** The role that owes the next step, or null when the case is finished. */
  nextRole: Role | null;
  requestedOutcome: ReturnOutcome;
  customerNote: string | null;
  createdAt: string;
  decidedOutcome: ReturnOutcome | null;
  returnAuthorised: boolean | null;
  decisionNote: string | null;
  decidedBy: string | null;
  decidedAt: string | null;
  receivedBy: string | null;
  receivedAt: string | null;
  qcBy: string | null;
  qcAt: string | null;
  qcNote: string | null;
  classifiedBy: string | null;
  classifiedAt: string | null;
  closedBy: string | null;
  closedAt: string | null;
  closingNote: string | null;
  lines: ReturnLineDto[];
  /** What the salon reported on delivery, which is where the case started. Read-only everywhere. */
  deliveryReport: { note: string | null; submittedAt: string | null; reportedBy: string | null } | null;
  events: ReturnEventDto[];
  /** Units reported, and the value they came to on the order. */
  totals: { requested: number; verified: number | null; classified: number; value: string };
}

/* ---------- Owner oversight ---------- */

export interface ReturnBoardRowDto {
  id: string;
  reference: string;
  orderId: string;
  orderNumber: string;
  customer: string | null;
  branch: string;
  status: ReturnCaseStatus;
  nextRole: Role | null;
  requestedOutcome: ReturnOutcome;
  decidedOutcome: ReturnOutcome | null;
  units: number;
  value: string;
  createdAt: string;
  ageHours: number;
  /** Set once the Stock Manager has the goods and has not classified them yet. */
  awaitingClassification: boolean;
}

export interface ReturnBoardDto {
  rows: ReturnBoardRowDto[];
  open: number;
  awaitingClassification: number;
  unitsAwaiting: number;
  valueAwaiting: string | null;
  closedThisMonth: number;
  /** Average hours from the customer's request to the case closing, this month. Null = none closed. */
  averageHours: number | null;
  byStatus: { status: ReturnCaseStatus; cases: number; units: number }[];
}

/** Everything the customer may send when asking for a return. */
export interface ReturnRequestInput {
  requestedOutcome: ReturnOutcome;
  note?: string;
}
