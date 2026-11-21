"use client";

import { useState } from "react";
import Link from "next/link";

interface QuickLinkItem {
  href: string;
  icon: string;
  label: string;
  sub: string;
  color: string;
  bg: string;
  border: string;
  badge: string;
  badgeColor: string;
  category: "operations" | "audits";
}

const QUICK_LINKS: QuickLinkItem[] = [
  {
    href: "/workspace/stock/activity",
    icon: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zm0-6v-4l3-3",
    label: "Stock Activity History",
    sub: "Immutable audit ledger • 142 events today",
    color: "var(--accent-teal)",
    bg: "#14b8a615",
    border: "#14b8a630",
    badge: "LIVE",
    badgeColor: "var(--accent-teal)",
    category: "operations",
  },
  {
    href: "/workspace/stock/counts",
    icon: "M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 1 4 0H9zM9 12h6M9 16h4",
    label: "Physical Stock Count",
    sub: "2 active batches • 1 awaiting approval",
    color: "var(--accent-amber)",
    bg: "#f59e0b15",
    border: "#f59e0b30",
    badge: "1 PENDING",
    badgeColor: "var(--status-red)",
    category: "operations",
  },
  {
    href: "/workspace/stock/returns",
    icon: "M3 2v6h6M21 12A9 9 0 0 0 6 5.3L3 8M21 22v-6h-6M3 12a9 9 0 0 0 15 6.7l3-2.7",
    label: "Customer Returns",
    sub: "3 returns awaiting classification",
    color: "var(--status-blue)",
    bg: "#3b82f615",
    border: "#3b82f630",
    badge: "ACTION NEEDED",
    badgeColor: "var(--status-orange)",
    category: "operations",
  },
  {
    href: "/workspace/stock/exceptions",
    icon: "M12 9v4m0 4h.01M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5",
    label: "Stock Exceptions",
    sub: "2 critical • 2 medium severity",
    color: "var(--status-red)",
    bg: "#ef444415",
    border: "#ef444430",
    badge: "2 CRITICAL",
    badgeColor: "var(--status-red)",
    category: "operations",
  },
];

interface KpiData {
  label: string;
  value: string;
  sub: string;
  color: string;
  link: string;
  tooltip: string;
}

const KPI_TILES: KpiData[] = [
  { label: "Total SKUs",         value: "1,284",  sub: "Active in WH01",           color: "var(--text-primary)", link: "/workspace/stock/inventory", tooltip: "Click to view full inventory catalog" },
  { label: "Pick Tasks Today",   value: "47",     sub: "12 Completed • 35 Pending", color: "var(--accent-teal)",   link: "/workspace/stock/reservations", tooltip: "Click to open active order picking queue" },
  { label: "Stock Reservations", value: "238",    sub: "Units locked for orders",   color: "var(--accent-amber)",  link: "/workspace/stock/reservations", tooltip: "Customer orders holding active stock" },
  { label: "Restock Alerts",     value: "8",      sub: "Below safety threshold",    color: "var(--status-red)",    link: "/workspace/stock/inventory", tooltip: "SKUs needing urgent reorder from supplier" },
  { label: "GRN Received Today", value: "3",      sub: "2,340 units inbound",       color: "var(--status-green)",  link: "/workspace/stock/inbound", tooltip: "Click to view Inbound & Receiving log" },
  { label: "Quarantine Lots",    value: "2",      sub: "Awaiting QC clearance",     color: "var(--status-yellow)", link: "/workspace/stock/returns", tooltip: "Reverse logistics lots awaiting classification" },
];

interface ActivityEvent {
  id: string;
  time: string;
  sku: string;
  text: string;
  color: string;
  icon: string;
  href: string;
}

