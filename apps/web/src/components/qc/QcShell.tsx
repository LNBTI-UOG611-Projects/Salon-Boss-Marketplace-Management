'use client';
/* eslint-disable @next/next/no-img-element */

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '@/components/icons';
import { LanguageSelector } from '@/components/language-selector';
import { Logo } from '@/components/logo';
import { ThemeToggle } from '@/components/theme';
import { ApiError, apiFetch } from '@/lib/api';
import { createClient } from '@/lib/supabase';
import { qcApi, type QcBoardDto, type StaffGoalsResponseDto } from '@/lib/warehouse-api';

const QC_READ_NOTIFS_KEY = 'bossone_qc_read_notifs_v1';
const QC_PIN_KEY = 'bossone-qc-rail-pinned';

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
  { label: 'Dashboard', href: '/qc', icon: 'dashboard' },
  { label: 'Order Inspections', href: '/qc/inspections', icon: 'fact_check', countKey: 'pending' },
  { label: 'Reinspections', href: '/qc/reinspections', icon: 'replay', countKey: 'reinspections', tone: 'red' },
  { label: 'Passed & Handover', href: '/qc/handover', icon: 'verified_user', countKey: 'handover' },
  { label: 'Return Inspections', href: '/qc/returns', icon: 'archive', countKey: 'returns' },
  { label: 'Quarantine Lots', href: '/qc/quarantine', icon: 'flag', countKey: 'quarantine', tone: 'red' },
  { label: 'QC Reports', href: '/qc/reports', icon: 'insights', group: 'Compliance & Audits' },
  { label: 'Activity History', href: '/qc/activity', icon: 'history' },
  { label: 'My Assigned Goals', href: '/qc/goals', icon: 'military_tech', countKey: 'goals', group: 'Goals & Performance' },
];

