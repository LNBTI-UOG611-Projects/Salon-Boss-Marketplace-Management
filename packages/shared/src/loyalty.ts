/**
 * My Loyalty & Rewards (H18 in the production brief).
 *
 * - Six agreed levels, reached by LOYALTY POINTS (not by purchase value).
 * - The earning rule, the points needed for each level and any level discount are business settings
 *   (system_settings key "loyalty.config"). Nothing is invented here: until a value is set, the
 *   website shows "Not configured" and no points or discounts are applied.
 * - Points are written to a ledger by the server only, when an order is delivered AND paid.
 *   A configured level discount applies only to new orders placed after the level is reached.
 */
export const LOYALTY_LEVEL_CODES = ['RISING', 'BLOOMING', 'SIGNATURE', 'PRESTIGE', 'ROYAL', 'LEGENDARY'] as const;
export type LoyaltyCode = (typeof LOYALTY_LEVEL_CODES)[number];

export const LOYALTY_ICONS: Record<LoyaltyCode, string> = {
  RISING: 'content_cut',
  BLOOMING: 'spa',
  SIGNATURE: 'brush',
  PRESTIGE: 'waves',
  ROYAL: 'chair',
  LEGENDARY: 'storefront',
};

/** Benefit codes the website can label. Which level unlocks each one is configured, not fixed. */
export const LOYALTY_BENEFIT_CODES = ['PRIORITY_SUPPORT', 'PRIORITY_DISPATCH', 'ACCOUNT_MANAGER', 'MASTERCLASS'] as const;
export type LoyaltyBenefitCode = (typeof LOYALTY_BENEFIT_CODES)[number];

export const LOYALTY_BENEFIT_ICONS: Record<LoyaltyBenefitCode, string> = {
  PRIORITY_SUPPORT: 'support_agent',
  PRIORITY_DISPATCH: 'local_shipping',
  ACCOUNT_MANAGER: 'badge',
  MASTERCLASS: 'workspace_premium',
};

export interface LoyaltyLevelConfig {
  code: LoyaltyCode;
  /** Points needed to reach the level. Null = not configured. RISING is normally 0. */
  minPoints: number | null;
  /** Discount on new orders at this level, in percent of the products subtotal. Null = none. */
  discountPercent: number | null;
  benefits: LoyaltyBenefitCode[];
}

export interface LoyaltyConfig {
  /** Points earned for every LKR 1 of a delivered, paid order's products subtotal (e.g. 0.01 = 1 point per LKR 100). Null = not configured. */
  pointsPerLkr: number | null;
  levels: LoyaltyLevelConfig[];
}

export const EMPTY_LOYALTY_CONFIG: LoyaltyConfig = {
  pointsPerLkr: null,
  levels: LOYALTY_LEVEL_CODES.map((code) => ({ code, minPoints: null, discountPercent: null, benefits: [] })),
};

export const LOYALTY_CONFIG_KEY = 'loyalty.config';

/** Reads the saved setting defensively; anything malformed counts as not configured. */
export function parseLoyaltyConfig(value: unknown): LoyaltyConfig {
  const v = (value && typeof value === 'object' ? value : {}) as Partial<LoyaltyConfig>;
  const rate = typeof v.pointsPerLkr === 'number' && Number.isFinite(v.pointsPerLkr) && v.pointsPerLkr > 0 ? v.pointsPerLkr : null;
  const saved = Array.isArray(v.levels) ? v.levels : [];
  const levels = LOYALTY_LEVEL_CODES.map((code) => {
    const l = saved.find((x) => x && (x as LoyaltyLevelConfig).code === code) as Partial<LoyaltyLevelConfig> | undefined;
    const min = typeof l?.minPoints === 'number' && Number.isInteger(l.minPoints) && l.minPoints >= 0 ? l.minPoints : null;
    const pct = typeof l?.discountPercent === 'number' && l.discountPercent > 0 && l.discountPercent <= 50 ? l.discountPercent : null;
    const benefits = (Array.isArray(l?.benefits) ? l.benefits : []).filter((b): b is LoyaltyBenefitCode =>
      (LOYALTY_BENEFIT_CODES as readonly string[]).includes(b as string),
    );
    return { code, minPoints: min, discountPercent: pct, benefits };
  });
  return { pointsPerLkr: rate, levels };
}

/** Problems with a config an admin wants to save (thresholds must rise level by level). */
export function loyaltyConfigProblem(c: LoyaltyConfig): string | null {
  let last = -1;
  for (const l of c.levels) {
    if (l.minPoints === null) continue;
    if (l.minPoints <= last) return `Points for ${l.code} must be higher than the level before`;
    last = l.minPoints;
  }
  return null;
}

/** Levels are usable only when the earning rule and every level threshold are set. */
export function loyaltyConfigured(c: LoyaltyConfig): boolean {
  return c.pointsPerLkr !== null && c.levels.every((l) => l.minPoints !== null);
}

/** Points for one qualifying order (whole points, rounded down). 0 when not configured. */
export function pointsFor(subtotal: number, c: LoyaltyConfig): number {
  if (c.pointsPerLkr === null || !(subtotal > 0)) return 0;
  return Math.floor(subtotal * c.pointsPerLkr + 1e-9);
}

export interface LevelProgress {
  index: number;
  level: LoyaltyLevelConfig;
  next: LoyaltyLevelConfig | null;
  /** 0-100 towards the next level. */
  progress: number;
  remaining: number;
}

/** The level for a points balance. Null when levels are not configured. */
export function levelForPoints(points: number, c: LoyaltyConfig): LevelProgress | null {
  if (!loyaltyConfigured(c)) return null;
  let index = 0;
  for (let i = 0; i < c.levels.length; i++) if (points >= (c.levels[i].minPoints as number)) index = i;
  const level = c.levels[index];
  const next = c.levels[index + 1] ?? null;
  if (!next) return { index, level, next, progress: 100, remaining: 0 };
  const from = level.minPoints as number;
  const to = next.minPoints as number;
  const progress = Math.max(0, Math.min(100, Math.floor(((points - from) / (to - from)) * 100)));
  return { index, level, next, progress, remaining: Math.max(0, to - points) };
}

export const LOYALTY_ENTRY_KINDS = ['EARNED', 'REVERSED', 'ADJUSTED'] as const;
export type LoyaltyEntryKind = (typeof LOYALTY_ENTRY_KINDS)[number];

export interface LoyaltyActivityDto {
  id: string;
  date: string;
  kind: LoyaltyEntryKind;
  points: number;
  orderId: string | null;
  orderNumber: string | null;
  note: string | null;
}

export interface LoyaltyLevelDto extends LoyaltyLevelConfig {
  icon: string;
  reached: boolean;
}

export interface LoyaltyDto {
  /** False until the business sets the earning rule and all level thresholds. */
  configured: boolean;
  memberSince: string;
  points: number;
  /** Delivered and paid orders. */
  qualifyingOrders: number;
  pointsPerLkr: number | null;
  level: LoyaltyCode | null;
  next: LoyaltyCode | null;
  progress: number;
  remaining: number | null;
  /** Discount applied to new orders right now (null = none). */
  discountPercent: number | null;
  levels: LoyaltyLevelDto[];
  activity: LoyaltyActivityDto[];
}
