"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { warehouseApi, type WarehouseDashboardDto } from "@/lib/warehouse-api";

function formatTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function activityVisual(type: WarehouseDashboardDto["activities"][number]["type"]) {
  switch (type) {
    case "inbound":
      return { color: "var(--status-green)", icon: "↑" };
    case "shortage":
      return { color: "var(--status-orange)", icon: "⚠" };
    case "returns":
      return { color: "var(--status-blue)", icon: "↺" };
    case "dispatch":
      return { color: "var(--status-red)", icon: "↓" };
    default:
      return { color: "var(--accent-teal)", icon: "✓" };
  }
}

export default function StockDashboard() {
  const [data, setData] = useState<WarehouseDashboardDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeFilterCategory, setActiveFilterCategory] = useState<"all" | "inbound" | "shortage" | "returns">("all");

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await warehouseApi.dashboard();
      setData(res);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const kpis = data?.kpis;
  const qc = data?.quickCards;

  const kpiTiles = [
    {
      label: "Total SKUs",
      value: kpis ? kpis.totalSkus.toLocaleString() : "—",
      sub: kpis ? `${kpis.trackedSkus} tracked in WH01` : "Loading...",
      color: "var(--text-primary)",
      link: "/workspace/stock/inventory",
      tooltip: "Click to view full inventory catalog",
    },
    {
      label: "Pick Tasks Today",
      value: kpis ? String(kpis.pickTasksTotal) : "—",
      sub: kpis ? `${kpis.pickTasksCompleted} Completed • ${kpis.pickTasksPending} Pending` : "Loading...",
      color: "var(--accent-teal)",
      link: "/workspace/stock/reservations",
      tooltip: "Click to open active order picking queue",
    },
    {
      label: "Stock Reservations",
      value: kpis ? kpis.reservedUnits.toLocaleString() : "—",
      sub: "Units locked for open orders",
      color: "var(--accent-amber)",
      link: "/workspace/stock/reservations",
      tooltip: "Customer orders holding active stock",
    },
    {
      label: "Restock Alerts",
      value: kpis ? String(kpis.restockAlerts) : "—",
      sub: "Below safety threshold",
      color: "var(--status-red)",
      link: "/workspace/stock/inventory",
      tooltip: "SKUs needing urgent reorder from supplier",
    },
    {
      label: "GRN Received Today",
      value: kpis ? String(kpis.grnCountToday) : "—",
      sub: kpis ? `${kpis.grnUnitsToday.toLocaleString()} units inbound` : "Loading...",
      color: "var(--status-green)",
      link: "/workspace/stock/inbound",
      tooltip: "Click to view Inbound & Receiving log",
    },
    {
      label: "Quarantine Lots",
      value: kpis ? String(kpis.quarantineLots) : "—",
      sub: kpis ? `${kpis.quarantineUnits} units awaiting QC` : "Loading...",
      color: "var(--status-yellow)",
      link: "/workspace/stock/lots?quarantine=1",
      tooltip: "SKUs held in warehouse quarantine awaiting QC clearance",
    },
  ];

  const quickLinks = [
    {
      href: "/workspace/stock/activity",
      icon: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zm0-6v-4l3-3",
      label: "Stock Activity History",
      sub: qc ? `Immutable audit ledger • ${qc.movementsToday} events today` : "Immutable audit ledger",
      color: "var(--accent-teal)",
      bg: "#14b8a615",
      border: "#14b8a630",
      badge: "LIVE",
      badgeColor: "var(--accent-teal)",
    },
    {
      href: "/workspace/stock/counts",
      icon: "M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 1 4 0H9zM9 12h6M9 16h4",
      label: "Physical Stock Count",
      sub: qc ? `${qc.activeCountBatches} active drafts • ${qc.pendingApprovalBatches} awaiting approval` : "Cycle audit batches",
      color: "var(--accent-amber)",
      bg: "#f59e0b15",
      border: "#f59e0b30",
      badge: qc ? `${qc.pendingApprovalBatches} PENDING` : "AUDITS",
      badgeColor: "var(--status-red)",
    },
    {
      href: "/workspace/stock/returns",
      icon: "M3 2v6h6M21 12A9 9 0 0 0 6 5.3L3 8M21 22v-6h-6M3 12a9 9 0 0 0 15 6.7l3-2.7",
      label: "Customer Returns",
      sub: qc ? `${qc.returnsAwaitingClassification} returns awaiting classification` : "Reverse logistics queue",
      color: "var(--status-blue)",
      bg: "#3b82f615",
      border: "#3b82f630",
      badge: qc && qc.returnsAwaitingClassification > 0 ? "ACTION NEEDED" : "CLEAR",
      badgeColor: qc && qc.returnsAwaitingClassification > 0 ? "var(--status-orange)" : "var(--status-green)",
    },
    {
      href: "/workspace/stock/exceptions",
      icon: "M12 9v4m0 4h.01M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5",
      label: "Stock Exceptions",
      sub: qc ? `${qc.criticalExceptions} high/critical • ${qc.mediumExceptions} medium severity` : "Warehouse exceptions",
      color: "var(--status-red)",
      bg: "#ef444415",
      border: "#ef444430",
      badge: qc ? `${qc.criticalExceptions} CRITICAL` : "ALERTS",
      badgeColor: "var(--status-red)",
    },
  ];

  const filteredActivities = (data?.activities ?? []).filter((a) => {
    if (activeFilterCategory === "all") return true;
    return a.type === activeFilterCategory;
  });

  return (
    <div style={{ height: "100%", overflowY: "auto", background: "var(--bg-base)", padding: "20px" }}>
      {/* Page Header */}
      <div style={{ marginBottom: 20 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
          <span className="live-dot" />
          <span style={{ fontSize: 11, color: "var(--accent-teal)", fontWeight: 700 }}>
            Live • {data?.hub ?? "Colombo Central DC • WH01"} • PostgreSQL Connected
          </span>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 12, flexWrap: "wrap" }}>
          <div>
            <h1 style={{ fontSize: 26, fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.025em" }}>
              Stock Manager Dashboard
            </h1>
            <p style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 2 }}>
              Real-time overview of warehouse operations, inventory health, and outstanding actions.
            </p>
          </div>

          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" onClick={() => void load()} className="btn btn-ghost" style={{ padding: "8px 12px" }}>
              ↻ Refresh
            </button>
            <Link href="/workspace/stock/inventory" className="btn btn-navy" style={{ padding: "8px 14px", textDecoration: "none" }}>
              📦 Open Inventory Catalog
            </Link>
            <Link href="/workspace/stock/inbound" className="btn btn-teal" style={{ padding: "8px 14px", textDecoration: "none" }}>
              + Receive Inbound Stock
            </Link>
          </div>
        </div>
      </div>

      {error && (
        <div style={{ padding: "12px 16px", marginBottom: 16, borderRadius: 10, background: "#ef444418", border: "1px solid #ef444440", color: "var(--status-red)", fontSize: 12.5, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span>Unable to load live dashboard: {error}</span>
          <button type="button" onClick={() => void load()} className="btn btn-ghost" style={{ fontSize: 11.5 }}>Retry</button>
        </div>
      )}

      {/* Interactive KPI Tiles */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))", gap: 12, marginBottom: 26 }}>
        {kpiTiles.map((tile) => (
          <Link key={tile.label} href={tile.link} title={tile.tooltip} style={{ textDecoration: "none" }}>
            <div className="stat-card" style={{ cursor: "pointer", height: "100%" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div className="stat-card-label">{tile.label}</div>
                <span style={{ fontSize: 11, color: "var(--text-muted)" }}>↗</span>
              </div>
              <div style={{ fontSize: 26, fontWeight: 800, color: tile.color, lineHeight: 1.1, marginTop: 4 }}>
                {tile.value}
              </div>
              <div style={{ fontSize: 10.5, color: "var(--text-muted)", marginTop: 4 }}>{tile.sub}</div>
            </div>
          </Link>
        ))}
      </div>

      {/* Operations Quick Access Cards */}
      <div style={{ marginBottom: 24 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: "0.1em", color: "var(--text-disabled)", textTransform: "uppercase" }}>
            OPERATIONS — QUICK ACCESS
          </div>
          <span style={{ fontSize: 11, color: "var(--text-muted)" }}>Click any card to inspect live operational queues</span>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 14 }}>
          {quickLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              style={{
                background: link.bg,
                border: `1px solid ${link.border}`,
                borderRadius: 12,
                padding: "18px 20px",
                textDecoration: "none",
                display: "block",
                transition: "all 0.15s ease",
              }}
              className="quick-link-card"
            >
              <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                  <div
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 10,
                      background: `${link.color}20`,
                      border: `1px solid ${link.color}40`,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={link.color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d={link.icon} />
                    </svg>
                  </div>
                  <div>
                    <div style={{ fontSize: 15.5, fontWeight: 800, color: "var(--text-primary)", marginBottom: 4 }}>
                      {link.label}
                    </div>
                    <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{link.sub}</div>
                  </div>
                </div>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
                  <span
                    style={{
                      background: `${link.badgeColor}20`,
                      color: link.badgeColor,
                      border: `1px solid ${link.badgeColor}40`,
                      borderRadius: 6,
                      padding: "2px 8px",
                      fontSize: 10,
                      fontWeight: 800,
                      letterSpacing: "0.07em",
                    }}
                  >
                    {link.badge}
                  </span>
                  <span style={{ fontSize: 18, color: link.color }}>→</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* Live Recent Activity Feed */}
      <div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, flexWrap: "wrap", gap: 8 }}>
          <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: "0.1em", color: "var(--text-disabled)", textTransform: "uppercase" }}>
            RECENT ACTIVITY STREAM (LIVE LEDGER)
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            {(
              [
                { id: "all", label: "All Events" },
                { id: "inbound", label: "Inbound (GRN)" },
                { id: "shortage", label: "Exceptions" },
                { id: "returns", label: "Returns (RMA)" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveFilterCategory(tab.id)}
                style={{
                  background: activeFilterCategory === tab.id ? "var(--accent-teal)" : "var(--bg-card)",
                  color: activeFilterCategory === tab.id ? "#ffffff" : "var(--text-secondary)",
                  border: `1px solid ${activeFilterCategory === tab.id ? "var(--accent-teal)" : "var(--border)"}`,
                  padding: "4px 10px",
                  borderRadius: 6,
                  fontSize: 11.5,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="card" style={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 10, overflow: "hidden" }}>
          {loading && !data ? (
            <div style={{ padding: 24, textAlign: "center", color: "var(--text-muted)", fontSize: 12.5 }}>
              Loading live warehouse activity...
            </div>
          ) : filteredActivities.length === 0 ? (
            <div style={{ padding: 24, textAlign: "center", color: "var(--text-muted)", fontSize: 12.5 }}>
              No matching stock events in this category yet.
            </div>
          ) : (
            filteredActivities.map((ev, i) => {
              const vis = activityVisual(ev.type);
              return (
                <Link
                  key={ev.id}
                  href={ev.href}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 14,
                    padding: "12px 16px",
                    borderBottom: i < filteredActivities.length - 1 ? "1px solid var(--border-subtle)" : "none",
                    textDecoration: "none",
                    transition: "background 0.1s",
                  }}
                >
                  <span
                    style={{
                      width: 26,
                      height: 26,
                      borderRadius: 99,
                      background: `${vis.color}20`,
                      color: vis.color,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 12,
                      fontWeight: 800,
                      flexShrink: 0,
                    }}
                  >
                    {vis.icon}
                  </span>

                  <span style={{ fontSize: 11.5, color: "var(--text-muted)", flexShrink: 0, width: 65 }}>
                    {formatTime(ev.at)}
                  </span>

                  <span style={{ fontSize: 12.5, color: "var(--text-secondary)", flex: 1 }}>
                    {ev.text}
                  </span>

                  <span className="monospace" style={{ fontSize: 11, color: "var(--accent-teal)", fontWeight: 700 }}>
                    {ev.sku}
                  </span>

                  <span style={{ fontSize: 12, color: "var(--text-muted)" }}>→</span>
                </Link>
              );
            })
          )}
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
