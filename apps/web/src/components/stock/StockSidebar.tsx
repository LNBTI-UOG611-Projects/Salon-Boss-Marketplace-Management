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

  const togglePin = () => {
    setPinned((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(PIN_KEY, next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  };

  const isActive = (href: string) => {
    if (href === "/workspace/stock") return pathname === "/workspace/stock";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const renderGroup = (title: string, items: NavItem[]) => (
    <div className="mb-3">
      <p className="owner-nav-group mb-1.5">
        <span>{title}</span>
      </p>
      <ul className="space-y-1">
        {items.map((item) => {
          const on = isActive(item.href);
          const count = item.showGoalsBadge ? activeGoalsCount : 0;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                title={item.label}
                aria-current={on ? "page" : undefined}
                className={`owner-nav-item ${on ? "is-on" : ""}`}
              >
                <span className="owner-nav-ic">
                  <Icon name={item.icon} filled={on} className="!text-[19px]" />
                  {count > 0 && <span className="owner-nav-dot" aria-hidden />}
                </span>
                <span className="owner-nav-label truncate">{item.label}</span>
                {count > 0 && <span className="owner-count owner-nav-label">{count}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );

  return (
    <div className={`owner-rail ${pinned ? "is-pinned" : ""}`}>
      <aside
        aria-label="Stock Manager navigation"
        data-pinned={pinned ? "true" : "false"}
        className="owner-side owner-side-rail flex flex-col"
      >
        <div className="owner-side-head">
          <Link href="/workspace/stock" className="owner-brand" aria-label="Stock Manager Dashboard">
            <span className="owner-brand-mark" aria-hidden>
              <img src="/brand/logo-mark.png" alt="" className="h-full w-full rounded-[11px] object-contain dark:hidden" />
              <img src="/brand/logo-mark-dark.png" alt="" className="hidden h-full w-full rounded-[11px] object-contain dark:block" />
            </span>
            <span className="owner-brand-full">
              <Logo className="h-10 w-auto" />
              <span className="owner-chip">Warehouse</span>
            </span>
          </Link>
          <button
            type="button"
            onClick={togglePin}
            aria-pressed={pinned}
            aria-label={pinned ? "Unpin sidebar" : "Pin sidebar open"}
            title={pinned ? "Collapse to icon rail" : "Pin sidebar open"}
            className="owner-pin hdr-btn"
          >
            <Icon name="push_pin" filled={pinned} className={`!text-[17px] transition-transform ${pinned ? "rotate-45" : ""}`} />
          </button>
        </div>

        <nav className="owner-scroll flex-1 overflow-y-auto px-3 pb-3">
          {renderGroup("Operations", OPS_NAV)}
          {renderGroup("Reports & Audits", REPORT_NAV)}
          {renderGroup("Goals & Performance", GOALS_NAV)}
        </nav>

        <div className="border-t border-border/50 p-3">
          <div className="owner-user-card flex items-center gap-2.5 rounded-2xl p-2.5">
            <span className="owner-avatar !h-9 !w-9 !text-[12px]">
              <Icon name="warehouse" className="!text-[17px]" />
            </span>
            <div className="owner-nav-label min-w-0 flex-1">
              <p className="truncate text-[12.5px] font-bold text-on-surface">Colombo Central DC</p>
              <p className="flex items-center gap-1.5 truncate text-[11px] font-medium text-on-surface-variant">
                <span className="live-dot" /> WH01 · Online
              </p>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
