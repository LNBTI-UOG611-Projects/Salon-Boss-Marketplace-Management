import type { OwnerKey } from './i18n';

export interface OwnerNavItem {
  href: string;
  label: OwnerKey;
  icon: string;
}

export interface OwnerNavGroup {
  label: OwnerKey;
  items: OwnerNavItem[];
}

/** Every staff workspace uses the same menu shape. */
export type NavItem = OwnerNavItem;
export type NavGroup = OwnerNavGroup;

/** The Owner workspace menu, grouped like the design's sidebar. */
export const OWNER_NAV: OwnerNavGroup[] = [
  {
    label: 'nav.overview',
    items: [
      { href: '/owner', label: 'nav.dashboard', icon: 'dashboard' },
      { href: '/owner/decisions', label: 'nav.decisions', icon: 'fact_check' },
    ],
  },
  {
    label: 'nav.people',
    items: [
      { href: '/owner/staff', label: 'nav.staff', icon: 'badge' },
      { href: '/owner/roles', label: 'nav.roles', icon: 'shield_person' },
      { href: '/owner/customers', label: 'nav.customers', icon: 'storefront' },
    ],
  },
  {
    label: 'nav.operations',
    items: [
      { href: '/owner/catalogue', label: 'nav.catalogue', icon: 'sell' },
      { href: '/owner/inventory', label: 'nav.inventory', icon: 'warehouse' },
      { href: '/owner/stock-ops', label: 'nav.stockOps', icon: 'inventory' },
      { href: '/owner/stock-counts', label: 'nav.stockCounts', icon: 'fact_check' },
      { href: '/owner/stock-exceptions', label: 'nav.stockExceptions', icon: 'warning' },
      { href: '/owner/returns', label: 'nav.returns', icon: 'assignment_return' },
      { href: '/owner/orders', label: 'nav.orders', icon: 'receipt_long' },
      { href: '/owner/communications', label: 'nav.communications', icon: 'forum' },
      { href: '/owner/preparation', label: 'nav.preparation', icon: 'checklist' },
      { href: '/owner/deliverers', label: 'nav.deliverers', icon: 'local_shipping' },
    ],
  },
  {
    label: 'nav.growth',
    items: [
      { href: '/owner/loyalty', label: 'nav.loyalty', icon: 'auto_awesome' },
      { href: '/owner/intelligence', label: 'nav.intelligence', icon: 'insights' },
      { href: '/owner/operations', label: 'nav.operationsFinance', icon: 'trending_up' },
      { href: '/owner/goals', label: 'nav.goals', icon: 'flag' },
    ],
  },
  {
    label: 'nav.governance',
    items: [
      { href: '/owner/risks', label: 'nav.risks', icon: 'shield' },
      { href: '/owner/documents', label: 'nav.documents', icon: 'description' },
      { href: '/owner/closing', label: 'nav.closing', icon: 'account_balance' },
      { href: '/owner/expenses', label: 'nav.expenses', icon: 'request_quote' },
      { href: '/owner/audit', label: 'nav.audit', icon: 'history' },
      { href: '/owner/general-settings', label: 'nav.generalSettings', icon: 'settings' },
      { href: '/owner/settings', label: 'nav.settings', icon: 'shield_lock' },
      { href: '/owner/health', label: 'nav.health', icon: 'vital_signs' },
      { href: '/owner/content', label: 'nav.content', icon: 'image' },
    ],
  },
];

/** The Stock Manager workspace menu, grouped like the design's sidebar. */
export const STOCK_NAV: NavGroup[] = [
  {
    label: 'nav.operations',
    items: [
      { href: '/stock', label: 'nav.stockHome', icon: 'dashboard' },
      { href: '/stock/inventory', label: 'nav.stockInventory', icon: 'warehouse' },
      { href: '/stock/receiving', label: 'nav.stockReceiving', icon: 'local_shipping' },
      { href: '/stock/collection', label: 'nav.stockCollection', icon: 'inventory' },
      { href: '/stock/preparation', label: 'nav.stockPreparation', icon: 'inventory_2' },
      { href: '/stock/returns', label: 'nav.stockReturns', icon: 'assignment_return' },
      { href: '/stock/counts', label: 'nav.stockCounting', icon: 'checklist' },
      { href: '/stock/exceptions', label: 'nav.stockIssues', icon: 'warning' },
    ],
  },
  {
    label: 'nav.reports',
    items: [
      { href: '/stock/reports', label: 'nav.stockReports', icon: 'insights' },
      { href: '/stock/activity', label: 'nav.stockActivity', icon: 'history' },
      { href: '/stock/goals', label: 'nav.stockGoals', icon: 'flag' },
      { href: '/stock/goals/history', label: 'nav.stockGoalHistory', icon: 'military_tech' },
    ],
  },
];

export const QC_NAV: NavGroup[] = [
  {
    label: 'nav.operations',
    items: [
      { href: '/qc', label: 'nav.qcDashboard', icon: 'dashboard' },
      { href: '/qc/inspections', label: 'nav.qcQueue', icon: 'fact_check' },
      { href: '/qc/failed', label: 'nav.qcFailed', icon: 'replay' },
      { href: '/qc/passed', label: 'nav.qcPassed', icon: 'verified' },
      { href: '/qc/returns', label: 'nav.qcReturns', icon: 'assignment_return' },
    ],
  },
  {
    label: 'nav.reports',
    items: [
      { href: '/qc/reports', label: 'nav.qcReports', icon: 'insights' },
      { href: '/qc/activity', label: 'nav.qcActivity', icon: 'history' },
      { href: '/qc/goals', label: 'nav.qcGoals', icon: 'flag' },
      { href: '/qc/goals/history', label: 'nav.qcGoalHistory', icon: 'military_tech' },
    ],
  },
];

/**
 * The menu item for a path. A workspace home only matches exactly, so "/stock/inventory" never
 * lights up the dashboard as well; and where one item's address sits under another's
 * ("/stock/goals/history" under "/stock/goals"), the longer match wins, so a page never
 * highlights its parent instead of itself.
 */
export function activeItem(pathname: string, nav: NavGroup[] = OWNER_NAV): NavItem | undefined {
  const homes = new Set(['/owner', '/stock', '/qc']);
  return nav
    .flatMap((g) => g.items)
    .filter((i) => (homes.has(i.href) ? pathname === i.href : pathname === i.href || pathname.startsWith(`${i.href}/`)))
    .sort((a, b) => b.href.length - a.href.length)[0];
}
