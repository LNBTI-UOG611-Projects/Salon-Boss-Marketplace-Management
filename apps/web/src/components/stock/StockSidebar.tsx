"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { warehouseApi } from "@/lib/warehouse-api";

const Icon = ({ d, size = 18 }: { d: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.85} strokeLinecap="round" strokeLinejoin="round">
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
  alert:      "M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z",
  target:     "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zm0-4a6 6 0 1 0 0-12 6 6 0 0 0 0 12zm0-4a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  history:    "M4 19.5A2.5 2.5 0 0 1 6.5 17H20 M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z",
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
  { label: "Reports & Analytics",    href: "/workspace/stock/reports",     iconPath: ICONS.barChart },
  { label: "Stock Activity History", href: "/workspace/stock/activity",    iconPath: ICONS.clock    },
  { label: "Stock Exceptions",       href: "/workspace/stock/exceptions",  iconPath: ICONS.alert    },
];

const GOALS_NAV: NavItem[] = [
  { label: "My Assigned Goals",      href: "/workspace/stock/goals",       iconPath: ICONS.target   },
];

/**
 * Collapsible Icon-Rail Sidebar for the Stock Manager workspace.
 * Defaults to a 64px icon rail so main operational tables gain +176px width,
 * and smoothly expands to 240px on mouse hover (or when pinned open).
 */