export function QcShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [isPinned, setIsPinned] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [suppressHover, setSuppressHover] = useState(false);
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
  const [profile, setProfile] = useState({
    name: 'Quality Controller',
    email: 'qc@bossone.test',
    firstName: 'QC',
  });

  const notifRef = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);

  const expanded = isPinned || (isHovered && !suppressHover);
  const stats = board?.stats ?? null;

  useEffect(() => {
    try {
      setIsPinned(window.localStorage.getItem(QC_PIN_KEY) === '1');
    } catch {
      // ignore
    }
  }, []);

  const togglePin = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    setIsPinned((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(QC_PIN_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      if (!next) {
        setIsHovered(false);
        setSuppressHover(true);
      } else {
        setSuppressHover(false);
      }
      return next;
    });
  };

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
        const firstName = name.split(/\s+/)[0] || 'QC';
        setProfile({ name, email: me.email ?? '', firstName });
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 401) {
          router.replace(`/login?next=${encodeURIComponent(pathname)}`);
        }
      });

    refreshBoard();
  }, [pathname, refreshBoard, router]);

  useEffect(() => {
    const onUpdated = () => refreshBoard();
    window.addEventListener('qc-board-updated', onUpdated);
    return () => window.removeEventListener('qc-board-updated', onUpdated);
  }, [refreshBoard]);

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
    let current = { title: 'Shift Bay Operations', items: [] as NavItem[] };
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

  const badgeCount = (key?: NavItem['countKey']): number => {
    if (!key) return 0;
    if (key === 'goals') return goalsData ? goalsData.summary.active + goalsData.summary.overdue : 0;
    if (!stats) return 0;
    if (key === 'pending') return stats.pendingCount;
    if (key === 'reinspections') return stats.reinspectionCount;
    if (key === 'handover') return stats.handoverReadyCount;
    if (key === 'returns') return stats.returnsAwaitingQc;
    if (key === 'quarantine') return stats.quarantineLotsCount;
    return 0;
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = search.trim();
    if (!q) return;
    if (/^(RMA|RET)/i.test(q)) {
      router.push('/qc/returns');
    } else if (/^BO-/i.test(q)) {
      const found =
        board?.pending.find((o) => o.orderNumber.toLowerCase().includes(q.toLowerCase())) ??
        board?.reinspections.find((o) => o.orderNumber.toLowerCase().includes(q.toLowerCase()));
      if (found) router.push(`/qc/inspections/${found.orderId}`);
      else router.push('/qc/inspections');
    } else {
      router.push('/qc/quarantine');
    }
  };

  const handleSignOut = async () => {
    try {
      await createClient().auth.signOut();
    } catch {
      // ignore
    }
    router.push('/login');
  };

  const initialChar = (profile.firstName || profile.name || 'Q').charAt(0).toUpperCase();

  return (
    <div className="owner-shell qc-app reference-operations-type">
      <div className="owner-backdrop" aria-hidden>
        <span />
        <span />
        <span />
        <i />
      </div>

      {/* Compact 64px -> 236px Glassmorphic Rail with Instant Unpin Collapse */}
      <div
        style={{
          width: isPinned ? 236 : 64,
          minWidth: isPinned ? 236 : 64,
          height: '100vh',
          position: 'relative',
          flexShrink: 0,
          zIndex: 45,
          transition: 'width 0.2s ease, min-width 0.2s ease',
        }}
      >
        <aside
          aria-label="Quality Control navigation"
          onMouseEnter={() => {
            if (!suppressHover) setIsHovered(true);
          }}
          onMouseMove={() => {
            if (!suppressHover && !isHovered) setIsHovered(true);
          }}
          onMouseLeave={() => {
            setIsHovered(false);
            setSuppressHover(false);
          }}
          className="owner-side flex flex-col"
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            height: '100vh',
            width: expanded ? 236 : 64,
            overflow: 'hidden',
            transition: 'width 0.2s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.2s ease',
            boxShadow: expanded && !isPinned ? '20px 0 44px -22px rgba(15, 33, 66, 0.42)' : undefined,
          }}
        >
          <div
            className="flex items-center border-b border-border/50"
            style={{
              minHeight: 52,
              padding: expanded ? '8px 12px' : '8px 0',
              justifyContent: expanded ? 'space-between' : 'center',
            }}
          >
            <Link href="/qc" className="flex min-w-0 items-center gap-2" aria-label="BOSSONE Quality Control home">
              {!expanded ? (
                <span className="owner-brand-mark !block !h-9 !w-9 !rounded-[10px] !p-1" aria-hidden>
                  <img src="/brand/logo-mark.png" alt="" className="h-full w-full rounded-[8px] object-contain dark:hidden" />
                  <img src="/brand/logo-mark-dark.png" alt="" className="hidden h-full w-full rounded-[8px] object-contain dark:block" />
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  <Logo className="h-7 w-auto" />
                  <span className="owner-chip !px-2 !py-0.5 !text-[9.5px]">QC</span>
                </span>
              )}
            </Link>
            {expanded && (
              <button
                type="button"
                onClick={togglePin}
                aria-pressed={isPinned}
                aria-label={isPinned ? 'Unpin sidebar' : 'Pin sidebar open'}
                title={isPinned ? 'Collapse to icon rail' : 'Pin sidebar open'}
                className={`hdr-btn flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                  isPinned ? 'bg-brand-blue-soft text-brand-blue' : 'text-on-surface-variant'
                }`}
              >
                <Icon name="push_pin" filled={isPinned} className={`!text-[15px] transition-transform ${isPinned ? 'rotate-45' : ''}`} />
              </button>
            )}
          </div>

          <nav className="owner-scroll flex-1 overflow-y-auto px-2 py-2">
            {sections.map((section) => (
              <div className="mb-2" key={section.title}>
                {expanded ? (
                  <p className="px-2.5 pb-1 pt-1.5 text-[9.5px] font-extrabold uppercase tracking-[0.12em] text-on-surface-variant/80">
                    {section.title}
                  </p>
                ) : (
                  <div className="mx-3 my-1.5 h-px bg-border/60" />
                )}
                <ul className="space-y-0.5">
                  {section.items.map((item) => {
                    const active =
                      item.href === '/qc'
                        ? pathname === '/qc'
                        : item.href === '/qc/goals' && pathname.startsWith('/qc/goals/history')
                          ? false
                          : pathname === item.href || pathname.startsWith(`${item.href}/`);
                    const count = badgeCount(item.countKey);
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          title={!expanded ? item.label : undefined}
                          aria-current={active ? 'page' : undefined}
                          className={`owner-nav-item !min-h-[35px] !rounded-[10px] !text-[12.5px] ${
                            expanded ? '!gap-2.5 !px-2.5' : '!justify-center !px-0'
                          } ${active ? 'is-on' : ''}`}
                        >
                          <span className="owner-nav-ic !ml-0 !h-7 !w-7 !rounded-[8px]">
                            <Icon name={item.icon} filled={active} className="!text-[16px]" />
                            {!expanded && count > 0 && <span className="owner-nav-dot !opacity-100" aria-hidden />}
                          </span>
                          {expanded && <span className="flex-1 truncate">{item.label}</span>}
                          {expanded && count > 0 && (
                            <span
                              className={`owner-count !h-[18px] !min-w-[18px] !px-1.5 !text-[10px] ${
                                item.tone === 'red' ? '!bg-error !text-white !bg-none' : ''
                              }`}
                            >
                              {count}
                            </span>
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>

          {expanded && (
            <div className="border-t border-border/50 p-2.5">
              <div className="owner-user-card flex items-center gap-2 rounded-xl p-2">
                <span className="owner-avatar !h-7 !w-7 !rounded-lg !text-[11px]">
                  <Icon name="verified_user" className="!text-[14px]" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[11.5px] font-bold text-on-surface">Colombo DC · QC Bay</p>
                  <p className="flex items-center gap-1.5 truncate text-[10px] font-medium text-on-surface-variant">
                    <span className="qc-live-dot" /> Inspection Online
                  </p>
                </div>
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Main Column */}
      <div className="qc-main-column">
        <header className="owner-top !min-h-[52px] !py-1.5 !px-4 !gap-2.5">
          <span className="owner-eyebrow hidden lg:inline-flex !py-1 !px-2.5 !text-[10.5px]">
            <span className="qc-live-dot" /> Colombo DC · QC Station
          </span>

          <div className="hidden md:flex items-center gap-1.5 rounded-lg bg-surface-container px-2.5 py-1 text-[11.5px]">
            <strong className="font-extrabold text-brand-blue">
              {stats ? stats.pendingCount + stats.reinspectionCount : '—'}
            </strong>
            <span className="text-on-surface-variant">Queue</span>
          </div>

          <form onSubmit={handleSearchSubmit} className="search-well flex h-[34px] min-w-[160px] flex-1 max-w-[270px] items-center gap-2 rounded-lg px-2.5">
            <Icon name="search" className="!text-[15px] text-on-surface-variant" />
            <input
              aria-label="Search orders or returns"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search order BO-#, return RMA-#..."
              className="min-w-0 flex-1 bg-transparent text-[12px] text-on-surface outline-none placeholder:text-on-surface-variant"
            />
          </form>

          {/* Right Cluster — Compact Storefront-Consistent Header */}
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <Link href="/" className="owner-top-link hidden sm:inline-flex !h-[34px] !px-2.5 !text-[12px]">
              <Icon name="storefront" className="!text-[15px]" />
              <span>View Store</span>
            </Link>

            <LanguageSelector className="[&_button]:!h-[34px] [&_button]:!px-2 [&_button]:!text-[12px]" />
            <ThemeToggle variant="icon" className="!h-[34px] !w-[34px]" />

            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => setShowNotifications((v) => !v)}
                aria-label="QC Notifications"
                aria-expanded={showNotifications}
                className="hdr-btn relative flex h-[34px] w-[34px] items-center justify-center rounded-lg text-on-surface"
              >
                <Icon
                  name={unreadCount > 0 ? 'notifications_active' : 'notifications'}
                  filled={unreadCount > 0}
                  className={`!text-[17px] ${unreadCount > 0 ? 'text-brand-blue' : ''}`}
                />
                {unreadCount > 0 && (
                  <span className="hdr-badge bg-error text-white">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>

              {showNotifications && (
                <div className="hdr-pop menu-pop absolute right-0 top-[44px] z-50 w-[330px] overflow-hidden rounded-2xl p-2">
                  <div className="flex items-center justify-between px-2.5 py-1.5">
                    <span className="text-[12.5px] font-bold text-on-surface">
                      Notifications {unreadCount > 0 ? `(${unreadCount})` : ''}
                    </span>
                    {unreadCount > 0 ? (
                      <button
                        type="button"
                        onClick={markAllRead}
                        className="text-[11px] font-bold text-brand-blue hover:underline"
                      >
                        Mark all read
                      </button>
                    ) : (
                      <span className="text-[11px] text-on-surface-variant">All read</span>
                    )}
                  </div>

                  <div className="owner-scroll max-h-[300px] space-y-1 overflow-y-auto px-1">
                    {notifications.length === 0 ? (
                      <div className="py-5 text-center text-[11.5px] text-on-surface-variant">
                        No active QC alerts right now.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <button
                          type="button"
                          key={n.id}
                          onClick={() => {
                            persistReadIds((prev) => [...prev, n.id]);
                            setShowNotifications(false);
                            router.push(n.href);
                          }}
                          className={`menu-item flex w-full flex-col rounded-xl px-2.5 py-2 text-left ${
                            n.unread ? 'bg-brand-blue-soft/60' : 'opacity-75'
                          }`}
                        >
                          <div className="flex w-full items-center gap-2">
                            <span
                              className="h-1.5 w-1.5 shrink-0 rounded-full"
                              style={{
                                background: !n.unread
                                  ? '#94a3b8'
                                  : n.tone === 'critical'
                                    ? '#dc2626'
                                    : n.tone === 'warning'
                                      ? '#d97706'
                                      : '#1756a9',
                              }}
                            />
                            <span className="flex-1 truncate text-[11.5px] font-bold text-on-surface">{n.title}</span>
                            {!n.unread && <span className="text-[10px] font-semibold text-on-surface-variant">Read</span>}
                          </div>
                          <p className="mt-0.5 pl-3.5 text-[11px] leading-snug text-on-surface-variant">{n.desc}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <span className="hdr-sep mx-1 hidden h-5 w-px md:block" aria-hidden />

            {/* Compact Account Trigger & Popover */}
            <div ref={accountRef} className="relative">
              <button
                type="button"
                onClick={() => setShowAccount((value) => !value)}
                aria-label="Account menu"
                aria-expanded={showAccount}
                className="hdr-btn flex h-[36px] items-center gap-2 rounded-xl py-0.5 pl-1 pr-2 text-on-surface"
              >
                <span className="hdr-avatar flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] text-[12px] font-bold">
                  {initialChar}
                </span>
                <span className="hidden min-w-0 text-left leading-tight md:block">
                  <span className="block max-w-[110px] truncate text-[12.5px] font-semibold">
                    {profile.firstName}
                  </span>
                </span>
                <Icon
                  name="expand_more"
                  className={`hidden !text-[15px] text-on-surface-variant transition-transform md:block ${
                    showAccount ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {showAccount && (
                <div className="hdr-pop menu-pop absolute right-0 top-[44px] z-50 w-64 rounded-2xl p-2">
                  <div className="mb-1 flex items-center gap-2.5 rounded-xl bg-surface-container p-2.5">
                    <span className="hdr-avatar flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[13.5px] font-bold">
                      {initialChar}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-bold text-on-surface">{profile.name}</span>
                      <span className="block truncate text-[11.5px] text-on-surface-variant">{profile.email}</span>
                    </span>
                  </div>

                  <Link
                    href="/"
                    onClick={() => setShowAccount(false)}
                    className="menu-item flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[12.5px] font-medium text-on-surface"
                  >
                    <Icon name="storefront" className="!text-[17px] text-on-surface-variant" />
                    Customer Storefront
                  </Link>

                  <div className="my-1 h-px bg-border/70" />

                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    className="menu-item flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[12.5px] font-medium text-error"
                  >
                    <Icon name="logout" className="!text-[17px]" />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="qc-main-content">{children}</main>
      </div>
    </div>
  );
}
