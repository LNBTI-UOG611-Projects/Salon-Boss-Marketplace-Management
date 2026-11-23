"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import PerformanceGoalsPanel from "@/components/stock/PerformanceGoalsPanel";
import GoalHistoryPanel from "@/components/stock/GoalHistoryPanel";

type AnalyticsView = "reports" | "performance" | "history";

function StockReportsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedView = searchParams.get("view");
  const [activeView, setActiveView] = useState<AnalyticsView>(
    requestedView === "performance" || requestedView === "history" ? requestedView : "reports",
  );
  const [reportRange, setReportRange] = useState("This Month (Oct 2024)");
  const [exporting, setExporting] = useState(false);

  const selectView = (view: AnalyticsView) => {
    setActiveView(view);
    router.replace(view === "reports" ? "/workspace/stock/reports" : `/workspace/stock/reports?view=${view}`, { scroll: false });
  };

  const handleExport = () => {
    setExporting(true);
    setTimeout(() => setExporting(false), 2000);
  };

  const reports = [
    {
      title: "Warehouse Stock Turn & Velocity Report",
      code: "RPT-WMS-01",
      desc: "Fast moving vs slow moving SKUs, reorder cycle frequencies, and days-on-hand.",
      frequency: "Daily / Shift Closing",
      format: "PDF / CSV",
      lastGenerated: "Today 10:30 AM",
    },
    {
      title: "Wholesale Master Pack Discrepancy & Damaged Audit",
      code: "RPT-WMS-02",
      desc: "Detailed ledger of damaged seals, crushed cartons, transit losses, and write-offs.",
      frequency: "Weekly",
      format: "PDF / Excel",
      lastGenerated: "22 Oct 2024",
    },
    {
      title: "Customer Return & RMA Intake Reconciliation",
      code: "RPT-WMS-03",
      desc: "Breakdown of reverse logistics: Restock vs Quarantine vs Damaged with Accountant credit notes.",
      frequency: "Monthly",
      format: "PDF / CSV",
      lastGenerated: "01 Oct 2024",
    },
    {
      title: "Stock Picker & Packing Station Accuracy Telemetry",
      code: "RPT-WMS-04",
      desc: "Shift A and Shift B collection errors, shortage slip logs, and WMS dock audit rate.",
      frequency: "Weekly",
      format: "PDF",
      lastGenerated: "21 Oct 2024",
    },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0, background: "var(--bg-base)" }}>
      <div role="tablist" aria-label="Reports and analytics sections" style={{ display: "flex", gap: 8, padding: "12px 20px 0", background: "var(--bg-surface)", borderBottom: "1px solid var(--border)", flexShrink: 0 }}>
        {([
          ["reports", "Stock reports"],
          ["performance", "Performance & goals"],
          ["history", "Goal history"],
        ] as const).map(([view, label]) => (
          <button
            key={view}
            type="button"
            role="tab"
            aria-selected={activeView === view}
            onClick={() => selectView(view)}
            style={{ padding: "9px 14px", border: `1px solid ${activeView === view ? "var(--accent-teal)" : "var(--border)"}`, borderBottom: activeView === view ? "2px solid var(--accent-teal)" : "1px solid var(--border)", borderRadius: "8px 8px 0 0", background: activeView === view ? "var(--bg-base)" : "var(--bg-surface)", color: activeView === view ? "var(--accent-teal)" : "var(--text-primary)", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
          >
            {label}
          </button>
        ))}
      </div>

      <div style={{ flex: 1, minHeight: 0, overflow: "hidden" }}>
      {activeView === "performance" ? <PerformanceGoalsPanel /> : activeView === "history" ? <GoalHistoryPanel /> : (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", background: "var(--bg-base)" }}>
      {/* ── Page Header ─────────────────────────────── */}
      <div style={{
        padding: "16px 20px 14px",
        borderBottom: "1px solid var(--border)",
        background: "var(--bg-surface)",
        flexShrink: 0,
      }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, fontWeight: 700, color: "var(--text-muted)" }}>
            <span>BOSSONE.LK</span>
            <span>›</span>
            <span>REPORTS &amp; AUDITS</span>
            <span>›</span>
            <span style={{ color: "var(--accent-teal)" }}>STOCK REPORTS &amp; ANALYTICS</span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: "var(--status-green)", fontWeight: 700 }}>
            <span className="live-dot" />
            <span>Telemetry Ready: Port WH01-DB</span>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
          <div>
            <h1 style={{ fontSize: 24, fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.02em" }}>
              Stock Reports &amp; Analytics
            </h1>
            <p style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 2 }}>
              Generate, download, and review warehouse performance, inventory turnover, and discrepancy audits.
            </p>
          </div>

          <div style={{ display: "flex", gap: 8 }}>
            <select
              value={reportRange}
              onChange={(e) => setReportRange(e.target.value)}
              className="input-base"
              style={{ padding: "8px 12px", fontSize: 12.5 }}
            >
              <option>Today (Shift A)</option>
              <option>This Week</option>
              <option>This Month (Oct 2024)</option>
              <option>Previous Quarter</option>
            </select>

            <button
              onClick={handleExport}
              className="btn btn-navy"
              style={{ padding: "8px 16px" }}
            >
              {exporting ? "Generating..." : "↓ Export All Reports"}
            </button>
          </div>
        </div>

        {/* ── KPI Row ────────────────────────────────── */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 14, marginTop: 14 }}>
          <div className="stat-card">
            <div className="stat-card-label">TOTAL STOCK VALUE</div>
            <div style={{ fontSize: 26, fontWeight: 800, color: "var(--accent-teal)", marginTop: 4 }}>
              LKR 46.8M
            </div>
            <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>Across 1,248 active SKUs</div>
          </div>

          <div className="stat-card">
            <div className="stat-card-label">MONTHLY TURNOVER RATE</div>
            <div style={{ fontSize: 26, fontWeight: 800, color: "var(--text-primary)", marginTop: 4 }}>
              4.8×
            </div>
            <div style={{ fontSize: 11, color: "var(--status-green)", marginTop: 4 }}>+0.6× vs last month</div>
          </div>

          <div className="stat-card">
            <div className="stat-card-label">PICK ACCURACY RATE</div>
            <div style={{ fontSize: 26, fontWeight: 800, color: "var(--status-green)", marginTop: 4 }}>
              99.2%
            </div>
            <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>Shift A &amp; B verified</div>
          </div>

          <div className="stat-card">
            <div className="stat-card-label">NET MONTHLY SHRINKAGE</div>
            <div style={{ fontSize: 26, fontWeight: 800, color: "var(--status-red)", marginTop: 4 }}>
              0.04%
            </div>
            <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>Well within 0.15% SLA cap</div>
          </div>
        </div>
      </div>

      {/* ── Reports Grid ────────────────────────────── */}
      <div style={{ flex: 1, overflowY: "auto", padding: "20px" }}>
        <div style={{ fontSize: 12, fontWeight: 800, color: "var(--text-muted)", letterSpacing: "0.08em", marginBottom: 12 }}>
          OFFICIAL AUDIT &amp; TELEMETRY REPORTS
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
          {reports.map((rpt) => (
            <div
              key={rpt.code}
              style={{
                background: "var(--bg-surface)", border: "1px solid var(--border)",
                borderRadius: 10, padding: "18px", boxShadow: "var(--shadow-card)",
                display: "flex", flexDirection: "column", justifyContent: "space-between",
              }}
            >
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
                  <span className="monospace" style={{ fontSize: 11, fontWeight: 800, color: "var(--accent-teal)" }}>
                    {rpt.code}
                  </span>
                  <span style={{ fontSize: 10.5, fontWeight: 700, background: "var(--bg-input)", color: "var(--text-muted)", padding: "2px 8px", borderRadius: 4 }}>
                    {rpt.format}
                  </span>
                </div>

                <div style={{ fontSize: 15, fontWeight: 800, color: "var(--text-primary)", marginBottom: 6 }}>
                  {rpt.title}
                </div>
                <p style={{ fontSize: 12.5, color: "var(--text-muted)", lineHeight: 1.5 }}>
                  {rpt.desc}
                </p>
              </div>

              <div style={{ marginTop: 16, borderTop: "1px solid var(--border)", paddingTop: 12, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                  Frequency: <strong>{rpt.frequency}</strong> · Generated: {rpt.lastGenerated}
                </div>

                <button className="btn btn-navy" style={{ padding: "6px 12px", fontSize: 11.5 }}>
                  ↓ Download
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
      )}
      </div>
    </div>
  );
}

export default function StockReportsPage() {
  return (
    <Suspense fallback={<div style={{ height: "100%", background: "var(--bg-base)" }} />}>
      <StockReportsContent />
    </Suspense>
  );
}

