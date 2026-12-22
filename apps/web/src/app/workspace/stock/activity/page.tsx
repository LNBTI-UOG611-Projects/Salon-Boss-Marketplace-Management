"use client";

import { useCallback, useEffect, useState } from "react";
import { STOCK_MOVEMENT_KINDS, type ActivityBoardDto } from "@bossone/shared";
import { warehouseApi } from "@/lib/warehouse-api";

export default function StockActivityHistoryPage() {
  const [board, setBoard] = useState<ActivityBoardDto | null>(null);
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("ALL");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await warehouseApi.activity({
        q: q.trim() || undefined,
        kind: kind !== "ALL" ? kind : undefined,
        page,
        pageSize: 30,
      });
      setBoard(res);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [q, kind, page]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 150);
    return () => clearTimeout(t);
  }, [load]);

  const totalPages = board ? Math.max(1, Math.ceil(board.total / board.pageSize)) : 1;

  return (
    <div style={{ height: "100%", overflowY: "auto", padding: 20, background: "var(--bg-base)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 12, marginBottom: 16, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: "var(--accent-teal)", letterSpacing: "0.06em" }}>
            IMMUTABLE AUDIT LEDGER • COLOMBO CENTRAL DC
          </div>
          <h1 style={{ fontSize: 24, fontWeight: 800, color: "var(--text-primary)", marginTop: 2 }}>
            Stock Activity History
          </h1>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <select
            className="input-base"
            value={kind}
            onChange={(e) => {
              setKind(e.target.value);
              setPage(1);
            }}
            style={{ fontSize: 12 }}
          >
            <option value="ALL">All Movement Kinds</option>
            {STOCK_MOVEMENT_KINDS.map((k) => (
              <option key={k} value={k}>
                {k.replaceAll("_", " ")}
              </option>
            ))}
          </select>
          <input
            type="text"
            className="input-base"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Search SKU, product, reason..."
            style={{ width: 240, fontSize: 12.5 }}
          />
        </div>
      </div>

      {error && (
        <div style={{ padding: "10px 14px", marginBottom: 14, borderRadius: 8, background: "#ef444418", color: "var(--status-red)", fontSize: 12.5 }}>
          {error}
        </div>
      )}

      {/* Stats */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 10, marginBottom: 16 }}>
        <div className="stat-card">
          <div className="stat-card-label">Recent Movements</div>
          <div style={{ fontSize: 22, fontWeight: 800 }}>{board?.stats.movements ?? "—"}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-label">Units In (+)</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: "var(--status-green)" }}>+{board?.stats.unitsIn ?? 0}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-label">Units Out (−)</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: "var(--status-red)" }}>−{board?.stats.unitsOut ?? 0}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-label">Adjustments / Audits</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: "var(--accent-amber)" }}>{board?.stats.adjustments ?? "—"}</div>
        </div>
      </div>

      <div style={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 10, overflowX: "auto" }}>
        <table className="bossone-table" style={{ width: "100%" }}>
          <thead>
            <tr>
              <th>Timestamp</th>
              <th>SKU & Product</th>
              <th>Kind</th>
              <th style={{ textAlign: "right" }}>Phys Δ</th>
              <th style={{ textAlign: "right" }}>Dmg / Qrn Δ</th>
              <th>Actor</th>
              <th>Reason / Ref</th>
            </tr>
          </thead>
          <tbody>
            {loading && !board ? (
              <tr><td colSpan={7} style={{ textAlign: "center", padding: 24, color: "var(--text-muted)" }}>Loading ledger...</td></tr>
            ) : !board?.rows.length ? (
              <tr><td colSpan={7} style={{ textAlign: "center", padding: 24, color: "var(--text-muted)" }}>No stock movements recorded yet.</td></tr>
            ) : (
              board.rows.map((r) => (
                <tr key={r.id}>
                  <td style={{ fontSize: 11.5, color: "var(--text-muted)", whiteSpace: "nowrap" }}>
                    {new Date(r.at).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                  </td>
                  <td>
                    <div style={{ fontWeight: 700, fontSize: 12.5 }}>{r.productName}</div>
                    <div className="monospace" style={{ fontSize: 11, color: "var(--accent-teal)" }}>{r.sku}</div>
                  </td>
                  <td style={{ fontSize: 11.5, fontWeight: 700 }}>{r.kind.replaceAll("_", " ")}</td>
                  <td style={{ textAlign: "right", fontWeight: 800, color: r.physicalDelta > 0 ? "var(--status-green)" : r.physicalDelta < 0 ? "var(--status-red)" : "var(--text-muted)" }}>
                    {r.physicalDelta > 0 ? `+${r.physicalDelta}` : r.physicalDelta}
                  </td>
                  <td style={{ textAlign: "right", fontSize: 11.5 }}>
                    {r.damagedDelta !== 0 ? `Dmg ${r.damagedDelta > 0 ? `+${r.damagedDelta}` : r.damagedDelta}` : ""}
                    {r.quarantinedDelta !== 0 ? ` Qrn ${r.quarantinedDelta > 0 ? `+${r.quarantinedDelta}` : r.quarantinedDelta}` : ""}
                    {r.damagedDelta === 0 && r.quarantinedDelta === 0 ? "—" : ""}
                  </td>
                  <td style={{ fontSize: 11.5 }}>{r.actor ?? "System"}</td>
                  <td style={{ fontSize: 11.5, color: "var(--text-secondary)" }}>
                    {r.orderNumber ? <span className="monospace" style={{ marginRight: 6, color: "var(--status-blue)" }}>{r.orderNumber}</span> : null}
                    {r.reason ?? "—"}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 12, fontSize: 12, color: "var(--text-muted)" }}>
        <span>Showing {board?.rows.length ?? 0} of {board?.total ?? 0} movements (Page {page} of {totalPages})</span>
        <div style={{ display: "flex", gap: 6 }}>
          <button type="button" className="btn btn-ghost" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>← Prev</button>
          <button type="button" className="btn btn-ghost" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>Next →</button>
        </div>
      </div>
    </div>
  );
}