const RECENT_ACTIVITIES: ActivityEvent[] = [
  { id: "1", time: "11:20 AM", sku: "ARG-OIL-100", text: "Argan Moisture Hair Oil — dispatched 38 bottles for #ORD-2024-8842", color: "var(--status-red)", icon: "↓", href: "/workspace/stock/activity" },
  { id: "2", time: "10:45 AM", sku: "KRT-SER-250", text: "Keratin Smooth Serum — GRN receipt of 1,440 bottles recorded at Bay 03", color: "var(--status-green)", icon: "↑", href: "/workspace/stock/inbound" },
  { id: "3", time: "10:15 AM", sku: "ARG-OIL-100", text: "Collection shortage logged for ARG-OIL-100 • Slip #RS-402 filed to Owner", color: "var(--status-orange)", icon: "⚠", href: "/workspace/stock/exceptions" },
  { id: "4", time: "09:30 AM", sku: "ARG-OIL-100", text: "RMA-2024-0142 • 24 units received from Salon Elegance, Kandy Hub", color: "var(--status-blue)", icon: "↺", href: "/workspace/stock/returns" },
  { id: "5", time: "09:15 AM", sku: "CNT-W42",     text: "Cycle Count Audit #CNT-2024-W42 submitted with dual-witness sign-off", color: "var(--accent-teal)", icon: "✓", href: "/workspace/stock/counts" },
];

