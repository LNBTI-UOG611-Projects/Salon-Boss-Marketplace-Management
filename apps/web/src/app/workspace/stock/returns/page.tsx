"use client";

import { useCallback, useEffect, useState } from "react";
import type { ReturnBoardDto, ReturnCaseDto } from "@bossone/shared";
import { returnsApi } from "@/lib/warehouse-api";

type PanelMode = "inspect" | "view" | "audit";

export default function CustomerReturnsPage() {
  const [board, setBoard] = useState<ReturnBoardDto | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [selectedCase, setSelectedCase] = useState<ReturnCaseDto | null>(null);
  const [panelMode, setPanelMode] = useState<PanelMode>("inspect");
  const [showRules, setShowRules] = useState(false);

  // Per-line classification split state
  const [allocMap, setAllocMap] = useState<Record<string, { restock: number; quarantine: number; damaged: number }>>({});
  const [classifyNote, setClassifyNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await returnsApi.board({ status: statusFilter !== "ALL" ? statusFilter : undefined });
      setBoard(res);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const openCase = async (id: string, mode: PanelMode) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const detail = await returnsApi.getOne(id);
      setSelectedCase(detail);
      setPanelMode(mode);
      const map: Record<string, { restock: number; quarantine: number; damaged: number }> = {};
      for (const l of detail.lines) {
        const verified = l.verifiedQty ?? l.requestedQty;
        map[l.orderItemId] = {
          restock: l.restockedQty || l.qcGoodQty || 0,
          quarantine: l.quarantinedQty || l.qcReviewQty || 0,
          damaged: l.damagedQty || l.qcDamagedQty || Math.max(0, verified - (l.qcGoodQty ?? 0) - (l.qcReviewQty ?? 0)),
        };
      }
      setAllocMap(map);
      setClassifyNote("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleMarkReceived = async (id: string) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await returnsApi.markReceived(id, "Physically received at Colombo Central DC Dock");
      setNotice(`${updated.reference} marked RECEIVED — now queued for Quality Control verification.`);
      await load();
      setSelectedCase(updated);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmClassification = async () => {
    if (!selectedCase) return;
    if (!classifyNote.trim()) {
      setError("Please enter a classification note before confirming.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const lines = selectedCase.lines.map((l) => {
        const a = allocMap[l.orderItemId] ?? { restock: 0, quarantine: 0, damaged: 0 };
        return {
          orderItemId: l.orderItemId,
          restockedQty: a.restock,
          quarantinedQty: a.quarantine,
          damagedQty: a.damaged,
        };
      });
      const updated = await returnsApi.classify(selectedCase.id, {
        lines,
        note: classifyNote.trim(),
      });
      setNotice(`${updated.reference} classified — stock ledger updated & handed to Accountant for closing.`);
      setSelectedCase(updated);
      setPanelMode("audit");
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const statusBadge = (status: string) => {
    if (status === "QC_VERIFIED") return { label: "Ready for Classification", color: "var(--accent-teal)", bg: "#14b8a61a" };
    if (status === "AWAITING_RETURN") return { label: "Awaiting Physical Return", color: "var(--accent-amber)", bg: "#f59e0b1a" };
    if (status === "RECEIVED") return { label: "Awaiting QC Verification", color: "var(--status-blue)", bg: "#3b82f61a" };
    if (status === "CLASSIFIED" || status === "CLOSED") return { label: status, color: "var(--status-green)", bg: "#10b9811a" };
    return { label: status.replaceAll("_", " "), color: "var(--text-muted)", bg: "var(--bg-input)" };
  };

  return (
    <div style={{ height: "100%", overflowY: "auto", padding: 20, background: "var(--bg-base)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 12, marginBottom: 14, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: "var(--accent-teal)", letterSpacing: "0.06em" }}>
            REVERSE LOGISTICS & QUARANTINE • COLOMBO CENTRAL DC
          </div>
          <h1 style={{ fontSize: 24, fontWeight: 800, color: "var(--text-primary)", marginTop: 2 }}>
            Customer Returns & Stock Classification
          </h1>
        </div>
        <button type="button" className="btn btn-ghost" onClick={() => setShowRules((s) => !s)}>
          {showRules ? "Hide Pipeline & Rules ▴" : "Pipeline & Rules ▾"}
        </button>
      </div>

      {showRules && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10, marginBottom: 14 }}>
          <div className="stat-card">
            <div className="stat-card-label">Open Return Cases</div>
            <div style={{ fontSize: 22, fontWeight: 800 }}>{board?.open ?? "—"}</div>
          </div>
          <div className="stat-card">
            <div className="stat-card-label">Awaiting Classification</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: "var(--status-red)" }}>{board?.awaitingClassification ?? "—"}</div>
            <div style={{ fontSize: 10.5, color: "var(--text-muted)" }}>{board ? `${board.unitsAwaiting} units` : ""}</div>
          </div>
          <div className="stat-card">
            <div className="stat-card-label">Closed This Month</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: "var(--status-green)" }}>{board?.closedThisMonth ?? "—"}</div>
          </div>
          <div className="stat-card">
            <div className="stat-card-label">Rule</div>
            <div style={{ fontSize: 11.5, color: "var(--text-secondary)", marginTop: 4 }}>
              Accountant authorizes → Stock receives → QC verifies → Stock classifies (Restock / Quarantine / Damaged).
            </div>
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

      {/* Filter Tabs */}
      <div style={{ display: "flex", gap: 6, marginBottom: 14, flexWrap: "wrap" }}>
        {[
          { id: "ALL", label: "All Returns" },
          { id: "QC_VERIFIED", label: "Ready for Classification" },
          { id: "AWAITING_RETURN", label: "Awaiting Dock Arrival" },
          { id: "RECEIVED", label: "With QC" },
          { id: "CLASSIFIED", label: "Classified" },
          { id: "CLOSED", label: "Closed" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setStatusFilter(t.id)}
            className={statusFilter === t.id ? "btn btn-teal" : "btn btn-ghost"}
            style={{ fontSize: 11.5, padding: "5px 10px" }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Split Table + Classification / View / Audit Panel */}
      <div className="sm-page-split" style={{ display: "grid", gridTemplateColumns: "1fr 410px", gap: 16, alignItems: "start" }}>
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 10, overflowX: "auto" }}>
          <table className="bossone-table" style={{ width: "100%" }}>
            <thead>
              <tr>
                <th>RMA / Order</th>
                <th>Customer</th>
                <th style={{ textAlign: "right" }}>Units</th>
                <th>Status</th>
                <th style={{ textAlign: "right" }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading && !board ? (
                <tr><td colSpan={5} style={{ textAlign: "center", padding: 24, color: "var(--text-muted)" }}>Loading return cases...</td></tr>
              ) : !board?.rows.length ? (
                <tr><td colSpan={5} style={{ textAlign: "center", padding: 24, color: "var(--text-muted)" }}>No return cases in this filter.</td></tr>
              ) : (
                board.rows.map((r) => {
                  const st = statusBadge(r.status);
                  return (
                    <tr key={r.id}>
                      <td>
                        <div className="monospace" style={{ fontWeight: 800, color: "var(--accent-amber)", fontSize: 12.5 }}>{r.reference}</div>
                        <div className="monospace" style={{ fontSize: 11, color: "var(--status-blue)" }}>{r.orderNumber}</div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 700, fontSize: 12.5 }}>{r.customer ?? "Salon Customer"}</div>
                        <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{r.branch} · {r.requestedOutcome}</div>
                      </td>
                      <td style={{ textAlign: "right", fontWeight: 700 }}>{r.units}</td>
                      <td>
                        <span style={{ padding: "3px 8px", borderRadius: 6, fontSize: 11, fontWeight: 700, background: st.bg, color: st.color }}>
                          {st.label}
                        </span>
                      </td>
                      <td style={{ textAlign: "right" }}>
                        {r.status === "AWAITING_RETURN" ? (
                          <button type="button" className="btn btn-navy" style={{ padding: "5px 10px", fontSize: 11.5 }} disabled={busy} onClick={() => void handleMarkReceived(r.id)}>
                            Mark Received
                          </button>
                        ) : r.status === "QC_VERIFIED" ? (
                          <button type="button" className="btn btn-teal" style={{ padding: "5px 10px", fontSize: 11.5 }} onClick={() => void openCase(r.id, "inspect")}>
                            Inspect & Classify
                          </button>
                        ) : r.status === "CLASSIFIED" || r.status === "CLOSED" ? (
                          <button type="button" className="btn btn-ghost" style={{ padding: "5px 10px", fontSize: 11.5 }} onClick={() => void openCase(r.id, "audit")}>
                            Audit
                          </button>
                        ) : (
                          <button type="button" className="btn btn-ghost" style={{ padding: "5px 10px", fontSize: 11.5 }} onClick={() => void openCase(r.id, "view")}>
                            View
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Right Side Panel */}
        <div className="split-panel" style={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 12, padding: 16 }}>
          {!selectedCase ? (
            <div style={{ color: "var(--text-muted)", fontSize: 12.5 }}>
              Click <strong>Inspect & Classify</strong> on a QC-verified return, <strong>View</strong> on a locked return, or <strong>Audit</strong> on a completed return.
            </div>
          ) : (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <span className="monospace" style={{ fontSize: 15, fontWeight: 800, color: "var(--accent-amber)" }}>{selectedCase.reference}</span>
                <span style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", color: "var(--accent-teal)" }}>{panelMode}</span>
              </div>
              <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 10 }}>
                Order {selectedCase.orderNumber} · Status: <strong>{selectedCase.status}</strong>
              </div>

              {selectedCase.qcNote && (
                <div style={{ padding: 10, borderRadius: 8, background: "var(--bg-input)", fontSize: 12, marginBottom: 12 }}>
                  <strong>QC Findings ({selectedCase.qcBy ?? "QC"}):</strong> {selectedCase.qcNote}
                </div>
              )}

              {panelMode === "inspect" && selectedCase.status === "QC_VERIFIED" ? (
                <>
                  {selectedCase.lines.map((l) => {
                    const verified = l.verifiedQty ?? l.requestedQty;
                    const a = allocMap[l.orderItemId] ?? { restock: 0, quarantine: 0, damaged: 0 };
                    const sum = a.restock + a.quarantine + a.damaged;
                    const updateField = (field: "restock" | "quarantine" | "damaged", rawVal: number) => {
                      const val = Math.max(0, Math.min(verified, Math.floor(rawVal) || 0));
                      setAllocMap((prev) => {
                        const cur = prev[l.orderItemId] ?? { restock: verified, quarantine: 0, damaged: 0 };
                        if (field === "damaged") {
                          const nextQuar = Math.min(cur.quarantine, verified - val);
                          const nextRestock = verified - val - nextQuar;
                          return { ...prev, [l.orderItemId]: { restock: nextRestock, quarantine: nextQuar, damaged: val } };
                        }
                        if (field === "quarantine") {
                          const nextDmg = Math.min(cur.damaged, verified - val);
                          const nextRestock = verified - val - nextDmg;
                          return { ...prev, [l.orderItemId]: { restock: nextRestock, quarantine: val, damaged: nextDmg } };
                        }
                        const rem = verified - val;
                        const nextDmg = Math.min(cur.damaged, rem);
                        const nextQuar = rem - nextDmg;
                        return { ...prev, [l.orderItemId]: { restock: val, quarantine: nextQuar, damaged: nextDmg } };
                      });
                    };

                    return (
                      <div key={l.orderItemId} style={{ padding: 12, borderRadius: 8, border: "1px solid var(--border-subtle)", marginBottom: 12 }}>
                        <div style={{ fontWeight: 700, fontSize: 12.5 }}>{l.productName}</div>
                        <div className="monospace" style={{ fontSize: 11, color: "var(--accent-teal)", marginBottom: 8 }}>
                          {l.sku} · Verified Qty: {verified} (QC Good: {l.qcGoodQty ?? "—"}, Damaged: {l.qcDamagedQty ?? "—"})
                        </div>

                        {(
                          [
                            { key: "restock", label: "1. Restock (Sellable)", color: "var(--status-green)" },
                            { key: "quarantine", label: "2. Quarantine (Hold)", color: "var(--accent-amber)" },
                            { key: "damaged", label: "3. Damaged (Write-Off)", color: "var(--status-red)" },
                          ] as const
                        ).map((opt) => (
                          <div key={opt.key} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                            <span style={{ fontSize: 12, fontWeight: 600, color: opt.color }}>{opt.label}</span>
                            <input
                              type="number"
                              min={0}
                              max={verified}
                              className="input-base"
                              value={a[opt.key]}
                              onChange={(e) => updateField(opt.key, Number(e.target.value) || 0)}
                              style={{ width: 80, textAlign: "right" }}
                            />
                          </div>
                        ))}

                        <div style={{ fontSize: 11.5, fontWeight: 700, marginTop: 6, color: sum === verified ? "var(--status-green)" : "var(--status-red)" }}>
                          Allocated: {sum} / {verified} units {sum === verified ? "✓ Balanced" : "(Must equal verified qty)"}
                        </div>
                      </div>
                    );
                  })}

                  <div style={{ marginBottom: 12 }}>
                    <label style={{ fontSize: 11.5, fontWeight: 700 }}>Classification Note *</label>
                    <textarea
                      className="input-base"
                      rows={2}
                      value={classifyNote}
                      onChange={(e) => setClassifyNote(e.target.value)}
                      placeholder="e.g. Restocked 12 pristine bottles to Bay A-12; scrapped 12 crushed units."
                      style={{ width: "100%", marginTop: 4 }}
                    />
                  </div>

                  <button
                    type="button"
                    className="btn btn-teal"
                    disabled={busy}
                    onClick={() => void handleConfirmClassification()}
                    style={{ width: "100%", padding: "10px 14px", fontWeight: 700 }}
                  >
                    {busy ? "Confirming..." : "Confirm Stock Classification →"}
                  </button>
                </>
              ) : (
                <>
                  <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 8 }}>Audit Timeline ({selectedCase.events.length})</div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {selectedCase.events.map((ev) => (
                      <div key={ev.id} style={{ padding: 10, borderRadius: 8, background: "var(--bg-input)", fontSize: 11.5 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700 }}>
                          <span>{ev.status} ({ev.actorRole ?? "SYSTEM"})</span>
                          <span style={{ color: "var(--text-muted)" }}>{new Date(ev.at).toLocaleDateString()}</span>
                        </div>
                        <div style={{ color: "var(--text-secondary)", marginTop: 2 }}>{ev.note ?? "—"}</div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
