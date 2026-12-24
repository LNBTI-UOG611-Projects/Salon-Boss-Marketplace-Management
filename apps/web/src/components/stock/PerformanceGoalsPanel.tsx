"use client";

import { useEffect, useState } from "react";
import { warehouseApi, type StaffGoalsResponseDto } from "@/lib/warehouse-api";

export function PerformanceGoalsPanel() {
  const [data, setData] = useState<StaffGoalsResponseDto | null>(null);
  const [tab, setTab] = useState<"ACTIVE" | "HISTORY">("ACTIVE");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void warehouseApi
      .myGoals()
      .then(setData)
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  }, []);

  const activeGoals = (data?.items ?? []).filter(
    (g) => g.status === "ACTIVE" || g.status === "OVERDUE",
  );
  const closedGoals = (data?.items ?? []).filter(
    (g) => g.status === "COMPLETED" || g.status === "NOT_COMPLETED" || g.status === "WITHDRAWN",
  );

  return (
    <div style={{ height: "100%", overflowY: "auto", padding: 20, background: "var(--bg-base)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 12, marginBottom: 14, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: "var(--accent-teal)", letterSpacing: "0.06em" }}>
            PERFORMANCE TARGETS • COLOMBO CENTRAL DC
          </div>
          <h1 style={{ fontSize: 22, fontWeight: 800, color: "var(--text-primary)", marginTop: 2 }}>
            My Assigned Goals &amp; History
          </h1>
        </div>

        <div style={{ display: "flex", gap: 6 }}>
          <button
            type="button"
            className={tab === "ACTIVE" ? "btn btn-teal" : "btn btn-ghost"}
            onClick={() => setTab("ACTIVE")}
            style={{ fontSize: 12, padding: "6px 12px" }}
          >
            Active Goals ({activeGoals.length})
          </button>
          <button
            type="button"
            className={tab === "HISTORY" ? "btn btn-teal" : "btn btn-ghost"}
            onClick={() => setTab("HISTORY")}
            style={{ fontSize: 12, padding: "6px 12px" }}
          >
            Goal History ({closedGoals.length})
          </button>
        </div>
      </div>

      {error && (
        <div style={{ padding: "10px 14px", marginBottom: 14, borderRadius: 8, background: "#ef444418", color: "var(--status-red)", fontSize: 12.5 }}>
          {error}
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 10, marginBottom: 14 }}>
        <div className="stat-card">
          <div className="stat-card-label">Active Targets</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: "var(--accent-teal)" }}>{data?.summary.active ?? "—"}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-label">Completed</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: "var(--status-green)" }}>{data?.summary.completed ?? "—"}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-label">Completion Rate</div>
          <div style={{ fontSize: 22, fontWeight: 800 }}>{data ? `${data.summary.completionPercent}%` : "—"}</div>
        </div>
      </div>

      {loading && !data ? (
        <div style={{ padding: 24, color: "var(--text-muted)", fontSize: 12.5 }}>Loading goals...</div>
      ) : tab === "ACTIVE" ? (
        activeGoals.length === 0 ? (
          <div style={{ padding: 24, background: "var(--bg-card)", borderRadius: 10, border: "1px solid var(--border)", color: "var(--text-muted)", fontSize: 12.5 }}>
            No active goals assigned right now.
          </div>
        ) : (
          <div style={{ display: "grid", gap: 10 }}>
            {activeGoals.map((g) => (
              <div key={g.id} style={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 10, padding: "14px 16px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 800, color: "var(--text-primary)" }}>{g.name}</div>
                    <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 2 }}>
                      {g.reference} · Assigned by {g.assignedBy} · Due {new Date(g.deadline).toLocaleDateString()}
                    </div>
                  </div>
                  <span
                    style={{
                      padding: "3px 9px",
                      borderRadius: 99,
                      fontSize: 11,
                      fontWeight: 700,
                      background: g.status === "OVERDUE" ? "#ef44441a" : "#10b9811a",
                      color: g.status === "OVERDUE" ? "var(--status-red)" : "var(--status-green)",
                    }}
                  >
                    {g.status}
                  </span>
                </div>

                <div style={{ marginTop: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, fontWeight: 700, marginBottom: 5 }}>
                    <span>{g.current} / {g.target} completed</span>
                    <span style={{ color: "var(--accent-teal)" }}>{g.progressPercent}%</span>
                  </div>
                  <div style={{ height: 7, borderRadius: 99, background: "var(--bg-input)", overflow: "hidden" }}>
                    <div style={{ width: `${g.progressPercent}%`, height: "100%", background: "var(--accent-teal)" }} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      ) : closedGoals.length === 0 ? (
        <div style={{ padding: 24, background: "var(--bg-card)", borderRadius: 10, border: "1px solid var(--border)", color: "var(--text-muted)", fontSize: 12.5 }}>
          No past completed goals yet.
        </div>
      ) : (
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 10, overflowX: "auto" }}>
          <table className="bossone-table" style={{ width: "100%" }}>
            <thead>
              <tr>
                <th>Goal</th>
                <th>Final Score</th>
                <th>Status</th>
                <th>Owner Feedback</th>
              </tr>
            </thead>
            <tbody>
              {closedGoals.map((g) => (
                <tr key={g.id}>
                  <td>
                    <div style={{ fontWeight: 700, fontSize: 12.5 }}>{g.name}</div>
                    <div className="monospace" style={{ fontSize: 11, color: "var(--text-muted)" }}>{g.reference}</div>
                  </td>
                  <td style={{ fontWeight: 700 }}>{g.current} / {g.target} ({g.progressPercent}%)</td>
                  <td>
                    <span style={{ fontWeight: 700, fontSize: 11.5, color: g.status === "COMPLETED" ? "var(--status-green)" : "var(--status-red)" }}>
                      {g.status.replaceAll("_", " ")}
                    </span>
                  </td>
                  <td style={{ fontSize: 12, color: "var(--text-secondary)" }}>{g.feedback ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