export default function StockDashboard() {
  const [filterQuery, setFilterQuery] = useState("");
  const [activeFilterCategory, setActiveFilterCategory] = useState<"all" | "inbound" | "shortage" | "returns">("all");

  const filteredActivities = RECENT_ACTIVITIES.filter((a) => {
    if (activeFilterCategory === "inbound" && a.icon !== "↑") return false;
    if (activeFilterCategory === "shortage" && a.icon !== "⚠") return false;
    if (activeFilterCategory === "returns" && a.icon !== "↺") return false;
    if (!filterQuery) return true;
    return a.text.toLowerCase().includes(filterQuery.toLowerCase()) || a.sku.toLowerCase().includes(filterQuery.toLowerCase());
  });

  return (
    <div style={{ height: "100%", overflowY: "auto", background: "var(--bg-base)", padding: "20px" }}>

      {/* ------ Page Header --------------------------------------------------------------------------------------------- */}
      <div style={{ marginBottom: 20 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
          <span className="live-dot" />
          <span style={{ fontSize: 11, color: "var(--accent-teal)", fontWeight: 700 }}>
            Live • Colombo Central DC • WH01 • Shift A (Telemetry Synced)
          </span>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
          <div>
            <h1 style={{ fontSize: 26, fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.025em" }}>
              Stock Manager Dashboard
            </h1>
            <p style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 2 }}>
              Real-time overview of warehouse operations, inventory health, and outstanding actions.
            </p>
          </div>

          <div style={{ display: "flex", gap: 8 }}>
            <Link href="/workspace/stock/inventory" className="btn btn-navy" style={{ padding: "8px 14px", textDecoration: "none" }}>
              📦 Open Inventory Catalog
            </Link>
            <Link href="/workspace/stock/inbound" className="btn btn-teal" style={{ padding: "8px 14px", textDecoration: "none" }}>
              + Receive Inbound Stock
            </Link>
          </div>
        </div>
      </div>

      {/* ------ Interactive KPI Tiles (Clickable to Direct Modules) ------ */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 12, marginBottom: 26 }}>
        {KPI_TILES.map((tile) => (
          <Link
            key={tile.label}
            href={tile.link}
            title={tile.tooltip}
            style={{ textDecoration: "none" }}
          >
            <div className="stat-card" style={{ cursor: "pointer", height: "100%" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div className="stat-card-label">{tile.label}</div>
                <span style={{ fontSize: 11, color: "var(--text-muted)" }}>↗</span>
              </div>
              <div style={{ fontSize: 26, fontWeight: 800, color: tile.color, lineHeight: 1.1, marginTop: 4 }}>
                {tile.value}
              </div>
              <div style={{ fontSize: 10.5, color: "var(--text-muted)", marginTop: 4 }}>
                {tile.sub}
              </div>
            </div>
          </Link>
        ))}
      </div>

      {/* ------ Operations Quick Access Cards --------------------------------------- */}
      <div style={{ marginBottom: 24 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: "0.1em", color: "var(--text-disabled)", textTransform: "uppercase" }}>
            OPERATIONS — QUICK ACCESS
          </div>
          <span style={{ fontSize: 11, color: "var(--text-muted)" }}>Click any card to inspect full operational details</span>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 14 }}>
          {QUICK_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              style={{
                background: link.bg,
                border: `1px solid ${link.border}`,
                borderRadius: 12, padding: "18px 20px",
                textDecoration: "none",
                display: "block",
                transition: "all 0.15s ease",
              }}
              className="quick-link-card"
            >
              <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                  <div style={{
                    width: 44, height: 44, borderRadius: 10,
                    background: `${link.color}20`, border: `1px solid ${link.color}40`,
                    display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
                  }}>
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={link.color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d={link.icon}/>
                    </svg>
                  </div>
                  <div>
                    <div style={{ fontSize: 15.5, fontWeight: 800, color: "var(--text-primary)", marginBottom: 4 }}>
                      {link.label}
                    </div>
                    <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                      {link.sub}
                    </div>
                  </div>
                </div>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
                  <span style={{
                    background: `${link.badgeColor}20`, color: link.badgeColor,
                    border: `1px solid ${link.badgeColor}40`,
                    borderRadius: 6, padding: "2px 8px",
                    fontSize: 10, fontWeight: 800, letterSpacing: "0.07em",
                  }}>
                    {link.badge}
                  </span>
                  <span style={{ fontSize: 18, color: link.color }}>→</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* ------ Interactive Recent Activity Feed --------------------------- */}
      <div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: "0.1em", color: "var(--text-disabled)", textTransform: "uppercase" }}>
            RECENT ACTIVITY STREAM
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            {[
              { id: "all", label: "All Events" },
              { id: "inbound", label: "Inbound (GRN)" },
              { id: "shortage", label: "Shortages" },
              { id: "returns", label: "Returns (RMA)" },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveFilterCategory(tab.id as any)}
                style={{
                  background: activeFilterCategory === tab.id ? "var(--accent-teal)" : "var(--bg-card)",
                  color: activeFilterCategory === tab.id ? "#ffffff" : "var(--text-secondary)",
                  border: `1px solid ${activeFilterCategory === tab.id ? "var(--accent-teal)" : "var(--border)"}`,
                  padding: "4px 10px", borderRadius: 6, fontSize: 11.5, fontWeight: 600, cursor: "pointer",
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="card" style={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 10, overflow: "hidden" }}>
          {filteredActivities.map((ev, i) => (
            <Link
              key={ev.id}
              href={ev.href}
              style={{
                display: "flex", alignItems: "center", gap: 14,
                padding: "12px 16px",
                borderBottom: i < filteredActivities.length - 1 ? "1px solid var(--border-subtle)" : "none",
                textDecoration: "none",
                transition: "background 0.1s",
              }}
              onMouseEnter={(e) => (e.currentTarget.style.background = "var(--bg-card-hover)")}
              onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
            >
              <span style={{
                width: 26, height: 26, borderRadius: 99,
                background: `${ev.color}20`, color: ev.color,
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: 12, fontWeight: 800, flexShrink: 0,
              }}>{ev.icon}</span>

              <span style={{ fontSize: 11.5, color: "var(--text-muted)", flexShrink: 0, width: "65px" }}>
                {ev.time}
              </span>

              <span style={{ fontSize: 12.5, color: "var(--text-secondary)", flex: 1 }}>
                {ev.text}
              </span>

              <span className="monospace" style={{ fontSize: 11, color: "var(--accent-teal)", fontWeight: 700 }}>
                {ev.sku}
              </span>

              <span style={{ fontSize: 12, color: "var(--text-muted)" }}>→</span>
            </Link>
          ))}
        </div>
      </div>

      <style>{`
        .quick-link-card:hover {
          transform: translateY(-2px);
          box-shadow: 0 8px 24px rgba(0,0,0,0.15);
        }
      `}</style>
    </div>
  );
}

