'use client';

import { usePathname } from 'next/navigation';
import { useT } from '@/i18n/provider';

/**
 * Keyboard skip link — the first focusable thing on every page.
 *
 * Hidden until focused (not `display: none`, which would take it out of the
 * tab order and defeat the point). A keyboard or screen-reader user presses Tab
 * once and jumps past the header, the rail and the tab bar straight to content.
 *
 * Staff workspaces put their scrolling content in `#owner-main`, inside the
 * root region, so sending those pages to `#main` would still leave the whole
 * top bar to tab through. The target follows the route for that reason.
 */
const STAFF = ['/owner', '/accountant', '/service', '/stock', '/qc'];

export function SkipLink() {
  const { t } = useT();
  const pathname = usePathname() ?? '/';
  const target = STAFF.some((p) => pathname === p || pathname.startsWith(`${p}/`))
    ? '#owner-main'
    : '#main';
  return (
    <a className="skip-link" href={target}>
      {t('a11y.skipToContent')}
    </a>
  );
}
