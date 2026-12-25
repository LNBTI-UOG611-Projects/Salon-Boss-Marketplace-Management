"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/icons";
import { Logo } from "@/components/logo";
import { warehouseApi } from "@/lib/warehouse-api";

const PIN_KEY = "bossone-stock-rail-pinned";

interface NavItem {
  label: string;
  href: string;
  icon: string;
  showGoalsBadge?: boolean;
}

const OPS_NAV: NavItem[] = [
  { label: "Dashboard",             href: "/workspace/stock",               icon: "dashboard" },
  { label: "Stock Inventory",       href: "/workspace/stock/inventory",     icon: "inventory_2" },
  { label: "Warehouse Lots",        href: "/workspace/stock/lots",          icon: "warehouse" },
  { label: "Inbound & Receiving",   href: "/workspace/stock/inbound",       icon: "local_shipping" },
  { label: "Reservations & Orders", href: "/workspace/stock/reservations",  icon: "receipt_long" },
  { label: "Order Preparation",     href: "/workspace/stock/preparation",   icon: "pallet" },
  { label: "Quarantine & Returns",  href: "/workspace/stock/returns",       icon: "replay" },
  { label: "Stock Counting",        href: "/workspace/stock/counts",        icon: "fact_check" },
];

const REPORT_NAV: NavItem[] = [
  { label: "Reports & Analytics",    href: "/workspace/stock/reports",     icon: "insights" },
  { label: "Stock Activity History", href: "/workspace/stock/activity",    icon: "history" },
  { label: "Stock Exceptions",       href: "/workspace/stock/exceptions",  icon: "error" },
];

const GOALS_NAV: NavItem[] = [
  { label: "My Assigned Goals",      href: "/workspace/stock/goals",       icon: "military_tech", showGoalsBadge: true },
];

export function StockSidebar() {
  const pathname = usePathname();
  const [pinned, setPinned] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [suppressHover, setSuppressHover] = useState(false);
  const [activeGoalsCount, setActiveGoalsCount] = useState(0);

  useEffect(() => {
    try {
      setPinned(window.localStorage.getItem(PIN_KEY) === "1");
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void warehouseApi
      .myGoals()
      .then((res) => setActiveGoalsCount(res.summary.active + res.summary.overdue))
      .catch(() => {});
  }, [pathname]);

  const expanded = pinned || (hovered && !suppressHover);

  const togglePin = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    setPinned((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(PIN_KEY, next ? "1" : "0");
      } catch {
        // ignore
      }
      if (!next) {
        // Collapse immediately on unpin without waiting for mouse-out or blur
        setHovered(false);
        setSuppressHover(true);
      } else {
        setSuppressHover(false);
      }
      return next;
    });
  };

  const isActive = (href: string) => {
    if (href === "/workspace/stock") return pathname === "/workspace/stock";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const renderGroup = (title: string, items: NavItem[]) => (
    <div className="mb-2">
      {expanded ? (
        <p className="px-2.5 pb-1 pt-1.5 text-[9.5px] font-extrabold uppercase tracking-[0.12em] text-on-surface-variant/80">
          {title}
        </p>
      ) : (
        <div className="mx-3 my-1.5 h-px bg-border/60" />
      )}
      <ul className="space-y-0.5">
        {items.map((item) => {
          const on = isActive(item.href);
          const count = item.showGoalsBadge ? activeGoalsCount : 0;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                title={!expanded ? item.label : undefined}
                aria-current={on ? "page" : undefined}
                className={`owner-nav-item !min-h-[35px] !rounded-[10px] !text-[12.5px] ${
                  expanded ? "!gap-2.5 !px-2.5" : "!justify-center !px-0"
                } ${on ? "is-on" : ""}`}
              >
                <span className="owner-nav-ic !ml-0 !h-7 !w-7 !rounded-[8px]">
                  <Icon name={item.icon} filled={on} className="!text-[16px]" />
                  {!expanded && count > 0 && <span className="owner-nav-dot !opacity-100" aria-hidden />}
                </span>
                {expanded && <span className=" flex-1 truncate">{item.label}</span>}
                {expanded && count > 0 && (
                  <span className="owner-count !h-[18px] !min-w-[18px] !px-1.5 !text-[10px]">{count}</span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );

  return (
    <div
      style={{
        width: pinned ? 236 : 64,
        minWidth: pinned ? 236 : 64,
        height: "100vh",
        position: "relative",
        flexShrink: 0,
        zIndex: 45,
        transition: "width 0.2s ease, min-width 0.2s ease",
      }}
    >
      <aside
        aria-label="Stock Manager navigation"
        onMouseEnter={() => {
          if (!suppressHover) setHovered(true);
        }}
        onMouseMove={() => {
          if (!suppressHover && !hovered) setHovered(true);
        }}
        onMouseLeave={() => {
          setHovered(false);
          setSuppressHover(false);
        }}
        className="owner-side flex flex-col"
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          height: "100vh",
          width: expanded ? 236 : 64,
          overflow: "hidden",
          transition: "width 0.2s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.2s ease",
          boxShadow: expanded && !pinned ? "20px 0 44px -22px rgba(15, 33, 66, 0.42)" : undefined,
        }}
      >
        {/* Compact Brand Header */}
        <div
          className="flex items-center justify-between border-b border-border/50"
          style={{
            minHeight: 52,
            padding: expanded ? "8px 12px" : "8px 0",
            justifyContent: expanded ? "space-between" : "center",
          }}
        >
          <Link href="/workspace/stock" className="flex min-w-0 items-center gap-2" aria-label="Stock Manager Dashboard">
            {!expanded ? (
              <span className="owner-brand-mark !block !h-9 !w-9 !rounded-[10px] !p-1" aria-hidden>
                <img src="/brand/logo-mark.png" alt="" className="h-full w-full rounded-[8px] object-contain dark:hidden" />
                <img src="/brand/logo-mark-dark.png" alt="" className="hidden h-full w-full rounded-[8px] object-contain dark:block" />
              </span>
            ) : (
              <span className="flex items-center gap-2">
                <Logo className="h-7 w-auto" />
                <span className="owner-chip !px-2 !py-0.5 !text-[9.5px]">Stock</span>
              </span>
            )}
          </Link>

          {expanded && (
            <button
              type="button"
              onClick={togglePin}
              aria-pressed={pinned}
              aria-label={pinned ? "Unpin sidebar" : "Pin sidebar open"}
              title={pinned ? "Collapse to icon rail" : "Pin sidebar open"}
              className={`hdr-btn flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                pinned ? "bg-brand-blue-soft text-brand-blue" : "text-on-surface-variant"
              }`}
            >
              <Icon name="push_pin" filled={pinned} className={`!text-[15px] transition-transform ${pinned ? "rotate-45" : ""}`} />
            </button>
          )}
        </div>

        <nav className="owner-scroll flex-1 overflow-y-auto px-2 py-2">
          {renderGroup("Operations", OPS_NAV)}
          {renderGroup("Reports & Audits", REPORT_NAV)}
          {renderGroup("Goals & Performance", GOALS_NAV)}
        </nav>

        {expanded && (
          <div className="border-t border-border/50 p-2.5">
            <div className="owner-user-card flex items-center gap-2 rounded-xl p-2">
              <span className="owner-avatar !h-7 !w-7 !rounded-lg !text-[11px]">
                <Icon name="warehouse" className="!text-[14px]" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[11.5px] font-bold text-on-surface">Colombo Central DC</p>
                <p className="flex items-center gap-1.5 truncate text-[10px] font-medium text-on-surface-variant">
                  <span className="live-dot" /> WH01 · Online
                </p>
              </div>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
