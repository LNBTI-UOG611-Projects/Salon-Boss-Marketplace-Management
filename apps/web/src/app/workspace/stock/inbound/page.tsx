"use client";

import { useCallback, useEffect, useState } from "react";
import { RECEIPT_SOURCES, type ReceiptSource, type ReceivingBoardDto, type StockReceiptDto, type WarehouseRowDto } from "@bossone/shared";
import { warehouseApi } from "@/lib/warehouse-api";

export default function InboundReceivingPage() {
  const [board, setBoard] = useState<ReceivingBoardDto | null>(null);
  const [skus, setSkus] = useState<WarehouseRowDto[]>([]);
  const [sourceFilter, setSourceFilter] = useState<string>("ALL");
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<StockReceiptDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // New GRN modal state
  const [showNewModal, setShowNewModal] = useState(false);
  const [newSource, setNewSource] = useState<ReceiptSource>("EXTERNAL_PO");
  const [newConsignor, setNewConsignor] = useState("");
  const [newRef, setNewRef] = useState("");
  const [newNote, setNewNote] = useState("");
  const [newVariantId, setNewVariantId] = useState("");
  const [newDocQty, setNewDocQty] = useState(24);
  const [newActualQty, setNewActualQty] = useState(24);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [b, inv] = await Promise.all([
        warehouseApi.receipts({ source: sourceFilter !== "ALL" ? sourceFilter : undefined, q: q.trim() || undefined }),
        warehouseApi.inventory({ pageSize: 50 }),
      ]);
      setBoard(b);
      setSkus(inv.rows);
      if (!newVariantId && inv.rows[0]) setNewVariantId(inv.rows[0].variantId);
      setSelected((prev) => (prev ? b.rows.find((r) => r.id === prev.id) ?? b.rows[0] ?? null : b.rows[0] ?? null));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [sourceFilter, q, newVariantId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreateDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newConsignor.trim() || !newVariantId) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const created = await warehouseApi.saveReceiptDraft({
        source: newSource,
        consignor: newConsignor.trim(),
        reference: newRef.trim() || undefined,
        note: newNote.trim() || undefined,
        lines: [{ variantId: newVariantId, documentedQty: Number(newDocQty), actualQty: Number(newActualQty) }],
      });
      setShowNewModal(false);
      setNewConsignor("");
      setNewRef("");
      setNewNote("");
      setNotice(`Draft GRN ${created.reference} saved to PostgreSQL.`);
      await load();
      setSelected(created);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirm = async (id: string) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const confirmed = await warehouseApi.confirmReceipt(id);
      setNotice(`Confirmed ${confirmed.reference}: ${confirmed.totals.actual} units added to physical stock.`);
      await load();
      setSelected(confirmed);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ height: "100%", overflowY: "auto", padding: 20, background: "var(--bg-base)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 12, marginBottom: 16, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: "var(--accent-teal)", letterSpacing: "0.06em" }}>
            INBOUND & RECEIVING (GRN) • LIVE POSTGRESQL
          </div>
          <h1 style={{ fontSize: 24, fontWeight: 800, color: "var(--text-primary)", marginTop: 2 }}>
            Goods Received Notes
          </h1>
          <p style={{ fontSize: 12.5, color: "var(--text-muted)", marginTop: 2 }}>
            Record supplier deliveries, verify physical vs documented quantities, and post confirmed units to inventory.
          </p>
        </div>

        <button type="button" className="btn btn-teal" onClick={() => setShowNewModal(true)}>
          + New Inbound GRN
        </button>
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

      {/* KPI Strip */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10, marginBottom: 16 }}>
        <div className="stat-card">
          <div className="stat-card-label">Receipts Today</div>
          <div style={{ fontSize: 22, fontWeight: 800 }}>{board?.today.receipts ?? "—"}</div>
          <div style={{ fontSize: 10.5, color: "var(--text-muted)" }}>{board ? `${board.today.units} units (${board.today.packs} packs)` : ""}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-label">Total GRNs Loaded</div>
          <div style={{ fontSize: 22, fontWeight: 800 }}>{board?.rows.length ?? "—"}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-label">Dock Variances</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: (board?.variances ?? 0) > 0 ? "var(--status-red)" : "var(--status-green)" }}>
            {board?.variances ?? "—"}
          </div>
          <div style={{ fontSize: 10.5, color: "var(--text-muted)" }}>Auto-flagged to Owner</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-label">Bill Documented</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: "var(--accent-teal)" }}>
            {board?.documentedPercent !== null && board?.documentedPercent !== undefined ? `${board.documentedPercent}%` : "100%"}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 14, flexWrap: "wrap" }}>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {["ALL", ...RECEIPT_SOURCES].map((src) => (
            <button
              key={src}
              type="button"
              onClick={() => setSourceFilter(src)}
              className={sourceFilter === src ? "btn btn-teal" : "btn btn-ghost"}
              style={{ fontSize: 11.5, padding: "5px 10px" }}
            >
              {src.replaceAll("_", " ")}
            </button>
          ))}
        </div>
        <input
          type="text"
          className="input-base"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search GRN #, supplier, SKU..."
          style={{ width: 250, fontSize: 12.5 }}
        />
      </div>

      {/* Split Table + Detail Panel */}
      <div className="sm-page-split" style={{ display: "grid", gridTemplateColumns: "1fr 390px", gap: 16, alignItems: "start" }}>
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 10, overflowX: "auto" }}>
          <table className="bossone-table" style={{ width: "100%" }}>
            <thead>
              <tr>
                <th>GRN Ref</th>
                <th>Consignor / Bill</th>
                <th>Source</th>
                <th style={{ textAlign: "right" }}>Doc / Actual</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {loading && !board ? (
                <tr><td colSpan={5} style={{ textAlign: "center", padding: 24, color: "var(--text-muted)" }}>Loading GRNs...</td></tr>
              ) : !board?.rows.length ? (
                <tr><td colSpan={5} style={{ textAlign: "center", padding: 24, color: "var(--text-muted)" }}>No receipts found.</td></tr>
              ) : (
                board.rows.map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => setSelected(r)}
                    style={{ cursor: "pointer", background: selected?.id === r.id ? "var(--bg-card-hover)" : "transparent" }}
                  >
                    <td className="monospace" style={{ fontWeight: 700, color: "var(--accent-teal)" }}>{r.reference}</td>
                    <td>
                      <div style={{ fontWeight: 700, fontSize: 12.5 }}>{r.consignor}</div>
                      <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{r.documentRef ?? "No bill ref"}</div>
                    </td>
                    <td style={{ fontSize: 11.5 }}>{r.source.replaceAll("_", " ")}</td>
                    <td style={{ textAlign: "right", fontSize: 12 }}>
                      {r.totals.documented} / <strong>{r.totals.actual}</strong>
                      {r.totals.variance !== 0 && (
                        <div style={{ fontSize: 10.5, color: "var(--status-red)", fontWeight: 700 }}>
                          {r.totals.variance > 0 ? `+${r.totals.variance}` : r.totals.variance} var
                        </div>
                      )}
                    </td>
                    <td>
                      <span
                        style={{
                          padding: "3px 8px",
                          borderRadius: 6,
                          fontSize: 11,
                          fontWeight: 700,
                          background: r.status === "CONFIRMED" ? "#10b9811a" : "#f59e0b1a",
                          color: r.status === "CONFIRMED" ? "var(--status-green)" : "var(--accent-amber)",
                        }}
                      >
                        {r.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Right Detail Panel */}
        <div className="split-panel" style={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 12, padding: 16 }}>
          {!selected ? (
            <div style={{ color: "var(--text-muted)", fontSize: 12.5 }}>Select a GRN row to inspect or confirm.</div>
          ) : (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                <span className="monospace" style={{ fontSize: 15, fontWeight: 800, color: "var(--accent-teal)" }}>{selected.reference}</span>
                <span style={{ fontSize: 11, fontWeight: 700, color: selected.status === "CONFIRMED" ? "var(--status-green)" : "var(--accent-amber)" }}>
                  {selected.status}
                </span>
              </div>
              <div style={{ fontSize: 13.5, fontWeight: 700 }}>{selected.consignor}</div>
              <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginBottom: 12 }}>
                Bill: {selected.documentRef ?? "—"} · Officer: {selected.receivedBy}
              </div>

              {selected.note && (
                <div style={{ padding: 10, borderRadius: 8, background: "var(--bg-input)", fontSize: 12, marginBottom: 12 }}>
                  {selected.note}
                </div>
              )}

              <div style={{ fontSize: 11.5, fontWeight: 800, marginBottom: 8 }}>Line Items ({selected.lines.length})</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 14 }}>
                {selected.lines.map((l) => (
                  <div key={l.variantId} style={{ padding: 10, borderRadius: 8, border: "1px solid var(--border-subtle)" }}>
                    <div style={{ fontWeight: 700, fontSize: 12.5 }}>{l.productName}</div>
                    <div className="monospace" style={{ fontSize: 11, color: "var(--accent-teal)" }}>{l.sku}</div>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginTop: 6 }}>
                      <span>Documented: <strong>{l.documentedQty}</strong></span>
                      <span>Counted: <strong>{l.actualQty}</strong></span>
                    </div>
                  </div>
                ))}
              </div>

              {selected.status === "DRAFT" ? (
                <button
                  type="button"
                  className="btn btn-teal"
                  disabled={busy}
                  onClick={() => void handleConfirm(selected.id)}
                  style={{ width: "100%", padding: "10px 14px", fontWeight: 700 }}
                >
                  {busy ? "Confirming..." : "Confirm GRN & Post Stock to Ledger →"}
                </button>
              ) : (
                <div style={{ fontSize: 12, color: "var(--status-green)", fontWeight: 700, textAlign: "center", padding: 8, background: "#10b98115", borderRadius: 8 }}>
                  ✓ Confirmed & Posted on {selected.confirmedAt ? new Date(selected.confirmedAt).toLocaleString() : "—"}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* New GRN Modal */}
      {showNewModal && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200 }}>
          <form onSubmit={handleCreateDraft} style={{ width: 460, maxWidth: "92vw", background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 12, padding: 20 }}>
            <h2 style={{ fontSize: 17, fontWeight: 800, marginBottom: 12 }}>Create Inbound GRN Draft</h2>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div>
                <label style={{ fontSize: 11.5, fontWeight: 700 }}>Source</label>
                <select className="input-base" value={newSource} onChange={(e) => setNewSource(e.target.value as ReceiptSource)} style={{ width: "100%", marginTop: 4 }}>
                  {RECEIPT_SOURCES.map((s) => <option key={s} value={s}>{s.replaceAll("_", " ")}</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: 11.5, fontWeight: 700 }}>Supplier / Consignor *</label>
                <input className="input-base" value={newConsignor} onChange={(e) => setNewConsignor(e.target.value)} placeholder="e.g. Keune Lanka Distributors" style={{ width: "100%", marginTop: 4 }} required />
              </div>
              <div>
                <label style={{ fontSize: 11.5, fontWeight: 700 }}>Delivery Bill / PO Ref</label>
                <input className="input-base" value={newRef} onChange={(e) => setNewRef(e.target.value)} placeholder="e.g. INV-2026-9910" style={{ width: "100%", marginTop: 4 }} />
              </div>
              <div>
                <label style={{ fontSize: 11.5, fontWeight: 700 }}>Product SKU *</label>
                <select className="input-base" value={newVariantId} onChange={(e) => setNewVariantId(e.target.value)} style={{ width: "100%", marginTop: 4 }} required>
                  {skus.map((s) => <option key={s.variantId} value={s.variantId}>{s.sku} — {s.productName}</option>)}
                </select>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 700 }}>Documented Qty</label>
                  <input type="number" min={0} className="input-base" value={newDocQty} onChange={(e) => setNewDocQty(Number(e.target.value))} style={{ width: "100%", marginTop: 4 }} required />
                </div>
                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 700 }}>Actual Counted Qty</label>
                  <input type="number" min={0} className="input-base" value={newActualQty} onChange={(e) => setNewActualQty(Number(e.target.value))} style={{ width: "100%", marginTop: 4 }} required />
                </div>
              </div>
              <div>
                <label style={{ fontSize: 11.5, fontWeight: 700 }}>Dock Note</label>
                <textarea className="input-base" rows={2} value={newNote} onChange={(e) => setNewNote(e.target.value)} style={{ width: "100%", marginTop: 4 }} />
              </div>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 16 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setShowNewModal(false)}>Cancel</button>
              <button type="submit" className="btn btn-teal" disabled={busy}>{busy ? "Saving..." : "Save GRN Draft"}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