export function StockSidebar() {
  const pathname = usePathname();
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [activeGoalsCount, setActiveGoalsCount] = useState(0);

  useEffect(() => {
    void warehouseApi
      .myGoals()
      .then((res) => setActiveGoalsCount(res.summary.active + res.summary.overdue))
      .catch(() => {});
  }, [pathname]);

  const expanded = hovered || pinned;

  const isActive = (href: string) => {
    if (href === "/workspace/stock") return pathname === "/workspace/stock";
    return pathname.startsWith(href);
  };

  return (
    /* Outer spacer keeps a steady width in flex flow so hovering never causes table jitter */
    <div
      style={{
        width: pinned ? 240 : 64,
        minWidth: pinned ? 240 : 64,
        height: "100%",
        position: "relative",
        flexShrink: 0,
        zIndex: 60,
        transition: "width 0.2s ease, min-width 0.2s ease",
      }}
    >
      <aside
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          position: pinned ? "relative" : "absolute",
          top: 0,
          left: 0,
          bottom: 0,
          width: expanded ? 240 : 64,
          height: "100%",
          background: "var(--bg-sidebar)",
          borderRight: "1px solid rgba(255, 255, 255, 0.08)",
          boxShadow: expanded && !pinned ? "8px 0 28px rgba(2, 6, 23, 0.45)" : "none",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          transition: "width 0.2s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.2s ease",
        }}
      >
        {/* Brand Header */}
        <div
          style={{
            padding: expanded ? "14px 14px 12px" : "14px 0 12px",
            borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
            flexShrink: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: expanded ? "space-between" : "center",
            gap: 8,
            minHeight: 62,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: 8,
                background: "linear-gradient(135deg, #0d9488, #0284c7)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
                boxShadow: "0 0 12px rgba(13, 148, 136, 0.4)",
              }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <path
                  d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"
                  stroke="white"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>

            {expanded && (
              <div style={{ whiteSpace: "nowrap" }}>
                <div style={{ fontSize: 15, fontWeight: 900, color: "#ffffff", letterSpacing: "0.02em" }}>
                  BOSSONE<span style={{ color: "#38bdf8" }}>.LK</span>
                </div>
                <div style={{ fontSize: 9.5, fontWeight: 700, color: "#94a3b8", letterSpacing: "0.12em", textTransform: "uppercase" }}>
                  STOCK MANAGER
                </div>
              </div>
            )}
          </div>

          {expanded && (
            <button
              type="button"
              onClick={() => setPinned((p) => !p)}
              title={pinned ? "Collapse to icon rail" : "Pin sidebar open"}
              aria-label={pinned ? "Collapse sidebar" : "Pin sidebar open"}
              style={{
                background: pinned ? "rgba(56, 189, 248, 0.16)" : "rgba(255, 255, 255, 0.06)",
                border: `1px solid ${pinned ? "rgba(56, 189, 248, 0.4)" : "rgba(255, 255, 255, 0.1)"}`,
                color: pinned ? "#38bdf8" : "#94a3b8",
                borderRadius: 6,
                width: 26,
                height: 26,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                flexShrink: 0,
                fontSize: 11,
              }}
            >
              {pinned ? "⇤" : "⇥"}
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <div style={{ flex: 1, overflowY: "auto", overflowX: "hidden", padding: "8px 0" }}>
          {expanded ? (
            <div style={{
              fontSize: 10, fontWeight: 800, letterSpacing: "0.12em",
              textTransform: "uppercase", color: "#64748b",
              padding: "8px 16px 4px", whiteSpace: "nowrap",
            }}>
              OPERATIONS
            </div>
          ) : (
            <div style={{ height: 1, background: "rgba(255,255,255,0.06)", margin: "4px 14px 8px" }} />
          )}

          {OPS_NAV.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={!expanded ? item.label : undefined}
                className={`nav-item ${active ? "active" : ""}`}
                style={{
                  justifyContent: expanded ? "flex-start" : "center",
                  padding: expanded ? (active ? "8px 14px 8px 11px" : "8px 14px") : "9px 0",
                  margin: expanded ? "2px 10px" : "3px 8px",
                  whiteSpace: "nowrap",
                }}
              >
                <span style={{ display: "inline-flex", flexShrink: 0 }}>
                  <Icon d={item.iconPath} size={17} />
                </span>
                {expanded && <span>{item.label}</span>}
              </Link>
            );
          })}

          {expanded ? (
            <div style={{
              fontSize: 10, fontWeight: 800, letterSpacing: "0.12em",
              textTransform: "uppercase", color: "#64748b",
              padding: "14px 16px 4px", whiteSpace: "nowrap",
            }}>
              REPORTS &amp; AUDITS
            </div>
          ) : (
            <div style={{ height: 1, background: "rgba(255,255,255,0.08)", margin: "10px 14px" }} />
          )}

          {REPORT_NAV.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={!expanded ? item.label : undefined}
                className={`nav-item ${active ? "active" : ""}`}
                style={{
                  justifyContent: expanded ? "flex-start" : "center",
                  padding: expanded ? (active ? "8px 14px 8px 11px" : "8px 14px") : "9px 0",
                  margin: expanded ? "2px 10px" : "3px 8px",
                  whiteSpace: "nowrap",
                }}
              >
                <span style={{ display: "inline-flex", flexShrink: 0 }}>
                  <Icon d={item.iconPath} size={17} />
                </span>
                {expanded && <span>{item.label}</span>}
              </Link>
            );
          })}

          {expanded ? (
            <div style={{
              fontSize: 10, fontWeight: 800, letterSpacing: "0.12em",
              textTransform: "uppercase", color: "#64748b",
              padding: "14px 16px 4px", whiteSpace: "nowrap",
            }}>
              GOALS &amp; PERFORMANCE
            </div>
          ) : (
            <div style={{ height: 1, background: "rgba(255,255,255,0.08)", margin: "10px 14px" }} />
          )}

          {GOALS_NAV.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={!expanded ? item.label : undefined}
                className={`nav-item ${active ? "active" : ""}`}
                style={{
                  justifyContent: expanded ? "flex-start" : "center",
                  padding: expanded ? (active ? "8px 14px 8px 11px" : "8px 14px") : "9px 0",
                  margin: expanded ? "2px 10px" : "3px 8px",
                  whiteSpace: "nowrap",
                }}
              >
                <span style={{ display: "inline-flex", flexShrink: 0 }}>
                  <Icon d={item.iconPath} size={17} />
                </span>
                {expanded && <span style={{ flex: 1 }}>{item.label}</span>}
                {expanded && activeGoalsCount > 0 && (
                  <span
                    style={{
                      minWidth: 19,
                      padding: "1px 6px",
                      borderRadius: 99,
                      background: "rgba(56, 189, 248, 0.2)",
                      color: "#38bdf8",
                      fontSize: 10,
                      fontWeight: 800,
                      textAlign: "center",
                    }}
                  >
                    {activeGoalsCount}
                  </span>
                )}
              </Link>
            );
          })}
        </div>

        {/* Active Hub Footer: compact dot when collapsed, full hub status on hover */}
        <div
          style={{
            borderTop: "1px solid rgba(255, 255, 255, 0.08)",
            padding: expanded ? "12px 16px" : "12px 0",
            flexShrink: 0,
            background: "rgba(0, 0, 0, 0.2)",
            display: "flex",
            flexDirection: "column",
            alignItems: expanded ? "flex-start" : "center",
            justifyContent: "center",
          }}
          title={!expanded ? "Active Hub: Colombo Central DC • WH01 (Telemetry Online 99.98%)" : undefined}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: expanded ? 4 : 0 }}>
            <span className="live-dot" />
            {expanded && (
              <span style={{ fontSize: 10.5, fontWeight: 800, color: "#94a3b8", letterSpacing: "0.08em", whiteSpace: "nowrap" }}>
                ACTIVE HUB
              </span>
            )}
          </div>
          {expanded && (
            <>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: "#38bdf8", whiteSpace: "nowrap" }}>
                Colombo Central DC • WH01
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4, whiteSpace: "nowrap" }}>
                <span style={{ fontSize: 11, color: "#4ade80" }}>• Telemetry Online</span>
                <span style={{ fontSize: 11, color: "#94a3b8" }}>99.98%</span>
              </div>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
