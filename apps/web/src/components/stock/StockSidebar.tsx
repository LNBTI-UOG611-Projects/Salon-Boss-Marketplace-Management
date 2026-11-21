"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const Icon = ({ d, size = 16 }: { d: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);

const ICONS = {
  grid:       "M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z",
  box:        "M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z",
  warehouse:  "M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M9 22V12h6v10",
  truck:      "M5 17H3a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v9a2 2 0 0 1-2 2h-1 M14 17H9 M17 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm-8 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  clipboard:  "M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2 M9 5a2 2 0 0 1 4 0H9z M9 12h6 M9 16h4",
  package:    "M16.5 9.4l-9-5.19 M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z M3.27 6.96L12 12.01l8.73-5.05 M12 22.08V12",
  rotate:     "M3 2v6h6 M21 12A9 9 0 0 0 6 5.3L3 8 M21 22v-6h-6 M3 12a9 9 0 0 0 15 6.7l3-2.7",
  layers:     "M12 2 2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5",
  barChart:   "M18 20V10 M12 20V4 M6 20v-6",
  clock:      "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zm0-6v-4l3-3",
  target:     "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zm0-6a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm0 0v0",
  trendUp:    "M23 6l-9.5 9.5-5-5L1 18 M17 6h6v6",
  alert:      "M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z",
};

interface NavItem {
  label: string;
  href: string;
  iconPath: string;
}

const OPS_NAV: NavItem[] = [
  { label: "Dashboard",             href: "/workspace/stock",               iconPath: ICONS.grid      },
  { label: "Stock Inventory",       href: "/workspace/stock/inventory",     iconPath: ICONS.box       },
  { label: "Warehouse Lots",        href: "/workspace/stock/lots",          iconPath: ICONS.warehouse },
  { label: "Inbound & Receiving",   href: "/workspace/stock/inbound",       iconPath: ICONS.truck     },
  { label: "Reservations & Orders", href: "/workspace/stock/reservations",  iconPath: ICONS.clipboard },
  { label: "Order Preparation",     href: "/workspace/stock/preparation",   iconPath: ICONS.package   },
  { label: "Quarantine & Returns",  href: "/workspace/stock/returns",       iconPath: ICONS.rotate    },
  { label: "Stock Counting",        href: "/workspace/stock/counts",        iconPath: ICONS.layers    },
];

const REPORT_NAV: NavItem[] = [
  { label: "Stock Reports & Analytics", href: "/workspace/stock/reports",     iconPath: ICONS.barChart },
  { label: "Stock Activity History",    href: "/workspace/stock/activity",    iconPath: ICONS.clock    },
  { label: "Stock Exceptions",          href: "/workspace/stock/exceptions",  iconPath: ICONS.alert    },
  { label: "Performance & Goals",       href: "/workspace/stock/performance", iconPath: ICONS.trendUp  },
  { label: "Goal History & Analytics",  href: "/workspace/stock/goals",       iconPath: ICONS.barChart },
];

export function StockSidebar() {
  const pathname = usePathname();

  const isActive = (href: string) => {
    if (href === "/workspace/stock") return pathname === "/workspace/stock";
    return pathname.startsWith(href);
  };

  return (
    <aside
      style={{
        width: "var(--sidebar-width)",
        minWidth: "var(--sidebar-width)",
        height: "100%",
        background: "var(--bg-sidebar)",
        borderRight: "1px solid rgba(255, 255, 255, 0.08)",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      {/* ------ Brand Header ------------------------------------------------------------------------------------------ */}
      <div
        style={{
          padding: "16px 16px 12px",
          borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
          flexShrink: 0,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
          <div
            style={{
              width: 34, height: 34, borderRadius: 8,
              background: "linear-gradient(135deg, #0d9488, #0284c7)",
              display: "flex", alignItems: "center", justifyContent: "center",
              flexShrink: 0,
              boxShadow: "0 0 12px rgba(13, 148, 136, 0.4)",
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </div>
          <div>
            <div style={{ fontSize: 15, fontWeight: 900, color: "#ffffff", letterSpacing: "0.02em" }}>
              BOSSONE<span style={{ color: "#38bdf8" }}>.LK</span>
            </div>
            <div style={{ fontSize: 9.5, fontWeight: 700, color: "#94a3b8", letterSpacing: "0.12em", textTransform: "uppercase" }}>
              STOCK MANAGER
            </div>
          </div>
        </div>
      </div>

      {/* ------ Navigation Items --------------------------------------------------------------------------------- */}
      <div style={{ flex: 1, overflowY: "auto", padding: "8px 0" }}>
        <div style={{
          fontSize: 10, fontWeight: 800, letterSpacing: "0.12em",
          textTransform: "uppercase", color: "#64748b",
          padding: "8px 16px 4px",
        }}>
          OPERATIONS
        </div>
        {OPS_NAV.map((item) => {
          const active = isActive(item.href);
          return (
            <Link key={item.href} href={item.href} className={`nav-item ${active ? "active" : ""}`}>
              <Icon d={item.iconPath} size={16} />
              <span>{item.label}</span>
            </Link>
          );
        })}

        <div style={{
          fontSize: 10, fontWeight: 800, letterSpacing: "0.12em",
          textTransform: "uppercase", color: "#64748b",
          padding: "16px 16px 4px",
        }}>
          REPORTS &amp; AUDITS
        </div>
        {REPORT_NAV.map((item) => {
          const active = isActive(item.href);
          return (
            <Link key={item.href} href={item.href} className={`nav-item ${active ? "active" : ""}`}>
              <Icon d={item.iconPath} size={16} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>

      {/* ------ Active Hub Footer ------------------------------------------------------------------------------ */}
      <div
        style={{
          borderTop: "1px solid rgba(255, 255, 255, 0.08)",
          padding: "12px 16px",
          flexShrink: 0,
          background: "rgba(0, 0, 0, 0.2)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
          <span className="live-dot" />
          <span style={{ fontSize: 10.5, fontWeight: 800, color: "#94a3b8", letterSpacing: "0.08em" }}>ACTIVE HUB</span>
        </div>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: "#38bdf8" }}>Colombo Central DC • WH01</div>
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4 }}>
          <span style={{ fontSize: 11, color: "#4ade80" }}>• Telemetry Online</span>
          <span style={{ fontSize: 11, color: "#94a3b8" }}>99.98%</span>
        </div>
      </div>
    </aside>
  );
}

