"use client";

import { useEffect, useState } from "react";
import { warehouseApi, type StaffGoalsResponseDto } from "@/lib/warehouse-api";

export function GoalHistoryPanel() {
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

  const closedGoals = (data?.items ?? []).filter((g) => g.status === "COMPLETED" || g.status === "NOT_COMPLETED" || g.status === "WITHDRAWN");

  return (
    <div style={{ height: "100%", overflowY: "auto", padding: 20, background: "var(--bg-base)" }}>
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: "var(--accent-teal)", letterSpacing: "0.06em" }}>
          GOAL HISTORY & OWNER REVIEWS • COLOMBO CENTRAL DC
        </div>
        <h1 style={{ fontSize: 24, fontWeight: 800, color: "var(--text-primary)", marginTop: 2 }}>
          Goal History
        </h1>
      </div>

      {error && (
        <div style={{ padding: "10px 14px", marginBottom: 14, borderRadius: 8, background: "#ef444418", color: "var(--status-red)", fontSize: 12.5 }}>
          {error}
        </div>
      )}

      {loading && !data ? (
        <div style={{ padding: 24, color: "var(--text-muted)" }}>Loading goal history...</div>
      ) : closedGoals.length === 0 ? (
        <div style={{ padding: 24, background: "var(--bg-card)", borderRadius: 10, border: "1px solid var(--border)", color: "var(--text-muted)" }}>
          No completed or closed goals yet.
        </div>
      ) : (
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 10, overflowX: "auto" }}>
          <table className="bossone-table" style={{ width: "100%" }}>
            <thead>
              <tr>
                <th>Ref</th>
                <th>Goal Name</th>
                <th>Result</th>
                <th>Status</th>
                <th>Owner Feedback</th>
              </tr>
            </thead>
            <tbody>
              {closedGoals.map((g) => (
                <tr key={g.id}>
                  <td className="monospace" style={{ fontWeight: 700, color: "var(--accent-teal)" }}>{g.reference}</td>
                  <td>
                    <div style={{ fontWeight: 700 }}>{g.name}</div>
                    <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{g.reviewPeriod ?? "Standard"} · Assigned by {g.assignedBy}</div>
                  </td>
                  <td style={{ fontWeight: 700 }}>{g.current} / {g.target} ({g.progressPercent}%)</td>
                  <td>
                    <span style={{ fontWeight: 700, color: g.status === "COMPLETED" ? "var(--status-green)" : "var(--status-red)" }}>
                      {g.status}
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
