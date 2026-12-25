'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, apiFetch } from '@/lib/api';
import { createClient } from '@/lib/supabase';
import { qcApi, type QcBoardDto, type StaffGoalsResponseDto } from '@/lib/warehouse-api';

const QC_READ_NOTIFS_KEY = 'bossone_qc_read_notifs_v1';

interface NavItem {
  label: string;
  href: string;
  icon: string;
  countKey?: 'pending' | 'reinspections' | 'handover' | 'returns' | 'quarantine' | 'goals';
  tone?: 'red';
  group?: string;
}

interface QcNotificationItem {
  id: string;
  title: string;
  desc: string;
  tone: 'critical' | 'warning' | 'info';
  href: string;
  unread: boolean;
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
  { label: 'My Assigned Goals', href: '/qc/goals', icon: '◎', countKey: 'goals', group: 'GOALS & PERFORMANCE' },
];

export function QcShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [isHovered, setIsHovered] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showAccount, setShowAccount] = useState(false);
  const [readIds, setReadIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(QC_READ_NOTIFS_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [board, setBoard] = useState<QcBoardDto | null>(null);
  const [goalsData, setGoalsData] = useState<StaffGoalsResponseDto | null>(null);
  const [profile, setProfile] = useState({ name: 'Quality Controller', email: 'qc@bossone.test', initials: 'QC' });

  const notifRef = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);

  const expanded = isPinned || isHovered;
  const stats = board?.stats ?? null;

  const persistReadIds = useCallback((updater: (prev: string[]) => string[]) => {
    setReadIds((prev) => {
      const next = Array.from(new Set(updater(prev)));
      try {
        window.localStorage.setItem(QC_READ_NOTIFS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, []);

  const refreshBoard = useCallback(() => {
    void qcApi
      .board()
      .then((b) => setBoard(b))
      .catch(() => {});
    void qcApi
      .myGoals()
      .then((g) => setGoalsData(g))
      .catch(() => {});
  }, []);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setShowNotifications(false);
      }
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) {
        setShowAccount(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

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
      .catch((err) => {
        if (err instanceof ApiError && err.status === 401) {
          router.replace(`/login?next=${encodeURIComponent(pathname)}`);
        }
      });

    refreshBoard();
  }, [pathname, refreshBoard]);

  // Refresh live sidebar counts & notifications immediately after Pass/Fail/Quarantine/Return actions
  useEffect(() => {
    const onUpdated = () => refreshBoard();
    window.addEventListener('qc-board-updated', onUpdated);
    return () => window.removeEventListener('qc-board-updated', onUpdated);
  }, [refreshBoard]);

  // Automatically mark order-specific or goal notifications as read when the inspector opens them
  useEffect(() => {
    const match = /^\/qc\/inspections\/([0-9a-fA-F-]{36})/.exec(pathname);
    if (match) {
      const oid = match[1];
      persistReadIds((prev) => [...prev, `pend-${oid}`, `re-${oid}-ready`, `re-${oid}-wait`]);
    }
    if (pathname === '/qc/goals' && goalsData) {
      const goalIds = goalsData.items
        .filter((g) => g.status === 'ACTIVE' || g.status === 'OVERDUE')
        .map((g) => `goal-${g.id}-${g.revisions.length}`);
      if (goalIds.length > 0) persistReadIds((prev) => [...prev, ...goalIds]);
    }
  }, [pathname, goalsData, persistReadIds]);

  const notifications = useMemo<QcNotificationItem[]>(() => {
    const items: QcNotificationItem[] = [];
    for (const g of (goalsData?.items ?? []).filter((x) => x.status === 'ACTIVE' || x.status === 'OVERDUE')) {
      const id = `goal-${g.id}-${g.revisions.length}`;
      items.push({
        id,
        title: `Goal Assigned by ${g.assignedBy}: ${g.name}`,
        desc: `${g.reference} · Progress ${g.current}/${g.target} (${g.progressPercent}%) · Due ${new Date(g.deadline).toLocaleDateString()}`,
        tone: g.status === 'OVERDUE' ? 'critical' : 'info',
        href: '/qc/goals',
        unread: !readIds.includes(id),
      });
    }
    if (!board) return items;
    for (const ord of board.pending.filter((o) => o.packed)) {
      const id = `pend-${ord.orderId}`;
      items.push({
        id,
        title: `Packed Order Ready: ${ord.orderNumber}`,
        desc: `${ord.customer} · ${ord.cartons} ctn (${ord.sealId ?? 'Sealed'}) awaiting QC inspection.`,
        tone: 'info',
        href: `/qc/inspections/${ord.orderId}`,
        unread: !readIds.includes(id),
      });
    }
    for (const re of board.reinspections) {
      const id = `re-${re.orderId}-${re.packed ? 'ready' : 'wait'}`;
      items.push({
        id,
        title: re.awaitingStockRework
          ? `Rework Pending: ${re.orderNumber}`
          : `Re-packed for Reinspection: ${re.orderNumber}`,
        desc: re.awaitingStockRework
          ? `${re.customer} — awaiting Stock Manager re-packing.`
          : `${re.customer} — Stock Manager re-sealed cartons; ready for QC reinspection.`,
        tone: 'critical',
        href: '/qc/reinspections',
        unread: !readIds.includes(id),
      });
    }
    if (board.stats.returnsAwaitingQc > 0) {
      const id = `ret-${board.stats.returnsAwaitingQc}`;
      items.push({
        id,
        title: `${board.stats.returnsAwaitingQc} Customer Return(s) Awaiting QC`,
        desc: 'Received at Colombo DC dock awaiting physical condition verification.',
        tone: 'info',
        href: '/qc/returns',
        unread: !readIds.includes(id),
      });
    }
    for (const lot of board.quarantineLots) {
      const id = `quar-${lot.variantId}-${lot.quarantinedQty}`;
      items.push({
        id,
        title: `Quarantine Hold: ${lot.sku} (${lot.quarantinedQty} units)`,
        desc: `${lot.productName} — ${lot.holdReason}`,
        tone: 'warning',
        href: '/qc/quarantine',
        unread: !readIds.includes(id),
      });
    }
    return items;
  }, [board, goalsData, readIds]);

  const unreadCount = notifications.filter((n) => n.unread).length;

  const markAllRead = () => {
    persistReadIds((prev) => [...prev, ...notifications.map((n) => n.id)]);
  };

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
    if (!key) return undefined;
    if (key === 'goals') return goalsData ? goalsData.summary.active + goalsData.summary.overdue : undefined;
    if (!stats) return undefined;
    if (key === 'pending') return stats.pendingCount;
    if (key === 'reinspections') return stats.reinspectionCount;
    if (key === 'handover') return stats.handoverReadyCount;
    if (key === 'returns') return stats.returnsAwaitingQc;
    if (key === 'quarantine') return stats?.quarantineLotsCount;
    if (key === 'goals') return goalsData ? goalsData.summary.active + goalsData.summary.overdue : undefined;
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
      <div className="qc-sidebar-rail" style={{ width: isPinned ? 236 : 64 }}>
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
                      {expanded && count !== undefined && count > 0 && (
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
                <i /> Station Telemetry Online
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

          {/* Notification Bell Icon (matching Stock Manager Topbar) */}
          <div ref={notifRef} style={{ position: 'relative' }}>
            <button
              type="button"
              onClick={() => setShowNotifications((v) => !v)}
              aria-label="QC Notifications"
              style={{
                width: 38,
                height: 38,
                borderRadius: 8,
                border: '1px solid var(--qc-border)',
                background: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                position: 'relative',
                color: '#1e293b',
              }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
              {unreadCount > 0 && (
                <span
                  style={{
                    position: 'absolute',
                    top: -4,
                    right: -4,
                    minWidth: 18,
                    height: 18,
                    padding: '0 4px',
                    borderRadius: 99,
                    background: '#dc2626',
                    color: '#fff',
                    fontSize: 10.5,
                    fontWeight: 800,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {unreadCount}
                </span>
              )}
            </button>

            {showNotifications && (
              <div
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 6px)',
                  right: 0,
                  width: 340,
                  background: '#fff',
                  border: '1px solid var(--qc-border)',
                  borderRadius: 10,
                  boxShadow: '0 12px 32px rgba(12,29,58,0.16)',
                  zIndex: 100,
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    padding: '10px 14px',
                    borderBottom: '1px solid var(--qc-border)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <strong style={{ fontSize: 12.5 }}>
                    Notifications {unreadCount > 0 ? `(${unreadCount} unread)` : ''}
                  </strong>
                  {unreadCount > 0 ? (
                    <button
                      type="button"
                      onClick={markAllRead}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--qc-blue)',
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Mark all read
                    </button>
                  ) : (
                    <span style={{ fontSize: 11, color: 'var(--qc-muted)' }}>All read</span>
                  )}
                </div>

                <div style={{ maxHeight: 320, overflowY: 'auto' }}>
                  {notifications.length === 0 ? (
                    <div style={{ padding: 18, textAlign: 'center', color: 'var(--qc-muted)', fontSize: 12 }}>
                      No active QC alerts right now.
                    </div>
                  ) : (
                    notifications.map((n) => (
                      <div
                        key={n.id}
                        onClick={() => {
                          persistReadIds((prev) => [...prev, n.id]);
                          setShowNotifications(false);
                          router.push(n.href);
                        }}
                        style={{
                          padding: '9px 13px',
                          borderBottom: '1px solid #eef2f8',
                          cursor: 'pointer',
                          background: n.unread ? '#f4f7ff' : '#fff',
                          opacity: n.unread ? 1 : 0.72,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                          <span
                            style={{
                              width: 7,
                              height: 7,
                              borderRadius: '50%',
                              background: !n.unread
                                ? '#cbd5e1'
                                : n.tone === 'critical'
                                  ? '#dc2626'
                                  : n.tone === 'warning'
                                    ? '#d97706'
                                    : '#2563eb',
                              flexShrink: 0,
                            }}
                          />
                          <strong style={{ fontSize: 12, fontWeight: n.unread ? 700 : 600, color: '#0f172a', flex: 1 }}>
                            {n.title}
                          </strong>
                          {!n.unread && (
                            <span style={{ fontSize: 10, color: '#94a3b8', fontWeight: 600 }}>Read</span>
                          )}
                        </div>
                        <div style={{ fontSize: 11.5, color: '#475569', paddingLeft: 13, lineHeight: 1.4 }}>{n.desc}</div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <div ref={accountRef} style={{ position: 'relative' }}>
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
              <div className="qc-popover qc-account-popover" style={{ right: 0 }}>
                <div className="qc-account-summary">
                  <strong>{profile.name}</strong>
                  <span>{profile.email}</span>
                  <span className="qc-account-role">QUALITY_CONTROLLER</span>
                </div>
                <Link
                  href="/"
                  onClick={() => setShowAccount(false)}
                  style={{
                    display: 'block',
                    marginTop: 10,
                    paddingBottom: 10,
                    borderBottom: '1px solid var(--qc-border)',
                    color: 'var(--qc-blue)',
                    fontWeight: 700,
                    textDecoration: 'none',
                    fontSize: 12.5,
                  }}
                >
                  ← View Customer Storefront
                </Link>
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
                    fontSize: 13,
                  }}
                >
                  Sign Out
                </button>
              </div>
            )}
          </div>
        </header>
        <main className="qc-main-content">{children}</main>
      </div>
    </div>
  );
}
