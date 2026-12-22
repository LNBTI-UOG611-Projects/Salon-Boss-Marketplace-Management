'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { createClient } from '@/lib/supabase';
import { qcApi, type QcBoardDto } from '@/lib/warehouse-api';

interface NavItem {
  label: string;
  href: string;
  icon: string;
  countKey?: 'pending' | 'reinspections' | 'handover' | 'returns' | 'quarantine';
  tone?: 'red';
  group?: string;
}

const navigation: NavItem[] = [
  { label: 'Dashboard', href: '/qc', icon: '▦' },
  { label: 'Order Inspections', href: '/qc/inspections', icon: '□', countKey: 'pending' },
  { label: 'Reinspections', href: '/qc/reinspections', icon: '↻', countKey: 'reinspections', tone: 'red' },
  { label: 'Passed & Handover', href: '/qc/handover', icon: '✓', countKey: 'handover' },
  { label: 'Return Inspections', href: '/qc/returns', icon: '↩', countKey: 'returns' },
  { label: 'Quarantine Lots', href: '/qc/quarantine', icon: '⚑', countKey: 'quarantine', tone: 'red' },
  { label: 'QC Reports', href: '/qc/reports', icon: '▥', group: 'COMPLIANCE & AUDITS' },
  { label: 'Activity History', href: '/qc/activity', icon: '◷' },
  { label: 'My Assigned Goals', href: '/qc/goals', icon: '◎', group: 'GOALS & PERFORMANCE' },
  { label: 'Goal History', href: '/qc/goals/history', icon: '▤' },
];

export function QcShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [isHovered, setIsHovered] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [showAccount, setShowAccount] = useState(false);
  const [stats, setStats] = useState<QcBoardDto['stats'] | null>(null);
  const [profile, setProfile] = useState({ name: 'Quality Controller', email: 'qc@bossone.test', initials: 'QC' });

  const expanded = isPinned || isHovered;

  useEffect(() => {
    void apiFetch<{ fullName?: string | null; email?: string | null }>('/me')
      .then((me) => {
        const name = me.fullName?.trim() || me.email || 'Quality Controller';
        const initials =
          name
            .split(/\s+/)
            .slice(0, 2)
            .map((w) => w[0]?.toUpperCase() ?? '')
            .join('') || 'QC';
        setProfile({ name, email: me.email ?? '', initials });
      })
      .catch(() => {});

    void qcApi
      .board()
      .then((b) => setStats(b.stats))
      .catch(() => {});
  }, [pathname]);

  const sections = useMemo(() => {
    const result: { title: string; items: NavItem[] }[] = [];
    let current = { title: 'SHIFT BAY OPERATIONS', items: [] as NavItem[] };
    for (const item of navigation) {
      if (item.group) {
        result.push(current);
        current = { title: item.group, items: [] };
      }
      current.items.push(item);
    }
    result.push(current);
    return result.filter((s) => s.items.length > 0);
  }, []);

  const badgeCount = (key?: NavItem['countKey']): number | undefined => {
    if (!stats || !key) return undefined;
    if (key === 'pending') return stats.pendingCount;
    if (key === 'reinspections') return stats.reinspectionCount;
    if (key === 'handover') return stats.handoverReadyCount;
    if (key === 'returns') return stats.returnsAwaitingQc;
    if (key === 'quarantine') return stats.quarantineLotsCount;
    return undefined;
  };

  const handleSignOut = async () => {
    try {
      await createClient().auth.signOut();
    } catch {
      // ignore
    }
    router.push('/login');
  };

  return (
    <div className="qc-app">
      {/* 64px hover-expanding icon rail matching Stock Manager sidebar */}
      <div className="qc-sidebar-rail" style={{ width: isPinned ? 232 : 64 }}>
        <aside
          className={`qc-sidebar${expanded ? ' is-expanded' : ''}`}
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
        >
          <div className="qc-brand">
            <Link href="/qc" className="qc-brand-link" aria-label="BOSSONE Quality Control home">
              <span className="qc-brand-mark">✳</span>
              {expanded && (
                <span>
                  <strong>BOSSONE.LK</strong>
                  <small>QUALITY CONTROL</small>
                </span>
              )}
            </Link>
            {expanded && (
              <button
                type="button"
                className="qc-pin-btn"
                onClick={() => setIsPinned((p) => !p)}
                title={isPinned ? 'Unpin sidebar' : 'Pin sidebar open'}
              >
                {isPinned ? '⇤' : '⇥'}
              </button>
            )}
          </div>

          <div className="qc-side-nav">
            {sections.map((section) => (
              <div className="qc-nav-section" key={section.title}>
                {expanded && <div className="qc-nav-heading">{section.title}</div>}
                {section.items.map((item) => {
                  const active =
                    item.href === '/qc'
                      ? pathname === '/qc'
                      : item.href === '/qc/goals' && pathname.startsWith('/qc/goals/history')
                        ? false
                        : pathname === item.href || pathname.startsWith(`${item.href}/`);
                  const count = badgeCount(item.countKey);
                  return (
                    <Link
                      className={`qc-nav-item${active ? ' is-active' : ''}`}
                      href={item.href}
                      key={item.href}
                      title={!expanded ? item.label : undefined}
                    >
                      <span className="qc-nav-glyph" aria-hidden="true">
                        {item.icon}
                      </span>
                      {expanded && <span className="qc-nav-label">{item.label}</span>}
                      {expanded && count !== undefined && (
                        <span className={`qc-nav-count${item.tone === 'red' ? ' is-red' : ''}`}>{count}</span>
                      )}
                    </Link>
                  );
                })}
              </div>
            ))}
          </div>

          {expanded && (
            <div className="qc-sidebar-hub">
              <div className="qc-sidebar-hub-label">
                <i /> ACTIVE HUB
              </div>
              <strong>Colombo Central DC · QC Bay</strong>
              <small>
                <i /> PostgreSQL Live
              </small>
            </div>
          )}
        </aside>
      </div>

      <div className="qc-main-column">
        <header className="qc-topbar">
          <div className="qc-topbar-context">
            <span className="qc-dot" /> Colombo Central DC / QC Station
          </div>
          <div className="qc-order-count">
            <strong>{stats ? stats.pendingCount + stats.reinspectionCount : '—'}</strong>
            <small>Queue</small>
          </div>
          <label className="qc-global-search">
            <span>⌕</span>
            <input
              aria-label="Search orders or returns"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search order #, return #..."
            />
          </label>
          <div style={{ flex: 1 }} />
          <button
            type="button"
            className="qc-account-button"
            onClick={() => setShowAccount((value) => !value)}
            aria-label="Account menu"
          >
            <span className="qc-avatar qc-avatar-small">{profile.initials}</span>
            <span className="qc-account-meta">
              <strong>{profile.name}</strong>
              <small>Quality Controller</small>
            </span>
            <span className="qc-account-chevron">⌄</span>
          </button>
          {showAccount && (
            <div className="qc-popover qc-account-popover">
              <div className="qc-account-summary">
                <strong>{profile.name}</strong>
                <span>{profile.email}</span>
                <span className="qc-account-role">QUALITY_CONTROLLER</span>
              </div>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                style={{
                  marginTop: 10,
                  background: 'transparent',
                  border: 'none',
                  color: '#dc2626',
                  fontWeight: 700,
                  cursor: 'pointer',
                  padding: 0,
                }}
              >
                Sign Out
              </button>
            </div>
          )}
        </header>
        <main className="qc-main-content">{children}</main>
      </div>
    </div>
  );
}
