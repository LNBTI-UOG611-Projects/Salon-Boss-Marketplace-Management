/**
 * Owner workspace, part 4: expenses & profitability, budgets, business goals and the decision board.
 * Shared by the API and the website.
 */
import type { DecisionItemDto } from './owner';

/* ---------------- Expenses ---------------- */

export const EXPENSE_CATEGORIES = ['SALARIES', 'RENT', 'DELIVERY_FUEL', 'PACKAGING', 'MARKETING', 'UTILITIES', 'MAINTENANCE', 'PROFESSIONAL_FEES', 'OTHER'] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const EXPENSE_STATUSES = ['DRAFT', 'ACCRUED', 'PAID', 'VOID'] as const;
export type ExpenseStatus = (typeof EXPENSE_STATUSES)[number];

/** File types accepted as an expense receipt. */
export const RECEIPT_EXTENSIONS = ['pdf', 'jpg', 'jpeg', 'png', 'webp'] as const;

/** Shown as EXP-2026-00012. */
export function expenseRef(n: number, date: Date | string): string {
  const year = typeof date === 'string' ? date.slice(0, 4) : String(date.getUTCFullYear());
  return `EXP-${year}-${String(n).padStart(5, '0')}`;
}

/** "2026-11" for a YYYY-MM-DD date. */
export function monthOf(date: string): string {
  return date.slice(0, 7);
}

export interface ExpenseDto {
  id: string;
  reference: string;
  description: string;
  payee: string | null;
  category: ExpenseCategory;
  amount: string;
  expenseDate: string;
  status: ExpenseStatus;
  paymentRef: string | null;
  paidAt: string | null;
  hasReceipt: boolean;
  notes: string | null;
  voidReason: string | null;
  createdBy: string | null;
  createdAt: string;
}

export interface ExpenseInput {
  description: string;
  payee?: string | null;
  category: ExpenseCategory;
  amount: number;
  expenseDate: string;
  /** DRAFT, ACCRUED or PAID. */
  status: Exclude<ExpenseStatus, 'VOID'>;
  paymentRef?: string | null;
  receiptPath?: string | null;
  notes?: string | null;
}

/* ---------------- Profitability ---------------- */

export interface CategorySpendDto {
  category: ExpenseCategory;
  amount: string;
  count: number;
  share: number;
  /** Change vs the previous month in %, null when there was nothing to compare. */
  change: number | null;
  /** Monthly cap set by the Owner, null = not configured. */
  cap: string | null;
}

export type ProfitAlertDto =
  | { kind: 'CATEGORY_SPIKE'; category: ExpenseCategory; amount: string; change: number }
  | { kind: 'OVER_BUDGET'; category: ExpenseCategory; amount: string; cap: string }
  | { kind: 'MISSING_COST'; skus: number; sample: string[] }
  | { kind: 'ACCRUED_UNPAID'; amount: string; count: number };

export interface ProfitTrendPointDto {
  month: string;
  revenue: string;
  opex: string;
  netProfit: string;
  /** Net margin %, null when there was no revenue. */
  netMargin: number | null;
}

export interface ProfitOverviewDto {
  month: string;
  currentMonth: string;
  revenue: { gross: string; discounts: string; refunds: string; net: string; orders: number; change: number | null };
  cogs: { total: string; costedLines: number; uncostedLines: number; coverage: number };
  grossProfit: string;
  grossMargin: number | null;
  opex: { total: string; paid: string; accrued: string; count: number; change: number | null };
  netProfit: string;
  netMargin: number | null;
  cash: { codCollected: string; onlineCollected: string; expensesPaid: string; accruedUnpaid: string; net: string };
  trend: ProfitTrendPointDto[];
  categories: CategorySpendDto[];
  alerts: ProfitAlertDto[];
  topMargin: { variantId: string; sku: string; name: string; moq: number; unitPrice: string; unitCost: string; margin: number } | null;
  recent: ExpenseDto[];
}

export interface ProductMarginRowDto {
  variantId: string;
  productId: string;
  sku: string;
  name: string;
  brand: string | null;
  imageUrl: string | null;
  packLabel: string | null;
  unitsPerPack: number | null;
  moq: number;
  price: string | null;
  unitCost: string | null;
  /** (price - cost) / price in %, null when either is missing. */
  margin: number | null;
  unitsSold: number;
  revenue: string;
  profit: string | null;
}

/* ---------------- Budgets ---------------- */

export interface BudgetLineDto {
  category: ExpenseCategory;
  cap: string | null;
  spent: string;
  /** spent / cap in %, null when no cap. */
  used: number | null;
}

export interface BudgetDto {
  month: string;
  lines: BudgetLineDto[];
  totalCap: string | null;
  totalSpent: string;
  /** Share of the capped budget still unused (100 - used), null when nothing is capped. */
  health: number | null;
}

/* ---------------- Business goals ---------------- */

/** How each business goal metric is measured from live records. */
export const BUSINESS_METRICS = {
  NET_REVENUE: { unit: 'LKR', better: 'UP' },
  COMPLETED_ORDERS: { unit: 'ORDERS', better: 'UP' },
  NEW_SALONS: { unit: 'SALONS', better: 'UP' },
  ORDERING_SALONS: { unit: 'SALONS', better: 'UP' },
  ACTIVE_SKUS: { unit: 'SKUS', better: 'UP' },
  AVG_DISPATCH_HOURS: { unit: 'HOURS', better: 'DOWN' },
} as const;
export type BusinessMetric = keyof typeof BUSINESS_METRICS;
export const BUSINESS_METRIC_CODES = Object.keys(BUSINESS_METRICS) as BusinessMetric[];

export interface BusinessGoalDto {
  id: string;
  reference: string;
  name: string;
  metric: BusinessMetric;
  unit: (typeof BUSINESS_METRICS)[BusinessMetric]['unit'];
  better: 'UP' | 'DOWN';
  target: string;
  /** Live value for the goal's window (frozen once closed). Null when there is nothing to measure yet. */
  actual: string | null;
  /** 0–100+ progress toward the target. For "DOWN" metrics (lower is better) it is target / actual, capped at 100. */
  progress: number | null;
  /** Share of the window already gone, 0–100. */
  elapsed: number;
  state: 'ACHIEVED' | 'ON_TRACK' | 'AT_RISK' | 'BEHIND' | 'CLOSED';
  startDate: string;
  deadline: string;
  status: 'ACTIVE' | 'COMPLETED' | 'NOT_COMPLETED' | 'WITHDRAWN';
  notes: string | null;
  createdBy: string | null;
  closedAt: string | null;
}

/* ---------------- Decision board ---------------- */

export interface DecisionQueueItemDto extends DecisionItemDto {
  /** Owning area shown in the queue. */
  module: 'CONTENT' | 'STOCK' | 'FINANCE' | 'ORDERS' | 'SERVICE';
  /** Hours since it was submitted. */
  ageHours: number;
  /** HIGH/CRITICAL, or waiting longer than 24 hours. */
  urgent: boolean;
}

export interface DecisionHistoryDto {
  id: string;
  at: string;
  action: string;
  entityType: string;
  entityId: string;
  reason: string | null;
}

export interface DecisionBoardDto {
  items: DecisionQueueItemDto[];
  awaiting: number;
  urgent: number;
  returned: number;
  decidedToday: number;
  history: DecisionHistoryDto[];
}
