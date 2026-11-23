"use client";

import { useState } from "react";

export default function PerformanceGoalsPage() {
  const [selectedGoal, setSelectedGoal] = useState<"GOL-1" | "GOL-2" | "GOL-3">("GOL-3");
  const [showSyncNotification, setShowSyncNotification] = useState(false);

  const handleSyncLog = () => {
    setShowSyncNotification(true);
    setTimeout(() => setShowSyncNotification(false), 3000);
  };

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
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <h1 style={{ fontSize: 24, fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.02em" }}>
              My Assigned Goals
            </h1>
            <span style={{
              background: "#0b1e36", color: "#38bdf8",
              fontSize: 11, fontWeight: 800, padding: "2px 8px", borderRadius: 4,
            }}>
              🔒 Assigned by Main Owner · Read-Only
            </span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: "var(--status-green)", fontWeight: 700 }}>
              <span className="live-dot" />
              <span>Telemetry Synced · Today, 11:45 AM</span>
            </div>
            <button
              onClick={handleSyncLog}
              className="btn btn-ghost"
              style={{ padding: "6px 12px", fontSize: 11.5 }}
            >
              🔄 Sync Log
            </button>
          </div>
        </div>

        <p style={{ fontSize: 13, color: "var(--text-muted)" }}>
          View your targets and progress across active shift assignments.
        </p>

        {/* ── Goal KPI Summary Tiles ─────────────────── */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 14, marginTop: 14 }}>
          <div className="stat-card">
            <div className="stat-card-label">ACTIVE GOALS</div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 4 }}>
              <span style={{ fontSize: 30, fontWeight: 800, color: "var(--text-primary)", lineHeight: 1 }}>4</span>
              <span style={{ fontSize: 13, color: "var(--text-muted)", fontWeight: 600 }}>Assigned Targets</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 6 }}>
              <span style={{ fontSize: 11, color: "var(--status-green)", fontWeight: 700 }}>● 2 on track</span>
              <span style={{ fontSize: 11, color: "var(--accent-amber)", fontWeight: 700 }}>● 2 at risk</span>
            </div>
          </div>

          <div className="stat-card" style={{ borderLeft: "4px solid var(--status-green)" }}>
            <div className="stat-card-label">COMPLETED GOALS</div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 4 }}>
              <span style={{ fontSize: 30, fontWeight: 800, color: "var(--status-green)", lineHeight: 1 }}>8</span>
              <span style={{ fontSize: 13, color: "var(--text-muted)", fontWeight: 600 }}>Achieved Targets</span>
            </div>
            <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 6 }}>
              Achieved this quarter (100% verified) · Zero discrepancies
            </div>
          </div>

          <div className="stat-card" style={{ borderLeft: "4px solid var(--accent-amber)" }}>
            <div className="stat-card-label">NEEDS ATTENTION</div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 4 }}>
              <span style={{ fontSize: 30, fontWeight: 800, color: "var(--accent-amber)", lineHeight: 1 }}>2</span>
              <span style={{ fontSize: 13, color: "var(--text-muted)", fontWeight: 600 }}>Critical Threshold</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 6, fontSize: 11 }}>
              <span style={{ color: "var(--status-red)", fontWeight: 700 }}>Wave 4 Packing Window</span>
              <span style={{ color: "var(--text-muted)" }}>1h 15m remaining</span>
            </div>
          </div>
        </div>
      </div>

      {showSyncNotification && (
        <div style={{
          position: "fixed", top: 70, right: 24, zIndex: 100,
          background: "#065f46", color: "#ffffff", padding: "12px 20px",
          borderRadius: 8, boxShadow: "0 10px 25px rgba(0,0,0,0.4)",
          display: "flex", alignItems: "center", gap: 10, fontSize: 13, fontWeight: 700,
        }}>
          <span>✓</span>
          <span>Telemetry metrics refreshed from Station P-03 log and WMS Hub!</span>
        </div>
      )}

      {/* ── Main Split ──────────────────────────────── */}
      <div style={{ flex: 1, display: "flex", overflow: "hidden" }}>

        {/* ── Left: Goals List ──────────────────────── */}
        <div style={{ flex: 1, overflowY: "auto", padding: "18px 24px" }}>

          {/* STOCK MANAGEMENT GROUP */}
          <div style={{ marginBottom: 18 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <span style={{ fontSize: 11, fontWeight: 800, color: "var(--text-muted)", letterSpacing: "0.08em" }}>
                ■ STOCK MANAGEMENT (1 Goal)
              </span>
              <span style={{ fontSize: 11, color: "var(--text-muted)" }}>Audits &amp; Reconciliations</span>
            </div>

            <div
              onClick={() => setSelectedGoal("GOL-1")}
              style={{
                background: "var(--bg-surface)", border: `1px solid ${selectedGoal === "GOL-1" ? "var(--accent-teal)" : "var(--border)"}`,
                borderRadius: 10, padding: "16px", cursor: "pointer",
                boxShadow: selectedGoal === "GOL-1" ? "var(--shadow-card)" : "none",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span className="monospace" style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 700 }}>GOL-2024-SM1</span>
                  <span style={{ fontSize: 14, fontWeight: 800, color: "var(--text-primary)" }}>Physical Stock Count Reconciliation</span>
                </div>
                <span style={{ fontSize: 10.5, fontWeight: 700, background: "#dcfce7", color: "#166534", padding: "2px 8px", borderRadius: 4 }}>
                  ● On Track
                </span>
              </div>
              <p style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 12 }}>
                Full physical balance validation against Master Ledger records in Zone WH01-B.
              </p>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, fontSize: 12, marginBottom: 12 }}>
                <div>
                  <div style={{ color: "var(--text-muted)", fontSize: 10.5 }}>TARGET</div>
                  <div style={{ fontWeight: 800, color: "var(--text-primary)" }}>240 Units</div>
                  <div style={{ color: "var(--text-muted)", fontSize: 10.5 }}>10 Master Packs @ 24/pk</div>
                </div>
                <div>
                  <div style={{ color: "var(--text-muted)", fontSize: 10.5 }}>ACTUAL RESULT</div>
                  <div style={{ fontWeight: 800, color: "var(--accent-teal)" }}>180 Units</div>
                  <div style={{ color: "var(--text-muted)", fontSize: 10.5 }}>7.5 Packs verified</div>
                </div>
                <div>
                  <div style={{ color: "var(--text-muted)", fontSize: 10.5 }}>REMAINING</div>
                  <div style={{ fontWeight: 800, color: "var(--text-primary)" }}>60 Units</div>
                  <div style={{ color: "var(--text-muted)", fontSize: 10.5 }}>2.5 Packs to count</div>
                </div>
              </div>

              {/* Progress bar */}
              <div style={{ height: 6, background: "var(--bg-input)", borderRadius: 99, overflow: "hidden", display: "flex" }}>
                <div style={{ width: "75%", background: "var(--accent-teal)" }} />
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 6, fontSize: 11, color: "var(--text-muted)" }}>
                <span>📅 Due: Oct 28, 2024 (in 4 days)</span>
                <span style={{ fontWeight: 800, color: "var(--text-primary)" }}>75.0%</span>
              </div>
            </div>
          </div>

          {/* ORDER COLLECTION GROUP */}
          <div style={{ marginBottom: 18 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <span style={{ fontSize: 11, fontWeight: 800, color: "var(--text-muted)", letterSpacing: "0.08em" }}>
                ■ ORDER COLLECTION (1 Goal)
              </span>
              <span style={{ fontSize: 11, color: "var(--text-muted)" }}>Staging &amp; Picking Waves</span>
            </div>

            <div
              onClick={() => setSelectedGoal("GOL-2")}
              style={{
                background: "var(--bg-surface)", border: `1px solid ${selectedGoal === "GOL-2" ? "var(--accent-teal)" : "var(--border)"}`,
                borderRadius: 10, padding: "16px", cursor: "pointer",
                boxShadow: selectedGoal === "GOL-2" ? "var(--shadow-card)" : "none",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span className="monospace" style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 700 }}>GOL-2024-OC2</span>
                  <span style={{ fontSize: 14, fontWeight: 800, color: "var(--text-primary)" }}>Shift A Order Stock Picking Accuracy</span>
                </div>
                <span style={{ fontSize: 10.5, fontWeight: 700, background: "#dcfce7", color: "#166534", padding: "2px 8px", borderRadius: 4 }}>
                  ● On Track
                </span>
              </div>
              <p style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 12 }}>
                Batch pick execution for morning wholesale routes across Bay 04 to Bay 09.
              </p>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, fontSize: 12, marginBottom: 12 }}>
                <div>
                  <div style={{ color: "var(--text-muted)", fontSize: 10.5 }}>TARGET</div>
                  <div style={{ fontWeight: 800, color: "var(--text-primary)" }}>1,500 Bottles</div>
                  <div style={{ color: "var(--text-muted)", fontSize: 10.5 }}>125 Master Packs</div>
                </div>
                <div>
                  <div style={{ color: "var(--text-muted)", fontSize: 10.5 }}>ACTUAL RESULT</div>
                  <div style={{ fontWeight: 800, color: "var(--status-green)" }}>1,480 Bottles</div>
                  <div style={{ color: "var(--text-muted)", fontSize: 10.5 }}>124 Packs staged</div>
                </div>
                <div>
                  <div style={{ color: "var(--text-muted)", fontSize: 10.5 }}>REMAINING</div>
                  <div style={{ fontWeight: 800, color: "var(--status-red)" }}>20 Bottles</div>
                  <div style={{ color: "var(--status-red)", fontSize: 10.5 }}>Shortage Slip #RS-402</div>
                </div>
              </div>

              <div style={{ height: 6, background: "var(--bg-input)", borderRadius: 99, overflow: "hidden", display: "flex" }}>
                <div style={{ width: "98.6%", background: "var(--status-green)" }} />
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 6, fontSize: 11, color: "var(--text-muted)" }}>
                <span>📅 Due: Today, 03:30 PM (Shift A Closing)</span>
                <span style={{ fontWeight: 800, color: "var(--text-primary)" }}>98.6%</span>
              </div>
            </div>
          </div>

          {/* ORDER PREPARATION GROUP (CURRENTLY INSPECTED) */}
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <span style={{ fontSize: 11, fontWeight: 800, color: "var(--text-muted)", letterSpacing: "0.08em" }}>
                ■ ORDER PREPARATION (2 Goals)
              </span>
              <span style={{ fontSize: 11, color: "var(--accent-amber)", fontWeight: 700 }}>Packing Window Active</span>
            </div>

            <div
              onClick={() => setSelectedGoal("GOL-3")}
              style={{
                background: "var(--bg-surface)", border: `2px solid #0b1e36`,
                borderRadius: 10, padding: "16px", cursor: "pointer",
                position: "relative",
              }}
            >
              <div style={{
                position: "absolute", top: -10, right: 16,
                background: "#0b1e36", color: "#ffffff",
                fontSize: 9.5, fontWeight: 800, padding: "2px 8px", borderRadius: 4,
                letterSpacing: "0.05em",
              }}>
                CURRENTLY INSPECTED
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span className="monospace" style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 700 }}>GOL-2024-W4</span>
                  <span style={{ fontSize: 14, fontWeight: 800, color: "var(--text-primary)" }}>
                    Dispatch Wave 4 Order Packing &amp; Sealing
                  </span>
                </div>
                <span style={{ fontSize: 10.5, fontWeight: 700, background: "#fef3c7", color: "#b45309", padding: "2px 8px", borderRadius: 4 }}>
                  ● At Risk
                </span>
              </div>
              <p style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 8 }}>
                Pack station consolidation, carton security tape, and QR routing generation.
              </p>
            </div>
          </div>
        </div>

        {/* ── Right: Goal Details & Measurement (Exact Mockup Match) ── */}
        <div className="split-panel">
          <div style={{
            padding: "16px 18px", borderBottom: "1px solid var(--border)",
            display: "flex", justifyContent: "space-between", alignItems: "center",
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span>📋</span>
              <span style={{ fontSize: 14, fontWeight: 800, color: "var(--text-primary)" }}>Goal Details &amp; Measurement</span>
            </div>
            <span style={{ fontSize: 11, color: "var(--text-muted)", background: "var(--bg-input)", padding: "2px 6px", borderRadius: 4 }}>
              👁 View Only
            </span>
          </div>

          <div style={{ flex: 1, overflowY: "auto", padding: "18px 20px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
              <span style={{
                background: "#0b1e36", color: "#38bdf8",
                fontSize: 10.5, fontWeight: 800, padding: "2px 8px", borderRadius: 4,
              }}>
                ORDER PREPARATION
              </span>
              <span className="monospace" style={{ fontSize: 11, color: "var(--text-muted)" }}>ID: GOL-2024-W4</span>
            </div>

            <div style={{ fontSize: 17, fontWeight: 800, color: "var(--text-primary)", marginBottom: 8 }}>
              Dispatch Wave 4 Order Packing &amp; Sealing
            </div>

            <p style={{ fontSize: 12.5, color: "var(--text-secondary)", lineHeight: 1.6, marginBottom: 18 }}>
              Ensure all picked customer wholesale order lines are inspected for container seal integrity, grouped into master shipping cartons according to pack ratios, and logged with tamper-proof security seals before transferring custody to Quality Check (UI06).
            </p>

            {/* Consolidated Telemetry Box */}
            <div style={{
              background: "var(--bg-input)", border: "1px solid var(--border)",
              borderRadius: 10, padding: "16px", marginBottom: 18,
            }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                <span style={{ fontSize: 11, fontWeight: 800, color: "var(--text-muted)", letterSpacing: "0.08em" }}>
                  CONSOLIDATED TELEMETRY
                </span>
                <span style={{ fontSize: 12, fontWeight: 800, color: "var(--accent-amber)" }}>
                  58.3% Reached
                </span>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, fontSize: 11.5, marginBottom: 14 }}>
                <div>
                  <div style={{ color: "var(--text-muted)", fontSize: 10.5 }}>TARGET</div>
                  <div style={{ fontWeight: 800, color: "var(--text-primary)" }}>144 Bottles</div>
                  <div style={{ color: "var(--text-muted)", fontSize: 10.5 }}>12 Master Packs</div>
                </div>
                <div>
                  <div style={{ color: "var(--text-muted)", fontSize: 10.5 }}>CURRENT RESULT</div>
                  <div style={{ fontWeight: 800, color: "var(--accent-teal)" }}>84 Bottles</div>
                  <div style={{ color: "var(--text-muted)", fontSize: 10.5 }}>7 Master Packs</div>
                </div>
                <div>
                  <div style={{ color: "var(--text-muted)", fontSize: 10.5 }}>REMAINING DEFICIT</div>
                  <div style={{ fontWeight: 800, color: "var(--status-red)" }}>60 Bottles</div>
                  <div style={{ color: "var(--text-muted)", fontSize: 10.5 }}>5 Master Packs</div>
                </div>
              </div>

              {/* Packing Completion Curve */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11, marginBottom: 4 }}>
                <span style={{ color: "var(--text-muted)" }}>Packing Completion Curve</span>
                <span style={{ fontWeight: 700, color: "var(--text-primary)" }}>84 / 144 Btl</span>
              </div>
              <div style={{ height: 6, background: "var(--border)", borderRadius: 99, overflow: "hidden" }}>
                <div style={{ width: "58.3%", height: "100%", background: "#f59e0b" }} />
              </div>
            </div>

            {/* How this result is measured */}
            <div style={{
              background: "var(--bg-surface)", border: "1px solid var(--border)",
              borderRadius: 8, padding: "14px",
            }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: "var(--text-muted)", marginBottom: 6 }}>
                📊 How this result is measured:
              </div>
              <p style={{ fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.5 }}>
                Live WMS Packing Station P-03 log. An item is counted as achieved <strong>ONLY</strong> when marked [Packed] and assigned to a sealed Master Carton in UI05. Products ordered or picked but not yet packed are not counted toward this goal.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

