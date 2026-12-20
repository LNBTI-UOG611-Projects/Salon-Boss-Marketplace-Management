"use client";

import { useCallback, useEffect, useState } from "react";
import type { CountBatchDto, StaffCountBoardDto } from "@bossone/shared";
import { warehouseApi, type CountCandidateDto } from "@/lib/warehouse-api";

export default function StockCountsPage() {
  const [board, setBoard] = useState<StaffCountBoardDto | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<"ALL" | "DRAFT" | "SUBMITTED" | "DECIDED">("ALL");
  const [showSummary, setShowSummary] = useState(true);

  // Editable draft lines
  const [lineEdits, setLineEdits] = useState<Record<string, { countedQty: number; reason: string }>>({});
  const [draftNote, setDraftNote] = useState("");

  // Start New Count Batch modal
  const [showNewModal, setShowNewModal] = useState(false);
  const [candidates, setCandidates] = useState<CountCandidateDto[]>([]);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [chosenVariantIds, setChosenVariantIds] = useState<string[]>([]);
  const [newBatchNote, setNewBatchNote] = useState("");

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const syncEditor = (batch: CountBatchDto | null) => {
    if (!batch) return;
    setDraftNote(batch.note ?? "");
    const map: Record<string, { countedQty: number; reason: string }> = {};
    for (const l of batch.lines) {
      map[l.variantId] = { countedQty: l.countedQty, reason: l.reason ?? "" };
    }
    setLineEdits(map);
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await warehouseApi.countBoard();
      setBoard(res);
      setSelectedId((prev) => {
        const nextId = prev && res.batches.some((b) => b.id === prev) ? prev : res.batches[0]?.id ?? null;
        const found = res.batches.find((b) => b.id === nextId) ?? null;
        syncEditor(found);
        return nextId;
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredBatches = (board?.batches ?? []).filter((b) => {
    if (tab === "ALL") return true;
    if (tab === "DRAFT") return b.status === "DRAFT" || b.status === "CORRECTION_REQUESTED";
    if (tab === "SUBMITTED") return b.status === "SUBMITTED";
    return b.status === "APPROVED" || b.status === "REJECTED";
  });

  const activeBatch =
    filteredBatches.find((b) => b.id === selectedId) ?? filteredBatches[0] ?? null;

  const openNewBatchModal = async () => {
    setShowNewModal(true);
    setLoadingCandidates(true);
    setError(null);
    try {
      const cands = await warehouseApi.countCandidates({ take: 20 });
      setCandidates(cands);
      setChosenVariantIds(cands.slice(0, 3).map((c) => c.variantId));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoadingCandidates(false);
    }
  };

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (chosenVariantIds.length === 0) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const lines = chosenVariantIds.map((vid) => {
        const c = candidates.find((x) => x.variantId === vid);
        return { variantId: vid, countedQty: c?.systemQty ?? 0 };
      });
      const created = await warehouseApi.saveCountDraft({
        note: newBatchNote.trim() || "Cycle count batch",
        lines,
      });
      setShowNewModal(false);
      setNewBatchNote("");
      setNotice(`Created new count batch ${created.reference} in PostgreSQL.`);
      await load();
      setSelectedId(created.id);
      syncEditor(created);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveDraft = async (submitAfter: boolean) => {
    if (!activeBatch) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const saved = await warehouseApi.saveCountDraft({
        id: activeBatch.id,
        note: draftNote.trim() || undefined,
        lines: activeBatch.lines.map((l) => {
          const ed = lineEdits[l.variantId] ?? { countedQty: l.countedQty, reason: l.reason ?? "" };
          return {
            variantId: l.variantId,
            countedQty: Math.max(0, Number(ed.countedQty) || 0),
            reason: ed.reason.trim() || undefined,
          };
        }),
      });
      if (submitAfter) {
        const submitted = await warehouseApi.submitCountDraft(saved.id);
        setNotice(`Submitted ${submitted.reference} to Main Owner for discrepancy approval.`);
      } else {
        setNotice(`Saved floor count draft ${saved.reference}.`);
      }
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ height: "100%", overflowY: "auto", padding: 20, background: "var(--bg-base)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 12, marginBottom: 14, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: "var(--accent-teal)", letterSpacing: "0.06em" }}>
            CYCLE AUDIT MODULE • LIVE POSTGRESQL
          </div>
          <h1 style={{ fontSize: 24, fontWeight: 800, color: "var(--text-primary)", marginTop: 2 }}>
            Physical Stock Count & Reconciliation
          </h1>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" className="btn btn-ghost" onClick={() => setShowSummary((s) => !s)}>
            {showSummary ? "Hide Audit Summary ▴" : "Audit Summary ▾"}
          </button>
          <button type="button" className="btn btn-teal" onClick={() => void openNewBatchModal()}>
            + Start New Count Batch
          </button>
        </div>
      </div>

      {showSummary && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(165px, 1fr))", gap: 10, marginBottom: 14 }}>
          <div className="stat-card">
            <div className="stat-card-label">Active Draft Counts</div>
            <div style={{ fontSize: 22, fontWeight: 800 }}>{board?.stats.drafts ?? "—"}</div>
          </div>
          <div className="stat-card">
            <div className="stat-card-label">Pending Owner Approval</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: "var(--status-red)" }}>{board?.stats.submitted ?? "—"}</div>
          </div>
          <div className="stat-card">
            <div className="stat-card-label">Decided This Month</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: "var(--status-green)" }}>{board?.stats.decidedThisMonth ?? "—"}</div>
          </div>
          <div className="stat-card">
            <div className="stat-card-label">Accuracy Match Rate</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: "var(--accent-teal)" }}>
              {board?.stats.matchedPercent !== null && board?.stats.matchedPercent !== undefined ? `${board.stats.matchedPercent}%` : "100%"}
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

      {/* Filter Tabs + Inline Batch Switcher */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 14, flexWrap: "wrap" }}>
        <div style={{ display: "flex", gap: 6 }}>
          {(
            [
              { id: "ALL", label: `All Audits (${board?.batches.length ?? 0})` },
              { id: "DRAFT", label: `Active Counting (${board?.stats.drafts ?? 0})` },
              { id: "SUBMITTED", label: `Submitted (${board?.stats.submitted ?? 0})` },
              { id: "DECIDED", label: "Completed" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={tab === t.id ? "btn btn-teal" : "btn btn-ghost"}
              style={{ fontSize: 11.5, padding: "5px 10px" }}
            >
              {t.label}
            </button>
          ))}
        </div>

        <select
          className="input-base"
          value={activeBatch?.id ?? ""}
          onChange={(e) => {
            const b = filteredBatches.find((x) => x.id === e.target.value) ?? null;
            setSelectedId(b?.id ?? null);
            syncEditor(b);
          }}
          style={{ minWidth: 260, fontSize: 12 }}
        >
          {filteredBatches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.reference} ({b.status}) — {b.lines.length} SKUs
            </option>
          ))}
        </select>
      </div>

      {/* Active Batch Sheet */}
      {loading && !board ? (
        <div style={{ padding: 28, textAlign: "center", color: "var(--text-muted)" }}>Loading stock count batches...</div>
      ) : !activeBatch ? (
        <div style={{ padding: 28, textAlign: "center", color: "var(--text-muted)", background: "var(--bg-card)", borderRadius: 10, border: "1px solid var(--border)" }}>
          No count batches in this view. Click <strong>+ Start New Count Batch</strong> to begin.
        </div>
      ) : (
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 12, padding: 16 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, flexWrap: "wrap", gap: 8 }}>
            <div>
              <span className="monospace" style={{ fontSize: 16, fontWeight: 800, color: "var(--accent-teal)" }}>{activeBatch.reference}</span>
              <span style={{ marginLeft: 10, fontSize: 11.5, fontWeight: 700, padding: "3px 8px", borderRadius: 6, background: "var(--bg-input)" }}>
                {activeBatch.status}
              </span>
              <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
                Counter: {activeBatch.submittedBy ?? "Stock Manager"} · Witness: {activeBatch.witness ?? "—"} · Location: {activeBatch.location ?? "All Bays"}
              </div>
            </div>

            {activeBatch.status === "DRAFT" && (
              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void handleSaveDraft(false)}>
                  Save Draft
                </button>
                <button type="button" className="btn btn-teal" disabled={busy} onClick={() => void handleSaveDraft(true)}>
                  {busy ? "Submitting..." : "Submit to Owner for Approval →"}
                </button>
              </div>
            )}
          </div>

          <div style={{ overflowX: "auto" }}>
            <table className="bossone-table" style={{ width: "100%" }}>
              <thead>
                <tr>
                  <th>SKU & Product</th>
                  <th style={{ textAlign: "right" }}>System Recorded</th>
                  <th style={{ textAlign: "right" }}>Counted Qty</th>
                  <th style={{ textAlign: "right" }}>Variance (Δ)</th>
                  <th>Discrepancy Reason</th>
                </tr>
              </thead>
              <tbody>
                {activeBatch.lines.map((l) => {
                  const ed = lineEdits[l.variantId] ?? { countedQty: l.countedQty, reason: l.reason ?? "" };
                  const delta = ed.countedQty - l.systemQty;
                  const editable = activeBatch.status === "DRAFT";
                  return (
                    <tr key={l.variantId}>
                      <td>
                        <div style={{ fontWeight: 700, fontSize: 12.5 }}>{l.productName}</div>
                        <div className="monospace" style={{ fontSize: 11, color: "var(--accent-teal)" }}>{l.sku} · {l.variantName}</div>
                      </td>
                      <td style={{ textAlign: "right", fontWeight: 700 }}>{l.systemQty}</td>
                      <td style={{ textAlign: "right" }}>
                        {editable ? (
                          <input
                            type="number"
                            min={0}
                            className="input-base"
                            value={ed.countedQty}
                            onChange={(e) =>
                              setLineEdits((prev) => ({
                                ...prev,
                                [l.variantId]: { ...ed, countedQty: Math.max(0, Number(e.target.value) || 0) },
                              }))
                            }
                            style={{ width: 90, textAlign: "right" }}
                          />
                        ) : (
                          <strong>{l.countedQty}</strong>
                        )}
                      </td>
                      <td style={{ textAlign: "right", fontWeight: 800, color: delta === 0 ? "var(--status-green)" : "var(--status-red)" }}>
                        {delta > 0 ? `+${delta}` : delta}
                      </td>
                      <td>
                        {editable ? (
                          <input
                            className="input-base"
                            value={ed.reason}
                            onChange={(e) =>
                              setLineEdits((prev) => ({
                                ...prev,
                                [l.variantId]: { ...ed, reason: e.target.value },
                              }))
                            }
                            placeholder={delta !== 0 ? "Required for variance..." : "Optional note"}
                            style={{ width: "100%", fontSize: 12 }}
                          />
                        ) : (
                          <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>{l.reason ?? "—"}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* New Count Batch Modal */}
      {showNewModal && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200 }}>
          <form onSubmit={handleCreateBatch} style={{ width: 500, maxWidth: "92vw", background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 12, padding: 20 }}>
            <h2 style={{ fontSize: 17, fontWeight: 800, marginBottom: 10 }}>Start New Physical Count Batch</h2>
            <div style={{ marginBottom: 10 }}>
              <label style={{ fontSize: 11.5, fontWeight: 700 }}>Batch Scope / Note</label>
              <input className="input-base" value={newBatchNote} onChange={(e) => setNewBatchNote(e.target.value)} placeholder="e.g. Shift A Bay Sector A spot check" style={{ width: "100%", marginTop: 4 }} />
            </div>
            <div style={{ fontSize: 11.5, fontWeight: 700, marginBottom: 6 }}>Select SKUs to Snapshot ({chosenVariantIds.length} selected)</div>
            <div style={{ maxHeight: 240, overflowY: "auto", border: "1px solid var(--border)", borderRadius: 8, padding: 8, marginBottom: 14 }}>
              {loadingCandidates ? (
                <div style={{ padding: 16, textAlign: "center", fontSize: 12.5, color: "var(--text-muted)" }}>
                  Loading warehouse SKUs from PostgreSQL...
                </div>
              ) : candidates.length === 0 ? (
                <div style={{ padding: 16, textAlign: "center", fontSize: 12.5, color: "var(--text-muted)" }}>
                  No SKUs loaded. Close and click + Start New Count Batch again.
                </div>
              ) : (
                candidates.map((c) => {
                  const checked = chosenVariantIds.includes(c.variantId);
                  return (
                    <label key={c.variantId} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 4px", fontSize: 12.5, cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setChosenVariantIds((prev) =>
                            checked ? prev.filter((id) => id !== c.variantId) : [...prev, c.variantId],
                          )
                        }
                      />
                      <span className="monospace" style={{ color: "var(--accent-teal)", fontWeight: 700 }}>{c.sku}</span>
                      <span style={{ flex: 1 }}>{c.productName}</span>
                      <span style={{ color: "var(--text-muted)" }}>Sys: {c.systemQty}</span>
                    </label>
                  );
                })
              )}
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setShowNewModal(false)}>Cancel</button>
              <button type="submit" className="btn btn-teal" disabled={busy || chosenVariantIds.length === 0}>
                {busy ? "Creating..." : "Create Draft Batch"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
