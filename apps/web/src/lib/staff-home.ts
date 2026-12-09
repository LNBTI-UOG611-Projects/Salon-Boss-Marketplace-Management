import type { MeDto } from '@bossone/shared';

/**
 * Where a staff account works on the web.
 *
 * One place decides this, because the answer is needed by the login redirect,
 * the site header's nav, the workspace gates, the customer gate and the
 * registration flow — those five drifting apart is what left the legacy
 * `/workspace` fallback reachable.
 *
 * Detection is by permission rather than by role name, matching how the
 * workspace shells themselves gate (`WorkspaceConfig.permission`). The Owner is
 * checked first: an Owner/Admin holds many permissions and must land in the
 * Owner workspace, not in whichever other one happens to match.
 *
 * `/no-access` is not an error. A Deliverer is a valid staff account with no web
 * workspace at all — their work is the mobile Deliverer app — so they are told
 * that rather than being dropped into someone else's dashboard.
 */
export type StaffHome = '/owner' | '/stock' | '/qc' | '/accountant' | '/service' | '/no-access';

export function staffHome(permissions: readonly string[]): StaffHome {
  const has = (p: string) => permissions.includes(p);
  if (has('owner.oversight')) return '/owner';
  if (has('stock.count')) return '/stock';
  if (has('qc.inspect')) return '/qc';
  if (has('finance.close')) return '/accountant';
  if (has('support.handle') && has('content.submit')) return '/service';
  return '/no-access';
}

export const staffHomeFor = (me: Pick<MeDto, 'permissions'>): StaffHome =>
  staffHome(me.permissions);

/** True when this account has a web workspace of its own. */
export const hasWebWorkspace = (permissions: readonly string[]): boolean =>
  staffHome(permissions) !== '/no-access';
