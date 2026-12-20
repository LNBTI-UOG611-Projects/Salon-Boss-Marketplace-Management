'use client';

import { usePathname } from 'next/navigation';

/** Staff workspaces with their own frame (sidebar and top bar) instead of the storefront's. */
export const OWN_FRAME_AREAS = ['/owner', '/qc', '/stock', '/accountant', '/service', '/workspace'];

/** Typography follows the supplied exports for each workspace. */
export function WorkspaceTypography({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const area = OWN_FRAME_AREAS.find((p) => pathname === p || pathname.startsWith(`${p}/`));
  const style = !area ? 'reference-customer-type' : ['/qc', '/stock', '/service', '/workspace'].includes(area) ? 'reference-operations-type' : '';
  return <div className={`contents font-sans ${style}`}>{children}</div>;
}

/**
 * Renders storefront chrome (header, footer, cart drawer, compare tray, phone tab bar) everywhere
 * except in staff workspaces that bring their own frame.
 */
export function CustomerOnly({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (OWN_FRAME_AREAS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return null;
  return <>{children}</>;
}
