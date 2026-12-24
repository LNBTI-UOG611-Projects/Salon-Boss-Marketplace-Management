"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  EXCEPTION_SEVERITIES,
  type ExceptionDto,
  type ExceptionSeverity,
  type ExceptionType,
} from "@bossone/shared";
import { exceptionsApi } from "@/lib/warehouse-api";

const STOCK_EXCEPTION_TYPES: ExceptionType[] = [
  "COLLECTION_SHORTAGE",
  "DAMAGED_STOCK",
  "COUNT_DISCREPANCY",
  "RETURN_AWAITING_CLASSIFICATION",
  "BILL_QUANTITY_DIFFERENCE",
  "UNUSUAL_STOCK_CHANGE",
  "AVAILABILITY_PROBLEM",
];

export default function StockExceptionsPage() {
  const [items, setItems] = useState<ExceptionDto[]>([]);
  const [statusFilter, setStatusFilter] = useState<"ALL" | "UNRESOLVED" | "RESOLVED">("UNRESOLVED");
  const [selected, setSelected] = useState<ExceptionDto | null>(null);
  const [noteInput, setNoteInput] = useState("");

  // Raise modal state
  const [showRaiseModal, setShowRaiseModal] = useState(false);
  const [newType, setNewType] = useState<ExceptionType>("COLLECTION_SHORTAGE");
  const [newSeverity, setNewSeverity] = useState<ExceptionSeverity>("HIGH");
  const [newTitle, setNewTitle] = useState("");
  const [newDetails, setNewDetails] = useState("");
  const [needsOwner, setNeedsOwner] = useState(true);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await exceptionsApi.list({
        status: statusFilter === "ALL" ? undefined : statusFilter,
        take: 60,
      });
      setItems(res);
      setSelected((prev) => (prev ? res.find((x) => x.id === prev.id) ?? res[0] ?? null : res[0] ?? null));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRaise = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newTitle.trim().length < 5) {
      setError("Title must be at least 5 characters.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const created = await exceptionsApi.raise({
        type: newType,
        severity: newSeverity,
        title: newTitle.trim(),
        details: newDetails.trim() || undefined,
        needsOwnerDecision: needsOwner,
      });
      setShowRaiseModal(false);
      setNewTitle("");
      setNewDetails("");
      setNotice(`Exception ${created.reference} recorded and routed.`);
      await load();
      setSelected(created);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleUpdate = async (action: "NOTE" | "RESOLVE") => {
    if (!selected || noteInput.trim().length < 3) {
      setError("Please enter at least 3 characters for the update note.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await exceptionsApi.update(selected.id, { action, note: noteInput.trim() });
      setNoteInput("");
      setNotice(action === "RESOLVE" ? `${updated.reference} marked RESOLVED.` : `Note appended to ${updated.reference}.`);
      await load();
      setSelected(updated);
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
          <div style={{ fontSize: 11, fontWeight: 700, color: "var(--status-red)", letterSpacing: "0.06em" }}>
            STOCK EXCEPTION CONSOLE • COLOMBO CENTRAL DC
          </div>
          <h1 style={{ fontSize: 24, fontWeight: 800, color: "var(--text-primary)", marginTop: 2 }}>
            Warehouse Exceptions & Escalations
          </h1>
        </div>
        <button type="button" className="btn btn-teal" onClick={() => setShowRaiseModal(true)}>
          + Raise Stock Exception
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

      <div style={{ display: "flex", gap: 6, marginBottom: 14 }}>
        {(["UNRESOLVED", "RESOLVED", "ALL"] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={statusFilter === st ? "btn btn-teal" : "btn btn-ghost"}
            style={{ fontSize: 11.5, padding: "5px 10px" }}
          >
            {st}
          </button>
        ))}
      </div>

      <div className="sm-page-split" style={{ display: "grid", gridTemplateColumns: "1fr 400px", gap: 16, alignItems: "start" }}>
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 10, overflowX: "auto" }}>
          <table className="bossone-table" style={{ width: "100%" }}>
            <thead>
              <tr>
                <th>Ref</th>
                <th>Title & Type</th>
                <th>Severity</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {loading && !items.length ? (
                <tr><td colSpan={4} style={{ textAlign: "center", padding: 24, color: "var(--text-muted)" }}>Loading exceptions...</td></tr>
              ) : !items.length ? (
                <tr><td colSpan={4} style={{ textAlign: "center", padding: 24, color: "var(--text-muted)" }}>No exceptions in this view.</td></tr>
              ) : (
                items.map((ex) => (
                  <tr
                    key={ex.id}
                    onClick={() => setSelected(ex)}
                    style={{ cursor: "pointer", background: selected?.id === ex.id ? "var(--bg-card-hover)" : "transparent" }}
                  >
                    <td className="monospace" style={{ fontWeight: 700, color: "var(--accent-teal)" }}>{ex.reference}</td>
                    <td>
                      <div style={{ fontWeight: 700, fontSize: 12.5 }}>{ex.title}</div>
                      <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{ex.type.replaceAll("_", " ")}</div>
                    </td>
                    <td>
                      <span
                        style={{
                          padding: "2px 8px",
                          borderRadius: 6,
                          fontSize: 11,
                          fontWeight: 700,
                          color: ex.severity === "CRITICAL" || ex.severity === "HIGH" ? "var(--status-red)" : "var(--accent-amber)",
                          background: ex.severity === "CRITICAL" || ex.severity === "HIGH" ? "#ef44441a" : "#f59e0b1a",
                        }}
                      >
                        {ex.severity}
                      </span>
                    </td>
                    <td style={{ fontSize: 11.5, fontWeight: 600 }}>{ex.status.replaceAll("_", " ")}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Detail & Action Panel */}
        <div className="split-panel" style={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 12, padding: 16 }}>
          {!selected ? (
            <div style={{ color: "var(--text-muted)", fontSize: 12.5 }}>Select an exception to inspect or update.</div>
          ) : (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <span className="monospace" style={{ fontSize: 15, fontWeight: 800, color: "var(--accent-teal)" }}>{selected.reference}</span>
                <span style={{ fontSize: 11, fontWeight: 700 }}>{selected.status.replaceAll("_", " ")}</span>
              </div>
              <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 6 }}>{selected.title}</div>
              {selected.details && (
                <div style={{ padding: 10, borderRadius: 8, background: "var(--bg-input)", fontSize: 12, marginBottom: 12 }}>
                  {selected.details}
                </div>
              )}

              {(selected.product || selected.order) && selected.status !== "RESOLVED" && (
                <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 12 }}>
                  {selected.product && (
                    <Link
                      href={`/workspace/stock/lots?sku=${encodeURIComponent(selected.product.sku)}${selected.type === "DAMAGED_STOCK" ? "&action=WRITE_OFF" : ""}`}
                      className="btn btn-ghost"
                      style={{ width: "100%", justifyContent: "space-between", fontSize: 12, textDecoration: "none" }}
                    >
                      <span>
                        {selected.type === "DAMAGED_STOCK"
                          ? `1. Scrap / Write Off ${selected.product.sku} in Warehouse Lots`
                          : `Inspect ${selected.product.sku} in Warehouse Lots`}
                      </span>
                      <span>→</span>
                    </Link>
                  )}
                  {selected.order && (
                    <Link
                      href="/workspace/stock/preparation"
                      className="btn btn-ghost"
                      style={{ width: "100%", justifyContent: "space-between", fontSize: 12, textDecoration: "none" }}
                    >
                      <span>1. Open {selected.order.number} in Order Preparation</span>
                      <span>→</span>
                    </Link>
                  )}
                </div>
              )}

              {selected.status !== "RESOLVED" && (
                <div style={{ marginBottom: 14 }}>
                  <label style={{ fontSize: 11.5, fontWeight: 700 }}>Update / Resolution Note</label>
                  <textarea
                    className="input-base"
                    rows={2}
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder="Record follow-up action or resolution details..."
                    style={{ width: "100%", marginTop: 4, marginBottom: 8 }}
                  />
                  {selected.status === "OWNER_DECISION_REQUIRED" ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      <div style={{ fontSize: 11.5, color: "var(--accent-amber)", fontWeight: 700 }}>
                        🔒 Escalated to Main Owner — Stock Manager can append notes; Main Owner records final resolution.
                      </div>
                      <button type="button" className="btn btn-navy" disabled={busy} onClick={() => void handleUpdate("NOTE")} style={{ width: "100%" }}>
                        Add Note for Main Owner
                      </button>
                    </div>
                  ) : (
                    <div style={{ display: "flex", gap: 8 }}>
                      <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void handleUpdate("NOTE")} style={{ flex: 1 }}>
                        Add Note
                      </button>
                      <button type="button" className="btn btn-teal" disabled={busy} onClick={() => void handleUpdate("RESOLVE")} style={{ flex: 1 }}>
                        Resolve ✓
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div style={{ fontSize: 11.5, fontWeight: 800, marginBottom: 6 }}>Action Log ({selected.actions.length})</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {selected.actions.map((a) => (
                  <div key={a.id} style={{ padding: 8, borderRadius: 8, background: "var(--bg-input)", fontSize: 11.5 }}>
                    <div style={{ fontWeight: 700 }}>{a.action} · {a.actor ?? "Staff"}</div>
                    <div style={{ color: "var(--text-secondary)" }}>{a.note ?? "—"}</div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Raise Modal */}
      {showRaiseModal && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200 }}>
          <form onSubmit={handleRaise} style={{ width: 460, maxWidth: "92vw", background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 12, padding: 20 }}>
            <h2 style={{ fontSize: 17, fontWeight: 800, marginBottom: 12 }}>Raise Stock Exception</h2>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div>
                <label style={{ fontSize: 11.5, fontWeight: 700 }}>Exception Type</label>
                <select className="input-base" value={newType} onChange={(e) => setNewType(e.target.value as ExceptionType)} style={{ width: "100%", marginTop: 4 }}>
                  {STOCK_EXCEPTION_TYPES.map((t) => <option key={t} value={t}>{t.replaceAll("_", " ")}</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: 11.5, fontWeight: 700 }}>Severity</label>
                <select className="input-base" value={newSeverity} onChange={(e) => setNewSeverity(e.target.value as ExceptionSeverity)} style={{ width: "100%", marginTop: 4 }}>
                  {EXCEPTION_SEVERITIES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: 11.5, fontWeight: 700 }}>Title *</label>
                <input className="input-base" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="e.g. Bay A-04 12 bottles leaking on pallet" style={{ width: "100%", marginTop: 4 }} required />
              </div>
              <div>
                <label style={{ fontSize: 11.5, fontWeight: 700 }}>Details</label>
                <textarea className="input-base" rows={3} value={newDetails} onChange={(e) => setNewDetails(e.target.value)} style={{ width: "100%", marginTop: 4 }} />
              </div>
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
                <input type="checkbox" checked={needsOwner} onChange={(e) => setNeedsOwner(e.target.checked)} />
                Escalate directly to Main Owner for decision
              </label>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 16 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setShowRaiseModal(false)}>Cancel</button>
              <button type="submit" className="btn btn-teal" disabled={busy}>{busy ? "Raising..." : "Raise Exception"}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
