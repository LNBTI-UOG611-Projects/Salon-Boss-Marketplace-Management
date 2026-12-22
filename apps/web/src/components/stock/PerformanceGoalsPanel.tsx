"use client";

import { useEffect, useState } from "react";
import { warehouseApi, type StaffGoalsResponseDto } from "@/lib/warehouse-api";

export function PerformanceGoalsPanel() {
  const [data, setData] = useState<StaffGoalsResponseDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void warehouseApi
      .myGoals()
      .then(setData)
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  }, []);

  const activeGoals = (data?.items ?? []).filter((g) => g.status === "ACTIVE" || g.status === "OVERDUE");

  return (
    <div style={{ height: "100%", overflowY: "auto", padding: 20, background: "var(--bg-base)" }}>
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: "var(--accent-teal)", letterSpacing: "0.06em" }}>
          ASSIGNED PERFORMANCE GOALS • COLOMBO CENTRAL DC
        </div>
        <h1 style={{ fontSize: 24, fontWeight: 800, color: "var(--text-primary)", marginTop: 2 }}>
          My Assigned Goals
        </h1>
      </div>

      {error && (
        <div style={{ padding: "10px 14px", marginBottom: 14, borderRadius: 8, background: "#ef444418", color: "var(--status-red)", fontSize: 12.5 }}>
          {error}
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 10, marginBottom: 16 }}>
        <div className="stat-card">
          <div className="stat-card-label">Active Goals</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: "var(--accent-teal)" }}>{data?.summary.active ?? "—"}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-label">Overdue</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: "var(--status-red)" }}>{data?.summary.overdue ?? "—"}</div>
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
        <div style={{ padding: 24, color: "var(--text-muted)" }}>Loading assigned goals...</div>
      ) : activeGoals.length === 0 ? (
        <div style={{ padding: 24, background: "var(--bg-card)", borderRadius: 10, border: "1px solid var(--border)", color: "var(--text-muted)" }}>
          No active goals assigned right now.
        </div>
      ) : (
        <div style={{ display: "grid", gap: 12 }}>
          {activeGoals.map((g) => (
            <div key={g.id} style={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 10, padding: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <span className="monospace" style={{ fontSize: 11.5, fontWeight: 700, color: "var(--accent-teal)" }}>
                  {g.reference} · {g.scope} · {g.metric.replaceAll("_", " ")}
                </span>
                <span style={{ fontSize: 11, fontWeight: 700, color: g.status === "OVERDUE" ? "var(--status-red)" : "var(--status-green)" }}>
                  {g.status} · Due {new Date(g.deadline).toLocaleDateString()}
                </span>
              </div>
              <div style={{ fontSize: 15, fontWeight: 800 }}>{g.name}</div>
              {g.description && <p style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>{g.description}</p>}
              <div style={{ marginTop: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
                  <span>Progress: {g.current} / {g.target}</span>
                  <span>{g.progressPercent}%</span>
                </div>
                <div style={{ height: 8, borderRadius: 99, background: "var(--bg-input)", overflow: "hidden" }}>
                  <div style={{ width: `${g.progressPercent}%`, height: "100%", background: "var(--accent-teal)" }} />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
