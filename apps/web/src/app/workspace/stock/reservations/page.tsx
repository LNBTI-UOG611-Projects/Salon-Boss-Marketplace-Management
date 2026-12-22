"use client";

import { useCallback, useEffect, useState } from "react";
import type { CollectionBoardDto } from "@bossone/shared";
import { warehouseApi, type OrderForCollectionDto } from "@/lib/warehouse-api";

export default function ReservationsOrdersPage() {
  const [board, setBoard] = useState<CollectionBoardDto | null>(null);
  const [q, setQ] = useState("");
  const [activeOrder, setActiveOrder] = useState<OrderForCollectionDto | null>(null);
  const [billRef, setBillRef] = useState("");
  const [note, setNote] = useState("");
  const [pickedMap, setPickedMap] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await warehouseApi.collections(q.trim() || undefined);
      setBoard(res);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [q]);

  useEffect(() => {
    void load();
  }, [load]);

  const openOrder = async (orderId: string) => {
    setBusy(true);
    setError(null);
    try {
      const ord = await warehouseApi.orderForCollection(orderId);
      setActiveOrder(ord);
      setBillRef(ord.billRef);
      setNote(ord.note);
      const map: Record<string, number> = {};
      for (const it of ord.items) map[it.orderItemId] = it.pickedQty;
      setPickedMap(map);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAndConfirm = async (confirmNow: boolean) => {
    if (!activeOrder) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const saved = await warehouseApi.saveCollectionDraft({
        orderId: activeOrder.orderId,
        billRef: billRef.trim() || undefined,
        note: note.trim() || undefined,
        lines: activeOrder.items.map((it) => ({
          orderItemId: it.orderItemId,
          pickedQty: Math.max(0, Math.min(it.orderedQty, pickedMap[it.orderItemId] ?? it.orderedQty)),
        })),
      });

      if (confirmNow) {
        const confirmed = await warehouseApi.confirmCollection(saved.id);
        setNotice(`Collection ${confirmed.reference} confirmed — Order ${confirmed.orderNumber} moved to PICKED (ready for Packing).`);
        setActiveOrder(null);
      } else {
        setNotice(`Draft collection ${saved.reference} saved.`);
        await openOrder(activeOrder.orderId);
      }
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ height: "100%", overflowY: "auto", padding: 20, background: "var(--bg-base)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 12, marginBottom: 16, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: "var(--accent-teal)", letterSpacing: "0.06em" }}>
            RESERVATIONS & ORDER COLLECTION • COLOMBO CENTRAL DC
          </div>
          <h1 style={{ fontSize: 24, fontWeight: 800, color: "var(--text-primary)", marginTop: 2 }}>
            Order Stock Collection
          </h1>
          <p style={{ fontSize: 12.5, color: "var(--text-muted)", marginTop: 2 }}>
            Pick reserved units for placed salon orders. Short-picks automatically raise a Stock Shortage Exception for Owner review.
          </p>
        </div>

        <input
          type="text"
          className="input-base"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search Order #, salon, bill ref..."
          style={{ width: 260, fontSize: 12.5 }}
        />
      </div>

      {error && (
        <div style={{ padding: "10px 14px", marginBottom: 14, borderRadius: 8, background: "#ef444418", border: "1px solid #ef444440", color: "var(--status-red)", fontSize: 12.5 }}>
          {error}
        </div>
      )}
      {notice && (
        <div style={{ padding: "10px 14px", marginBottom: 14, borderRadius: 8, background: "#10b98118", border: "1px solid #10b98140", color: "var(--status-green)", fontSize: 12.5 }}>
          ✓ {notice}
        </div>
      )}

      {/* Stats */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10, marginBottom: 16 }}>
        <div className="stat-card">
          <div className="stat-card-label">Orders Awaiting Pick</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: "var(--accent-amber)" }}>{board?.stats.awaiting ?? "—"}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-label">Units Picked Today</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: "var(--status-green)" }}>{board?.stats.unitsToday ?? "—"}</div>
          <div style={{ fontSize: 10.5, color: "var(--text-muted)" }}>{board ? `${board.stats.packsToday} master packs` : ""}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-label">Short Lines Flagged</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: (board?.stats.shortFlagged ?? 0) > 0 ? "var(--status-red)" : "var(--status-green)" }}>
            {board?.stats.shortFlagged ?? "—"}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-card-label">Documented Bills</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: "var(--accent-teal)" }}>
            {board?.stats.documentedPercent !== null && board?.stats.documentedPercent !== undefined ? `${board.stats.documentedPercent}%` : "100%"}
          </div>
        </div>
      </div>

      <div className="sm-page-split" style={{ display: "grid", gridTemplateColumns: "1fr 410px", gap: 16, alignItems: "start" }}>
        {/* Left: Awaiting Orders + Recorded Collections */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 10, padding: 14 }}>
            <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 10 }}>
              Awaiting Warehouse Picking ({board?.awaiting.length ?? 0})
            </div>
            {loading && !board ? (
              <div style={{ color: "var(--text-muted)", fontSize: 12.5 }}>Loading awaiting orders...</div>
            ) : !board?.awaiting.length ? (
              <div style={{ color: "var(--text-muted)", fontSize: 12.5 }}>All placed orders have been picked.</div>
            ) : (
              <table className="bossone-table" style={{ width: "100%" }}>
                <thead>
                  <tr>
                    <th>Order #</th>
                    <th>Salon / Branch</th>
                    <th style={{ textAlign: "right" }}>Lines / Units</th>
                    <th style={{ textAlign: "right" }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {board.awaiting.map((a) => (
                    <tr key={a.orderId}>
                      <td className="monospace" style={{ fontWeight: 700, color: "var(--accent-teal)" }}>{a.orderNumber}</td>
                      <td>
                        <div style={{ fontWeight: 700, fontSize: 12.5 }}>{a.customer ?? "Salon Customer"}</div>
                        <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{a.branch}</div>
                      </td>
                      <td style={{ textAlign: "right", fontSize: 12 }}>{a.lines} lines · <strong>{a.units}u</strong></td>
                      <td style={{ textAlign: "right" }}>
                        <button type="button" className="btn btn-teal" style={{ padding: "5px 10px", fontSize: 11.5 }} onClick={() => void openOrder(a.orderId)}>
                          Pick Order →
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 10, padding: 14 }}>
            <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 10 }}>
              Recorded Collections ({board?.records.length ?? 0})
            </div>
            <table className="bossone-table" style={{ width: "100%" }}>
              <thead>
                <tr>
                  <th>Collection Ref</th>
                  <th>Order #</th>
                  <th>Salon</th>
                  <th style={{ textAlign: "right" }}>Picked / Ord</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {(board?.records ?? []).map((rec) => (
                  <tr key={rec.id}>
                    <td className="monospace" style={{ fontWeight: 700, color: "var(--accent-teal)" }}>{rec.reference}</td>
                    <td className="monospace">{rec.orderNumber}</td>
                    <td>{rec.customer ?? "Salon"}</td>
                    <td style={{ textAlign: "right" }}>
                      <strong>{rec.totals.picked}</strong> / {rec.totals.ordered}
                      {rec.totals.shortUnits > 0 && <span style={{ color: "var(--status-red)", marginLeft: 4 }}>(-{rec.totals.shortUnits})</span>}
                    </td>
                    <td>
                      <span style={{ fontSize: 11, fontWeight: 700, color: rec.status === "CONFIRMED" ? "var(--status-green)" : "var(--accent-amber)" }}>
                        {rec.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right: Active Picking Sheet */}
        <div className="split-panel" style={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 12, padding: 16 }}>
          {!activeOrder ? (
            <div style={{ color: "var(--text-muted)", fontSize: 12.5 }}>
              Click <strong>Pick Order →</strong> on any awaiting order to record collected units and confirm picking.
            </div>
          ) : (
            <>
              <div style={{ fontSize: 15, fontWeight: 800, color: "var(--accent-teal)" }} className="monospace">
                {activeOrder.orderNumber}
              </div>
              <div style={{ fontSize: 13, fontWeight: 700, marginTop: 2 }}>{activeOrder.customer}</div>
              <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginBottom: 12 }}>{activeOrder.branch}</div>

              <div style={{ marginBottom: 10 }}>
                <label style={{ fontSize: 11.5, fontWeight: 700 }}>Warehouse Bill Ref</label>
                <input className="input-base" value={billRef} onChange={(e) => setBillRef(e.target.value)} style={{ width: "100%", marginTop: 4 }} />
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 12 }}>
                {activeOrder.items.map((it) => {
                  const picked = pickedMap[it.orderItemId] ?? it.orderedQty;
                  const short = it.orderedQty - picked;
                  return (
                    <div key={it.orderItemId} style={{ padding: 10, borderRadius: 8, border: "1px solid var(--border-subtle)" }}>
                      <div style={{ fontWeight: 700, fontSize: 12.5 }}>{it.productName}</div>
                      <div className="monospace" style={{ fontSize: 11, color: "var(--accent-teal)" }}>{it.sku} · Ordered: {it.orderedQty}</div>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 6 }}>
                        <label style={{ fontSize: 11.5 }}>Picked Qty:</label>
                        <input
                          type="number"
                          min={0}
                          max={it.orderedQty}
                          className="input-base"
                          value={picked}
                          onChange={(e) => setPickedMap((prev) => ({ ...prev, [it.orderItemId]: Math.max(0, Math.min(it.orderedQty, Number(e.target.value) || 0)) }))}
                          style={{ width: 90, textAlign: "right" }}
                        />
                      </div>
                      {short > 0 && (
                        <div style={{ fontSize: 11, color: "var(--status-red)", marginTop: 4, fontWeight: 700 }}>
                          ⚠ Short by {short} units — will raise Shortage Exception on confirm
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div style={{ marginBottom: 12 }}>
                <label style={{ fontSize: 11.5, fontWeight: 700 }}>Officer Note</label>
                <textarea className="input-base" rows={2} value={note} onChange={(e) => setNote(e.target.value)} style={{ width: "100%", marginTop: 4 }} />
              </div>

              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void handleSaveAndConfirm(false)} style={{ flex: 1 }}>
                  Save Draft
                </button>
                <button type="button" className="btn btn-teal" disabled={busy} onClick={() => void handleSaveAndConfirm(true)} style={{ flex: 1.5, fontWeight: 700 }}>
                  {busy ? "Confirming..." : "Confirm Pick →"}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
