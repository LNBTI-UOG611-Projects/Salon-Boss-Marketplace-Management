"use client";

import { useCallback, useEffect, useState } from "react";
import type { PackingOrderDto, PreparationBoardDto } from "@bossone/shared";
import { warehouseApi } from "@/lib/warehouse-api";

type PackingOrderWithQc = PackingOrderDto & {
  latestQc?: {
    result: "IN_PROGRESS" | "PASSED" | "FAILED";
    stickerRef: string | null;
    note: string | null;
    completedAt: string | null;
  } | null;
};

export default function OrderPreparationPage() {
  const [board, setBoard] = useState<(Omit<PreparationBoardDto, "orders"> & { orders: PackingOrderWithQc[] }) | null>(null);
  const [q, setQ] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [cartons, setCartons] = useState(1);
  const [sealId, setSealId] = useState("");
  const [note, setNote] = useState("");
  const [showDetails, setShowDetails] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const selectOrder = useCallback((ord: PackingOrderWithQc) => {
    setSelectedId(ord.orderId);
    setCartons(ord.packing?.cartons ?? Math.max(1, Math.ceil(ord.units / 24)));
    setSealId(ord.packing?.sealId ?? `SEAL-WH01-${ord.orderNumber.slice(-4)}`);
    setNote(ord.packing?.note ?? "");
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = (await warehouseApi.preparation(q.trim() || undefined)) as Omit<PreparationBoardDto, "orders"> & {
        orders: PackingOrderWithQc[];
      };
      setBoard(res);
      setSelectedId((prev) => {
        const found = prev ? res.orders.find((o) => o.orderId === prev) : undefined;
        const target = found ?? res.orders[0] ?? null;
        if (target && !found) {
          setCartons(target.packing?.cartons ?? Math.max(1, Math.ceil(target.units / 24)));
          setSealId(target.packing?.sealId ?? `SEAL-WH01-${target.orderNumber.slice(-4)}`);
          setNote(target.packing?.note ?? "");
        }
        return target?.orderId ?? null;
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [q]);

  useEffect(() => {
    void load();
  }, [load]);

  const active: PackingOrderWithQc | null = board?.orders.find((o) => o.orderId === selectedId) ?? null;

  const handlePacking = async (confirm: boolean) => {
    if (!active) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const payload = {
        cartons: Math.max(1, Number(cartons) || 1),
        sealId: sealId.trim() || undefined,
        note: note.trim() || undefined,
      };
      if (confirm) {
        await warehouseApi.confirmPacking(active.orderId, payload);
        setNotice(
          `Order ${active.orderNumber} packed (${payload.cartons} cartons, Seal ${payload.sealId ?? "auto"}) and transferred to Quality Control!`,
        );
      } else {
        await warehouseApi.savePackingDraft(active.orderId, payload);
        setNotice(`Packing draft saved for ${active.orderNumber}.`);
      }
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const queueBadge = (ord: PackingOrderWithQc) => {
    if (ord.status === "QC_PASSED") {
      return { label: "✓ QC Passed (Deliverer)", color: "var(--status-green)" };
    }
    if (ord.latestQc?.result === "FAILED" && ord.packing?.status !== "CONFIRMED") {
      return { label: "⚠ QC Failed — Rework", color: "var(--status-red)" };
    }
    if (ord.packing?.status === "CONFIRMED") {
      return { label: "At QC Bay", color: "var(--accent-teal)" };
    }
    return { label: "Ready to Pack", color: "var(--accent-amber)" };
  };

  const activeFailedRework =
    active?.status === "PICKED" && active?.latestQc?.result === "FAILED" && active?.packing?.status !== "CONFIRMED";

  return (
    <div style={{ height: "100%", overflowY: "auto", padding: 20, background: "var(--bg-base)" }}>
      {/* Compact Header with Progressive Disclosure */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 12, marginBottom: 14, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: "var(--accent-teal)", letterSpacing: "0.06em" }}>
            ORDER PREPARATION & PACKING → QC HANDOFF
          </div>
          <h1 style={{ fontSize: 24, fontWeight: 800, color: "var(--text-primary)", marginTop: 2 }}>
            Order Preparation
          </h1>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <button type="button" className="btn btn-ghost" onClick={() => void load()}>
            ↻ Refresh
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setShowDetails((s) => !s)}>
            {showDetails ? "Hide Station Info ▴" : "Details ▾"}
          </button>
          <input
            type="text"
            className="input-base"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search Order #, salon..."
            style={{ width: 220, fontSize: 12.5 }}
          />
        </div>
      </div>

      {/* Single-row 4-step pipeline pills */}
      <div style={{ display: "flex", gap: 8, marginBottom: 14, flexWrap: "wrap" }}>
        {[
          { step: "1. Placed", done: true },
          { step: "2. Collected", done: true },
          { step: "3. Packing (Active)", active: active?.status !== "QC_PASSED", done: active?.status === "QC_PASSED" },
          { step: "4. Quality Control → Deliverer", done: active?.status === "QC_PASSED" },
        ].map((p) => (
          <span
            key={p.step}
            style={{
              padding: "5px 12px",
              borderRadius: 99,
              fontSize: 11.5,
              fontWeight: 700,
              background: p.active ? "var(--accent-teal)" : p.done ? "#10b9811a" : "var(--bg-card)",
              color: p.active ? "#fff" : p.done ? "var(--status-green)" : "var(--text-muted)",
              border: "1px solid var(--border)",
            }}
          >
            {p.step}
          </span>
        ))}
      </div>

      {showDetails && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 10, marginBottom: 14 }}>
          <div className="stat-card">
            <div className="stat-card-label">Awaiting Packing / Rework</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: "var(--accent-amber)" }}>{board?.stats.awaiting ?? "—"}</div>
          </div>
          <div className="stat-card">
            <div className="stat-card-label">Packed Today</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: "var(--status-green)" }}>{board?.stats.packedToday ?? "—"}</div>
          </div>
          <div className="stat-card">
            <div className="stat-card-label">Transferred to QC</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: "var(--accent-teal)" }}>{board?.stats.sentToQcToday ?? "—"}</div>
          </div>
          <div className="stat-card">
            <div className="stat-card-label">Shortages Resolved</div>
            <div style={{ fontSize: 22, fontWeight: 800 }}>{board?.stats.shortResolved ?? "—"}</div>
          </div>
        </div>
      )}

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

      {/* Split Queue + Active Packing Workstation */}
      <div className="sm-page-split" style={{ display: "grid", gridTemplateColumns: "340px 1fr", gap: 16, alignItems: "start" }}>
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 10, overflow: "hidden" }}>
          <div style={{ padding: "10px 14px", borderBottom: "1px solid var(--border)", fontSize: 12.5, fontWeight: 800 }}>
            Picked & QC Orders Queue ({board?.orders.length ?? 0})
          </div>
          {loading && !board ? (
            <div style={{ padding: 20, color: "var(--text-muted)", fontSize: 12.5 }}>Loading orders...</div>
          ) : !board?.orders.length ? (
            <div style={{ padding: 20, color: "var(--text-muted)", fontSize: 12.5 }}>No picked orders awaiting preparation.</div>
          ) : (
            board.orders.map((ord) => {
              const isSelected = ord.orderId === active?.orderId;
              const qb = queueBadge(ord);
              return (
                <div
                  key={ord.orderId}
                  onClick={() => {
                    selectOrder(ord);
                    setNotice(null);
                  }}
                  style={{
                    padding: "12px 14px",
                    borderBottom: "1px solid var(--border-subtle)",
                    cursor: "pointer",
                    background: isSelected ? "var(--bg-card-hover)" : "transparent",
                    borderLeft: isSelected ? "3px solid var(--accent-teal)" : "3px solid transparent",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span className="monospace" style={{ fontWeight: 800, fontSize: 12.5, color: "var(--accent-teal)" }}>
                      {ord.orderNumber}
                    </span>
                    <span style={{ fontSize: 10.5, fontWeight: 800, color: qb.color }}>{qb.label}</span>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: 13, marginTop: 2 }}>{ord.customer}</div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                    {ord.branch} · {ord.units} units ({ord.lines} SKUs)
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Right: Active Packing Panel */}
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 12, padding: 18 }}>
          {!active ? (
            <div style={{ color: "var(--text-muted)", fontSize: 12.5 }}>Select an order from the queue to pack.</div>
          ) : (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 14 }}>
                <div>
                  <span className="monospace" style={{ fontSize: 16, fontWeight: 800, color: "var(--accent-teal)" }}>
                    {active.orderNumber}
                  </span>
                  <h2 style={{ fontSize: 18, fontWeight: 800, marginTop: 2 }}>{active.customer}</h2>
                  <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                    {active.branch} · Status: <strong>{active.status}</strong>
                  </div>
                </div>
                {active.collection?.billRef && (
                  <span className="monospace" style={{ fontSize: 11.5, padding: "4px 8px", borderRadius: 6, background: "var(--bg-input)" }}>
                    {active.collection.billRef}
                  </span>
                )}
              </div>

              {activeFailedRework && (
                <div
                  style={{
                    padding: "12px 14px",
                    marginBottom: 14,
                    borderRadius: 8,
                    background: "#ef444418",
                    border: "1px solid #ef444450",
                    color: "var(--status-red)",
                    fontSize: 12.5,
                  }}
                >
                  <div style={{ fontWeight: 800, marginBottom: 4 }}>
                    ⚠ Returned by Quality Control — Rework & Re-sealing Required
                  </div>
                  <div>
                    <strong>QC Finding:</strong> {active.latestQc?.note ?? "Defective units quarantined; replace defective items, apply a fresh tamper seal, and resubmit to QC."}
                  </div>
                </div>
              )}

              {/* Collected Items */}
              <div style={{ marginBottom: 16 }}>
                <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 8 }}>Collected Line Items</div>
                <table className="bossone-table" style={{ width: "100%" }}>
                  <thead>
                    <tr>
                      <th>SKU & Product</th>
                      <th style={{ textAlign: "right" }}>Ordered</th>
                      <th style={{ textAlign: "right" }}>Collected</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(active.collection?.lines ?? []).map((l) => (
                      <tr key={l.orderItemId}>
                        <td>
                          <div style={{ fontWeight: 700, fontSize: 12.5 }}>{l.productName}</div>
                          <div className="monospace" style={{ fontSize: 11, color: "var(--accent-teal)" }}>{l.sku}</div>
                        </td>
                        <td style={{ textAlign: "right" }}>{l.orderedQty}</td>
                        <td style={{ textAlign: "right", fontWeight: 800, color: l.pickedQty < l.orderedQty ? "var(--status-red)" : "var(--status-green)" }}>
                          {l.pickedQty}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Carton & Seal Form */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 12 }}>
                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 700 }}>Master Cartons *</label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    className="input-base"
                    value={cartons}
                    onChange={(e) => setCartons(Math.max(1, Number(e.target.value) || 1))}
                    disabled={!active.canSendToQc}
                    style={{ width: "100%", marginTop: 4 }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 700 }}>Tamper-Evident Seal ID</label>
                  <input
                    className="input-base"
                    value={sealId}
                    onChange={(e) => setSealId(e.target.value)}
                    disabled={!active.canSendToQc}
                    placeholder="SEAL-WH01-XXXX"
                    style={{ width: "100%", marginTop: 4 }}
                  />
                </div>
              </div>

              <div style={{ marginBottom: 14 }}>
                <label style={{ fontSize: 11.5, fontWeight: 700 }}>Packing & Handoff Note</label>
                <textarea
                  className="input-base"
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  disabled={!active.canSendToQc}
                  style={{ width: "100%", marginTop: 4 }}
                />
              </div>

              {active.canSendToQc ? (
                <div style={{ display: "flex", gap: 10 }}>
                  <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void handlePacking(false)}>
                    Save Draft
                  </button>
                  <button type="button" className="btn btn-teal" disabled={busy} onClick={() => void handlePacking(true)} style={{ flex: 1, fontWeight: 700 }}>
                    {busy
                      ? "Transferring to QC..."
                      : activeFailedRework
                      ? "Confirm Re-Packing & Resubmit to Quality Control →"
                      : "Confirm Packing & Transfer to Quality Control →"}
                  </button>
                </div>
              ) : active.status === "QC_PASSED" ? (
                <div style={{ padding: 12, borderRadius: 8, background: "#10b98118", border: "1px solid #10b98140", color: "var(--status-green)", fontSize: 12.5, fontWeight: 700 }}>
                  ✓ QC PASSED (Sticker {active.latestQc?.stickerRef ?? "CERTIFIED"}) — Cleared for Deliverer Dispatch Handover!
                </div>
              ) : (
                <div style={{ padding: 12, borderRadius: 8, background: "#14b8a618", border: "1px solid #14b8a640", color: "var(--accent-teal)", fontSize: 12.5, fontWeight: 700 }}>
                  ⏳ Packed ({active.packing?.cartons} cartons · Seal {active.packing?.sealId ?? "—"}) and currently at Quality Control Bay awaiting QC inspection.
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
