'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useMemo, useState } from 'react';

const navigation = [
  { label: 'Dashboard', href: '/qc', icon: '▦' },
  { label: 'Order Inspections', href: '/qc/inspections', icon: '□', count: 14 },
  { label: 'Reinspections', href: '/qc/reinspections', icon: '↻', count: 3, tone: 'red' },
  { label: 'Passed & Handover', href: '/qc/handover', icon: '✓', count: 42 },
  { label: 'Return Inspections', href: '/qc/returns', icon: '↩', count: 5 },
  { label: 'QC Reports', href: '/qc/reports', icon: '▥', group: 'COMPLIANCE & AUDITS' },
  { label: 'Activity History', href: '/qc/activity', icon: '◷' },
  { label: 'My Assigned Goals', href: '/qc/goals', icon: '◎', group: 'GOALS & PERFORMANCE' },
  { label: 'Goal History & Performance', href: '/qc/goals/history', icon: '▤' },
];

function NavGlyph({ children }: { children: React.ReactNode }) {
  return <span className="qc-nav-glyph" aria-hidden="true">{children}</span>;
}

export function QcShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [search, setSearch] = useState('');
  const [showNotifications, setShowNotifications] = useState(false);
  const [showAccount, setShowAccount] = useState(false);
  const sections = useMemo(() => {
    const result: { title: string; items: typeof navigation }[] = [];
    let current = { title: 'SHIFT BAY OPERATIONS', items: [] as typeof navigation };
    for (const item of navigation) {
      if (item.group) {
        result.push(current);
        current = { title: item.group, items: [] };
      }
      current.items.push(item);
    }
    result.push(current);
    return result.filter((section) => section.items.length > 0);
  }, []);

  return (
    <div className="qc-app">
      <aside className="qc-sidebar">
        <Link href="/qc" className="qc-brand" aria-label="BOSSONE Quality Control home">
          <span className="qc-brand-mark">✳</span>
          <span><strong>BOSSONE.LK</strong><small>QC OPERATIONS CONSOLE</small></span>
        </Link>
        <div className="qc-side-nav">
          {sections.map((section) => (
            <div className="qc-nav-section" key={section.title}>
              <div className="qc-nav-heading">{section.title}</div>
              {section.items.map((item) => {
                const active = item.href === '/qc'
                  ? pathname === '/qc'
                  : item.href === '/qc/goals' && pathname.startsWith('/qc/goals/history')
                    ? false
                    : pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link className={`qc-nav-item${active ? ' is-active' : ''}`} href={item.href} key={item.href}>
                    <NavGlyph>{item.icon}</NavGlyph>
                    <span className="qc-nav-label">{item.label}</span>
                    {item.count !== undefined && <span className={`qc-nav-count${item.tone === 'red' ? ' is-red' : ''}`}>{item.count}</span>}
                  </Link>
                );
              })}
            </div>
          ))}
        </div>
        <div className="qc-sidebar-hub">
          <div className="qc-sidebar-hub-label"><i /> ACTIVE HUB</div>
          <strong>Wholesale Fulfillment · Station B4</strong>
          <small><i /> Station telemetry online <span>99.98%</span></small>
        </div>
      </aside>

      <div className="qc-main-column">
        <header className="qc-topbar">
          <div className="qc-topbar-context"><span className="qc-dot" /> Wholesale Fulfillment / Station B4</div>
          <div className="qc-topbar-shift"><strong>Shift: Morning</strong><small>06:00 - 14:30</small></div>
          <div className="qc-order-count"><strong>28</strong><small>Active orders</small></div>
          <label className="qc-global-search"><span>⌕</span><input aria-label="Search orders, SKUs or batch IDs" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Scan SKU / Batch ID (Ctrl+K)" /><kbd>Ctrl K</kbd></label>
          <button className="qc-icon-button qc-notification-button" onClick={() => setShowNotifications((value) => !value)} aria-label="Notifications">♧<i>3</i></button>
          <button className="qc-account-button" onClick={() => setShowAccount((value) => !value)} aria-label="Account menu">
            <span className="qc-avatar qc-avatar-small">KN</span>
            <span className="qc-account-meta"><strong>Kasun N.</strong><small>Senior QC Inspector</small></span>
            <span className="qc-account-chevron">⌄</span>
          </button>
          {showNotifications && <div className="qc-popover qc-notifications"><strong>Notifications</strong><p>Order #ORD-84920 has waited over 45 minutes.</p><p>Return #RET-2041 is ready for intake inspection.</p></div>}
          {showAccount && <div className="qc-popover qc-account-popover">
            <div className="qc-account-summary"><strong>Kasun Nimesh</strong><span>EMP#QC-044</span><span className="qc-account-role">QUALITY_CONTROLLER</span></div>
            <Link href="/login">Sign Out</Link>
          </div>}
        </header>
        {search.trim() && <div className="qc-search-hint">Search is ready for order, SKU, or batch <strong>{search}</strong>. Use the page filters to narrow the sample queue.</div>}
        <main className="qc-main-content">{children}</main>
      </div>
    </div>
  );
}
