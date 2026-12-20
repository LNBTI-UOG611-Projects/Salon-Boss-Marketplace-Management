"use client";

import { useState } from "react";
import Link from "next/link";

export default function GoalHistoryAnalyticsPage() {
  const [selectedQuarter, setSelectedQuarter] = useState("Q3 2024 (Jul - Sep)");

  const historicalGoals = [
    {
      quarter: "Q3 2024",
      title: "Warehouse Inventory Physical Re-count (Zone A, B, C)",
      target: "4,800 Units",
      achieved: "4,800 Units (100%)",
      status: "Achieved",
      statusColor: "#16a34a",
      signedBy: "Main Owner",
    },
    {
      quarter: "Q3 2024",
      title: "Order Staging Time Reduction (< 15 mins/order)",
      target: "15 mins",
      achieved: "12.4 mins",
      status: "Exceeded Target",
      statusColor: "#0d9488",
      signedBy: "Operations Lead",
    },
    {
      quarter: "Q2 2024",
      title: "Quarantine Stock Resolution within 48 Hours",
      target: "98% Compliance",
      achieved: "97.4% Compliance",
      status: "Satisfactory",
      statusColor: "#16a34a",
      signedBy: "QC Lead & Owner",
    },
    {
      quarter: "Q2 2024",
      title: "Zero Transit Packaging Shortage on Courier Handover",
      target: "0 Shortages",
      achieved: "2 Shortages Logged",
      status: "Audit Closed",
      statusColor: "#d97706",
      signedBy: "Main Owner",
    },
  ];

  const visibleGoals = historicalGoals.filter((goal) => {
    if (selectedQuarter === "FY 2023 Full Year") return goal.quarter.includes("2023");
    return goal.quarter === selectedQuarter.slice(0, 7);
  });

  return (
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
            <span style={{ color: "var(--accent-teal)" }}>GOAL HISTORY &amp; ANALYTICS</span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: "var(--status-green)", fontWeight: 700 }}>
            <span className="live-dot" />
            <span>Historical Ledger Verified</span>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
          <div>
            <h1 style={{ fontSize: 24, fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.02em" }}>
              Goal History &amp; Analytics
            </h1>
            <p style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 2 }}>
              Historical review of completed shift targets, quarterly SLA evaluations, and audit sign-offs.
            </p>
          </div>

          <div style={{ display: "flex", gap: 8 }}>
            <select
              value={selectedQuarter}
              onChange={(e) => setSelectedQuarter(e.target.value)}
              className="input-base"
              style={{ padding: "8px 12px", fontSize: 12.5 }}
            >
              <option>Q3 2024 (Jul - Sep)</option>
              <option>Q2 2024 (Apr - Jun)</option>
              <option>Q1 2024 (Jan - Mar)</option>
              <option>FY 2023 Full Year</option>
            </select>
          </div>
        </div>

        {/* ── Historical Performance Cards ───────────── */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 14, marginTop: 14 }}>
          <div className="stat-card">
            <div className="stat-card-label">HISTORICAL COMPLETION RATE</div>
            <div style={{ fontSize: 28, fontWeight: 800, color: "var(--status-green)", marginTop: 4 }}>
              96.8%
            </div>
            <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>Across last 4 quarters</div>
          </div>

          <div className="stat-card">
            <div className="stat-card-label">GOALS IN SELECTED PERIOD</div>
            <div style={{ fontSize: 28, fontWeight: 800, color: "var(--text-primary)", marginTop: 4 }}>
              {visibleGoals.length} Targets
            </div>
            <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>{selectedQuarter}</div>
          </div>

          <div className="stat-card">
            <div className="stat-card-label">SLA COMPLIANCE SCORE</div>
            <div style={{ fontSize: 28, fontWeight: 800, color: "var(--accent-teal)", marginTop: 4 }}>
              A+ Grade
            </div>
            <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>Zero severe compliance breaches</div>
          </div>
        </div>
      </div>

      {/* ── Table ───────────────────────────────────── */}
      <div style={{ flex: 1, overflowY: "auto", padding: "20px" }}>
        <div style={{ background: "var(--bg-surface)", border: "1px solid var(--border)", borderRadius: 10, overflow: "hidden" }}>
          <table className="bossone-table">
            <thead>
              <tr>
                <th>Quarter / Cycle</th>
                <th>Goal Target Title</th>
                <th>Target Metric</th>
                <th>Achieved Result</th>
                <th>Status</th>
                <th>Executive Sign-Off</th>
              </tr>
            </thead>
            <tbody>
              {visibleGoals.map((g, idx) => (
                <tr key={idx}>
                  <td>
                    <span style={{ fontWeight: 800, color: "var(--text-primary)" }}>{g.quarter}</span>
                  </td>
                  <td>
                    <div style={{ fontWeight: 700, color: "var(--text-primary)" }}>{g.title}</div>
                  </td>
                  <td>
                    <span style={{ color: "var(--text-secondary)" }}>{g.target}</span>
                  </td>
                  <td>
                    <span style={{ fontWeight: 800, color: g.statusColor }}>{g.achieved}</span>
                  </td>
                  <td>
                    <span style={{
                      background: `${g.statusColor}18`, color: g.statusColor,
                      border: `1px solid ${g.statusColor}40`,
                      padding: "3px 8px", borderRadius: 4, fontSize: 11, fontWeight: 700,
                    }}>
                      {g.status}
                    </span>
                  </td>
                  <td>
                    <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>✓ {g.signedBy}</span>
                  </td>
                </tr>
              ))}
              {visibleGoals.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ textAlign: "center", padding: 28, color: "var(--text-muted)" }}>
                    No archived goal records are available for {selectedQuarter} in this demo.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

