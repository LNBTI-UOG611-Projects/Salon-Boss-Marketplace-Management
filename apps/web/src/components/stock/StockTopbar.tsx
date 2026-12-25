"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Icon } from "@/components/icons";
import { LanguageSelector } from "@/components/language-selector";
import { ThemeToggle } from "@/components/theme";
import { ApiError, apiFetch } from "@/lib/api";
import { createClient } from "@/lib/supabase";
import { exceptionsApi, warehouseApi } from "@/lib/warehouse-api";

const SM_READ_NOTIFS_KEY = "bossone_sm_read_notifs_v1";

interface SearchResult {
  title: string;
  category: string;
  skuOrCode: string;
  href: string;
  badge: string;
}

interface NotificationItem {
  id: string;
  time: string;
  title: string;
  desc: string;
  unread: boolean;
  type: "critical" | "warning" | "success";
  href: string;
}

export function StockTopbar() {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [search, setSearch] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const tierParam = searchParams.get("tier");
  const urlPackFilter =
    tierParam === "retail"
      ? "Retail Units (12u/pk)"
      : tierParam === "bulk"
        ? "Bulk Cartons (24u/pk)"
        : "All Master Packs";
  const [packFilterOverride, setPackFilterOverride] = useState<string | null>(null);
  const selectedPackFilter = packFilterOverride ?? urlPackFilter;
  const [showShiftDropdown, setShowShiftDropdown] = useState(false);
  const [currentShift, setCurrentShift] = useState("Shift A (07:00 - 15:30)");
  const [showNotifications, setShowNotifications] = useState(false);
  const [notificationsList, setNotificationsList] = useState<Omit<NotificationItem, "unread">[]>([]);
  const [readIds, setReadIds] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const raw = window.localStorage.getItem(SM_READ_NOTIFS_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [userProfile, setUserProfile] = useState<{ name: string; email: string; firstName: string }>({
    name: "Stock Manager",
    email: "stock@bossone.test",
    firstName: "Stock",
  });

  const searchRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const userRef = useRef<HTMLDivElement>(null);
  const shiftRef = useRef<HTMLDivElement>(null);

  const persistReadIds = useCallback((updater: (prev: string[]) => string[]) => {
    setReadIds((prev) => {
      const next = Array.from(new Set(updater(prev)));
      try {
        window.localStorage.setItem(SM_READ_NOTIFS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  useEffect(() => {
    void apiFetch<{ fullName?: string | null; email?: string | null }>("/me")
      .then((me) => {
        const name = me.fullName?.trim() || me.email || "Stock Manager";
        const firstName = name.split(/\s+/)[0] || "Stock";
        setUserProfile({ name, email: me.email ?? "", firstName });
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 401) {
          router.replace(`/login?next=${encodeURIComponent(pathname)}`);
        }
      });

    void Promise.all([
      warehouseApi.myGoals().catch(() => null),
      exceptionsApi.list({ status: "UNRESOLVED", take: 6 }).catch(() => []),
    ]).then(([goalsRes, exList]) => {
      const goalItems: Omit<NotificationItem, "unread">[] = (goalsRes?.items ?? [])
        .filter((g) => g.status === "ACTIVE" || g.status === "OVERDUE")
        .map((g) => ({
          id: `goal-${g.id}-${g.revisions.length}`,
          time: `Due ${new Date(g.deadline).toLocaleDateString()}`,
          title: `Goal Assigned by ${g.assignedBy}: ${g.name}`,
          desc: `${g.reference} · Progress ${g.current}/${g.target} (${g.progressPercent}%)`,
          type: g.status === "OVERDUE" ? "critical" : "success",
          href: "/workspace/stock/goals",
        }));

      const exItems: Omit<NotificationItem, "unread">[] = exList.map((ex) => ({
        id: `ex-${ex.id}`,
        time: new Date(ex.detectedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        title: ex.title,
        desc: ex.details ?? `${ex.type.replaceAll("_", " ")} · ${ex.status}`,
        type: ex.severity === "CRITICAL" || ex.severity === "HIGH" ? "critical" : "warning",
        href: "/workspace/stock/exceptions",
      }));

      setNotificationsList([...goalItems, ...exItems]);
    });
  }, [pathname, router]);

  useEffect(() => {
    if (pathname === "/workspace/stock/goals") {
      const goalIds = notificationsList.filter((n) => n.id.startsWith("goal-")).map((n) => n.id);
      if (goalIds.length > 0) {
        persistReadIds((prev) => [...prev, ...goalIds]);
      }
    }
  }, [pathname, notificationsList, persistReadIds]);

  useEffect(() => {
    const q = search.trim();
    if (!q) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(() => {
      void warehouseApi
        .inventory({ q, pageSize: 8 })
        .then((res) => {
          setSearchResults(
            res.rows.map((r) => ({
              title: `${r.productName} (${r.variantName})`,
              category: r.brandName ?? "Warehouse SKU",
              skuOrCode: r.sku,
              href: `/workspace/stock/lots?sku=${encodeURIComponent(r.sku)}`,
              badge: r.state === "OUT" ? "Out of Stock" : r.state === "LOW" ? "Low Stock" : `${r.available} Avail`,
            })),
          );
        })
        .catch(() => {});
    }, 220);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) setIsSearchFocused(false);
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setShowNotifications(false);
      if (userRef.current && !userRef.current.contains(e.target as Node)) setShowUserMenu(false);
      if (shiftRef.current && !shiftRef.current.contains(e.target as Node)) setShowShiftDropdown(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const computedNotifications: NotificationItem[] = notificationsList.map((n) => ({
    ...n,
    unread: !readIds.includes(n.id),
  }));
  const unreadCount = computedNotifications.filter((n) => n.unread).length;

  const markAllRead = () => {
    persistReadIds((prev) => [...prev, ...computedNotifications.map((n) => n.id)]);
  };

  const handleSignOut = async () => {
    try {
      await createClient().auth.signOut();
    } catch {
      // ignore
    }
    router.push("/login");
  };

  const initialChar = (userProfile.firstName || userProfile.name || "S").charAt(0).toUpperCase();

  return (
    <header className="owner-top !min-h-[52px] !py-1.5 !px-4 !gap-2.5">
      <span className="owner-eyebrow hidden xl:inline-flex !py-1 !px-2.5 !text-[10.5px]">
        <span className="live-dot" /> Colombo DC · WH01
      </span>

      {/* Live SKU / Barcode Search */}
      <div ref={searchRef} className="relative min-w-[170px] flex-1 max-w-[270px]">
        <div className="search-well flex h-[34px] items-center gap-2 rounded-lg px-2.5">
          <Icon name="search" className="!text-[15px] text-on-surface-variant" />
          <input
            value={search}
            onFocus={() => setIsSearchFocused(true)}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search SKU, barcode, order #..."
            className="min-w-0 flex-1 bg-transparent text-[12px] text-on-surface outline-none placeholder:text-on-surface-variant"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="rounded bg-surface-container-high px-1.5 py-0.5 text-[9.5px] font-bold text-on-surface-variant"
            >
              ESC
            </button>
          )}
        </div>

        {isSearchFocused && search.trim() && (
          <div className="hdr-pop menu-pop absolute left-0 right-0 top-10 z-50 max-h-[340px] overflow-y-auto rounded-2xl p-1.5">
            <div className="px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-on-surface-variant">
              Matched Records ({searchResults.length})
            </div>
            {searchResults.length > 0 ? (
              searchResults.map((res, i) => (
                <button
                  type="button"
                  key={i}
                  onClick={() => {
                    router.push(res.href);
                    setIsSearchFocused(false);
                    setSearch("");
                  }}
                  className="menu-item flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left"
                >
                  <div className="min-w-0">
                    <div className="truncate text-[12px] font-bold text-on-surface">{res.title}</div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px]">
                      <span className="monospace font-bold text-brand-blue">{res.skuOrCode}</span>
                      <span className="truncate text-on-surface-variant">• {res.category}</span>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-brand-blue-soft px-2 py-0.5 text-[10px] font-bold text-brand-blue">
                    {res.badge}
                  </span>
                </button>
              ))
            ) : (
              <div className="px-3 py-3 text-center text-[11.5px] text-on-surface-variant">
                No SKU or record matches &ldquo;{search}&rdquo;
              </div>
            )}
          </div>
        )}
      </div>

      {/* Pack Tier Quick Filter */}
      <div className="hidden md:flex items-center">
        <select
          value={selectedPackFilter}
          onChange={(e) => {
            const val = e.target.value;
            setPackFilterOverride(val);
            if (val.includes("Retail")) {
              router.push("/workspace/stock/inventory?tier=retail");
            } else if (val.includes("Bulk")) {
              router.push("/workspace/stock/inventory?tier=bulk");
            } else {
              router.push("/workspace/stock/inventory");
            }
          }}
          className="search-well h-[34px] cursor-pointer rounded-lg px-2.5 text-[12px] font-semibold text-on-surface outline-none"
        >
          <option value="All Master Packs">All Master Packs</option>
          <option value="Retail Units (12u/pk)">Retail Units (12u/pk)</option>
          <option value="Bulk Cartons (24u/pk)">Bulk Cartons (24u/pk)</option>
        </select>
      </div>

      {/* Shift Selector */}
      <div ref={shiftRef} className="relative hidden lg:block">
        <button
          type="button"
          onClick={() => setShowShiftDropdown((o) => !o)}
          aria-expanded={showShiftDropdown}
          className="hdr-btn flex h-[34px] items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-semibold text-on-surface"
        >
          <Icon name="schedule" className="!text-[15px] text-brand-blue" />
          <span>{currentShift.startsWith("Shift A") ? "Shift A" : currentShift.startsWith("Shift B") ? "Shift B" : "Night Audit"}</span>
          <Icon name="expand_more" className={`!text-[14px] text-on-surface-variant transition-transform ${showShiftDropdown ? "rotate-180" : ""}`} />
        </button>

        {showShiftDropdown && (
          <div className="hdr-pop menu-pop absolute right-0 top-10 z-50 w-56 rounded-2xl p-1.5">
            <div className="px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-on-surface-variant">
              Operational Shift
            </div>
            {[
              { label: "Shift A (07:00 - 15:30)", lead: "Day Shift · Active" },
              { label: "Shift B (15:00 - 23:00)", lead: "Evening Shift" },
              { label: "Night Audit (23:00 - 07:00)", lead: "Cycle Count Window" },
            ].map((s) => (
              <button
                type="button"
                key={s.label}
                onClick={() => {
                  setCurrentShift(s.label);
                  setShowShiftDropdown(false);
                }}
                className={`menu-item flex w-full flex-col rounded-xl px-2.5 py-1.5 text-left ${
                  currentShift === s.label ? "bg-brand-blue-soft text-brand-blue" : "text-on-surface"
                }`}
              >
                <span className="text-[12px] font-bold">{s.label}</span>
                <span className="text-[10.5px] text-on-surface-variant">{s.lead}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Right Cluster — Compact Storefront-Consistent Header */}
      <div className="ml-auto flex shrink-0 items-center gap-1">
        <Link href="/" className="owner-top-link hidden sm:inline-flex !h-[34px] !px-2.5 !text-[12px]">
          <Icon name="storefront" className="!text-[15px]" />
          <span>View Store</span>
        </Link>

        <LanguageSelector className="[&_button]:!h-[34px] [&_button]:!px-2 [&_button]:!text-[12px]" />
        <ThemeToggle variant="icon" className="!h-[34px] !w-[34px]" />

        {/* Live Notifications Bell */}
        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => setShowNotifications((o) => !o)}
            aria-label="Warehouse notifications"
            aria-expanded={showNotifications}
            className="hdr-btn relative flex h-[34px] w-[34px] items-center justify-center rounded-lg text-on-surface"
          >
            <Icon
              name={unreadCount > 0 ? "notifications_active" : "notifications"}
              filled={unreadCount > 0}
              className={`!text-[17px] ${unreadCount > 0 ? "text-brand-blue" : ""}`}
            />
            {unreadCount > 0 && (
              <span className="hdr-badge bg-error text-white">
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            )}
          </button>

          {showNotifications && (
            <div className="hdr-pop menu-pop absolute right-0 top-[44px] z-50 w-[330px] overflow-hidden rounded-2xl p-2">
              <div className="flex items-center justify-between px-2.5 py-1.5">
                <span className="text-[12.5px] font-bold text-on-surface">
                  Notifications {unreadCount > 0 ? `(${unreadCount})` : ""}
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
                {computedNotifications.length === 0 ? (
                  <div className="py-5 text-center text-[11.5px] text-on-surface-variant">
                    No active warehouse alerts right now.
                  </div>
                ) : (
                  computedNotifications.map((notif) => (
                    <button
                      type="button"
                      key={notif.id}
                      onClick={() => {
                        persistReadIds((prev) => [...prev, notif.id]);
                        router.push(notif.href);
                        setShowNotifications(false);
                      }}
                      className={`menu-item flex w-full flex-col rounded-xl px-2.5 py-2 text-left ${
                        notif.unread ? "bg-brand-blue-soft/60" : "opacity-75"
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="h-1.5 w-1.5 shrink-0 rounded-full"
                            style={{
                              background: !notif.unread
                                ? "#94a3b8"
                                : notif.type === "critical"
                                  ? "#dc2626"
                                  : notif.type === "warning"
                                    ? "#d97706"
                                    : "#16a34a",
                            }}
                          />
                          <span className="truncate text-[11.5px] font-bold text-on-surface">{notif.title}</span>
                        </div>
                        <span className="shrink-0 text-[10px] text-on-surface-variant">{notif.time}</span>
                      </div>
                      <p className="mt-0.5 pl-3.5 text-[11px] leading-snug text-on-surface-variant">
                        {notif.desc}
                      </p>
                    </button>
                  ))
                )}
              </div>

              <div className="mt-1 border-t border-border/60 pt-1 text-center">
                <Link
                  href="/workspace/stock/exceptions"
                  onClick={() => setShowNotifications(false)}
                  className="inline-block py-1 text-[11.5px] font-bold text-brand-blue hover:underline"
                >
                  View All Stock Exceptions →
                </Link>
              </div>
            </div>
          )}
        </div>

        <span className="hdr-sep mx-1 hidden h-5 w-px md:block" aria-hidden />

        {/* Storefront-Consistent Compact Account Button & Popover */}
        <div ref={userRef} className="relative">
          <button
            type="button"
            onClick={() => setShowUserMenu((o) => !o)}
            aria-label="Account menu"
            aria-expanded={showUserMenu}
            className="hdr-btn flex h-[36px] items-center gap-2 rounded-xl py-0.5 pl-1 pr-2 text-on-surface"
          >
            <span className="hdr-avatar flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] text-[12px] font-bold">
              {initialChar}
            </span>
            <span className="hidden min-w-0 text-left leading-tight md:block">
              <span className="block max-w-[110px] truncate text-[12.5px] font-semibold">
                {userProfile.firstName}
              </span>
            </span>
            <Icon
              name="expand_more"
              className={`hidden !text-[15px] text-on-surface-variant transition-transform md:block ${
                showUserMenu ? "rotate-180" : ""
              }`}
            />
          </button>

          {showUserMenu && (
            <div className="hdr-pop menu-pop absolute right-0 top-[44px] z-50 w-64 rounded-2xl p-2">
              <div className="mb-1 flex items-center gap-2.5 rounded-xl bg-surface-container p-2.5">
                <span className="hdr-avatar flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[13.5px] font-bold">
                  {initialChar}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-bold text-on-surface">{userProfile.name}</span>
                  <span className="block truncate text-[11.5px] text-on-surface-variant">{userProfile.email}</span>
                </span>
              </div>

              <Link
                href="/"
                onClick={() => setShowUserMenu(false)}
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
  );
}
