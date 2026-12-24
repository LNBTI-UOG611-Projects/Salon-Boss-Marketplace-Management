"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ACTION_EFFECT,
  STOCK_ACTIONS,
  availableStock,
  type StockAction,
  type StockDetailDto,
  type WarehouseRowDto,
} from "@bossone/shared";
import { warehouseApi } from "@/lib/warehouse-api";

const ACTION_LABELS: Record<StockAction, { label: string; desc: string; color: string }> = {
  RECEIVE: { label: "Receive Stock (+Physical)", desc: "Add newly received units to physical shelf stock.", color: "var(--status-green)" },
  DAMAGE: { label: "Mark Damaged (+Damaged)", desc: "Flag broken/leaking units so they cannot be sold.", color: "var(--status-red)" },
  QUARANTINE: { label: "Hold in Quarantine (+Quarantined)", desc: "Set units aside for QC/lab inspection.", color: "var(--accent-amber)" },
  RELEASE: { label: "Release Quarantine (-Quarantined)", desc: "Return cleared quarantine units to sellable pool.", color: "var(--accent-teal)" },
  WRITE_OFF: { label: "Write Off Damaged (-Physical, -Damaged)", desc: "Scrap previously damaged units permanently.", color: "var(--status-orange)" },
};

export default function WarehouseLotsPage() {
  const searchParams = useSearchParams();
  const initialSku = searchParams.get("sku") ?? "";
  const initialAction = searchParams.get("action") as StockAction | null;
  const preferQuarantine = searchParams.get("quarantine") === "1";

  const [skuList, setSkuList] = useState<WarehouseRowDto[]>([]);
  const [selectedSku, setSelectedSku] = useState<string>(initialSku);
  const [detail, setDetail] = useState<StockDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Adjustment form state
  const [action, setAction] = useState<StockAction>(
    initialAction && STOCK_ACTIONS.includes(initialAction) ? initialAction : "RECEIVE",
  );
  const [quantity, setQuantity] = useState<number>(6);
  const [reason, setReason] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);

  const loadDetail = useCallback(async (skuOrId: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await warehouseApi.variantDetail(skuOrId);
      setDetail(res);
      setSelectedSku(res.row.sku);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void warehouseApi
      .inventory({ pageSize: 50 })
      .then((res) => {
        setSkuList(res.rows);
        const quarRow = preferQuarantine ? res.rows.find((r) => r.figures.quarantined > 0) : undefined;
        const target = initialSku || quarRow?.sku || res.rows[0]?.sku;
        if (target) void loadDetail(target);
      })
      .catch((e) => {
        setError((e as Error).message);
        setLoading(false);
      });
  }, [initialSku, preferQuarantine, loadDetail]);

  const handleApplyMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    if (!reason.trim()) {
      setError("Please enter a clear audit reason for this stock adjustment.");
      return;
    }
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      await warehouseApi.moveStock(detail.row.variantId, {
        action,
        quantity: Number(quantity),
        reason: reason.trim(),
      });
      setNotice(`Recorded ${action} of ${quantity} units for ${detail.row.sku} in stock ledger.`);
      setReason("");
      await loadDetail(detail.row.sku);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  // Live preview of before -> after figures
  const previewAfter = detail
    ? (() => {
        const eff = ACTION_EFFECT[action];
        const qty = Math.max(0, Number(quantity) || 0);
        const fig = {
          physical: detail.row.figures.physical + eff.physical * qty,
          reserved: detail.row.figures.reserved,
          damaged: detail.row.figures.damaged + eff.damaged * qty,
          quarantined: detail.row.figures.quarantined + eff.quarantined * qty,
        };
        return { ...fig, available: availableStock(fig) };
      })()
    : null;

  return (
    <div style={{ height: "100%", overflowY: "auto", padding: 20, background: "var(--bg-base)" }}>
      {/* Header & SKU Selector */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 12, marginBottom: 16, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: "var(--accent-teal)", letterSpacing: "0.06em" }}>
            WAREHOUSE LOTS & QUANTITY ADJUSTMENTS
          </div>
          <h1 style={{ fontSize: 24, fontWeight: 800, color: "var(--text-primary)", marginTop: 2 }}>
            {detail ? `${detail.row.productName} (${detail.row.sku})` : "Warehouse Lot Ledger"}
          </h1>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <label style={{ fontSize: 12, color: "var(--text-muted)", fontWeight: 600 }}>Switch SKU:</label>
          <select
            className="input-base"
            value={selectedSku}
            onChange={(e) => void loadDetail(e.target.value)}
            style={{ minWidth: 260, fontSize: 12.5 }}
          >
            {skuList.map((item) => (
              <option key={item.variantId} value={item.sku}>
                {item.sku} — {item.productName} ({item.available} avail{item.figures.quarantined > 0 ? ` · ${item.figures.quarantined} QUARANTINED` : ""})
              </option>
            ))}
          </select>
        </div>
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

      {loading && !detail ? (
        <div style={{ padding: 32, textAlign: "center", color: "var(--text-muted)" }}>Loading SKU ledger...</div>
      ) : detail ? (
        <div className="sm-page-split" style={{ display: "grid", gridTemplateColumns: "1fr 390px", gap: 16, alignItems: "start" }}>
          {/* Left: Live Figures + Ledger + Reservations */}
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 10 }}>
              <div className="stat-card">
                <div className="stat-card-label">Physical</div>
                <div style={{ fontSize: 22, fontWeight: 800 }}>{detail.row.figures.physical}</div>
              </div>
              <div className="stat-card">
                <div className="stat-card-label">Reserved</div>
                <div style={{ fontSize: 22, fontWeight: 800, color: "var(--accent-amber)" }}>{detail.row.figures.reserved}</div>
              </div>
              <div className="stat-card">
                <div className="stat-card-label">Damaged</div>
                <div style={{ fontSize: 22, fontWeight: 800, color: "var(--status-red)" }}>{detail.row.figures.damaged}</div>
              </div>
              <div className="stat-card">
                <div className="stat-card-label">Quarantined</div>
                <div style={{ fontSize: 22, fontWeight: 800, color: "var(--status-yellow)" }}>{detail.row.figures.quarantined}</div>
              </div>
              <div className="stat-card">
                <div className="stat-card-label">Available</div>
                <div style={{ fontSize: 22, fontWeight: 800, color: "var(--status-green)" }}>{detail.row.available}</div>
              </div>
            </div>

            {/* Active Reservations */}
            <div style={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 10, padding: 14 }}>
              <div style={{ fontSize: 12, fontWeight: 800, color: "var(--text-primary)", marginBottom: 10 }}>
                Open Order Reservations ({detail.reservations.length})
              </div>
              {detail.reservations.length === 0 ? (
                <div style={{ fontSize: 12, color: "var(--text-muted)" }}>No open customer orders currently reserving this SKU.</div>
              ) : (
                <table className="bossone-table" style={{ width: "100%" }}>
                  <thead>
                    <tr>
                      <th>Order #</th>
                      <th>Salon</th>
                      <th>Status</th>
                      <th style={{ textAlign: "right" }}>Qty Reserved</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.reservations.map((res) => (
                      <tr key={res.orderId}>
                        <td className="monospace" style={{ fontWeight: 700, color: "var(--accent-teal)" }}>{res.orderNumber}</td>
                        <td>{res.customer ?? "Salon Customer"}</td>
                        <td>{res.status}</td>
                        <td style={{ textAlign: "right", fontWeight: 700 }}>{res.quantity}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* Movement Ledger */}
            <div style={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 10, padding: 14 }}>
              <div style={{ fontSize: 12, fontWeight: 800, color: "var(--text-primary)", marginBottom: 10 }}>
                Immutable Stock Movement Ledger ({detail.movements.length} recent)
              </div>
              <div style={{ overflowX: "auto" }}>
                <table className="bossone-table" style={{ width: "100%" }}>
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>Kind</th>
                      <th style={{ textAlign: "right" }}>Before → After</th>
                      <th>Actor</th>
                      <th>Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.movements.map((m) => (
                      <tr key={m.id}>
                        <td style={{ fontSize: 11.5, color: "var(--text-muted)", whiteSpace: "nowrap" }}>
                          {new Date(m.at).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                        </td>
                        <td style={{ fontSize: 11.5, fontWeight: 700 }}>{m.kind.replaceAll("_", " ")}</td>
                        <td className="monospace" style={{ textAlign: "right", fontSize: 12 }}>
                          {m.physicalBefore} → <strong>{m.physicalAfter}</strong>
                        </td>
                        <td style={{ fontSize: 11.5 }}>{m.actor ?? "System"}</td>
                        <td style={{ fontSize: 11.5, color: "var(--text-secondary)" }}>{m.reason ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Right: Direct Adjustment Form */}
          <form
            onSubmit={handleApplyMovement}
            className="split-panel"
            style={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 12, padding: 16 }}
          >
            <div style={{ fontSize: 14, fontWeight: 800, color: "var(--text-primary)", marginBottom: 4 }}>
              Record Stock Movement
            </div>
            <p style={{ fontSize: 11.5, color: "var(--text-muted)", marginBottom: 14 }}>
              Records an immutable stock movement and updates warehouse inventory levels atomically.
            </p>

            <div style={{ marginBottom: 12 }}>
              <label style={{ display: "block", fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Action Type</label>
              <select
                className="input-base"
                value={action}
                onChange={(e) => setAction(e.target.value as StockAction)}
                style={{ width: "100%" }}
              >
                {STOCK_ACTIONS.map((act) => (
                  <option key={act} value={act}>
                    {ACTION_LABELS[act].label}
                  </option>
                ))}
              </select>
              <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>{ACTION_LABELS[action].desc}</div>
            </div>

            <div style={{ marginBottom: 12 }}>
              <label style={{ display: "block", fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Quantity (Units)</label>
              <input
                type="number"
                min={1}
                max={100000}
                className="input-base"
                value={quantity}
                onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                style={{ width: "100%" }}
                required
              />
            </div>

            <div style={{ marginBottom: 14 }}>
              <label style={{ display: "block", fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Audit Reason *</label>
              <textarea
                className="input-base"
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Bay A-04 broken seal on 6 bottles during handling"
                style={{ width: "100%" }}
                required
              />
            </div>

            {previewAfter && (
              <div style={{ padding: 10, borderRadius: 8, background: "var(--bg-input)", border: "1px solid var(--border-subtle)", marginBottom: 14, fontSize: 11.5 }}>
                <div style={{ fontWeight: 700, marginBottom: 6 }}>Preview After Saving:</div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>Physical: {detail.row.figures.physical} → <strong>{previewAfter.physical}</strong></span>
                  <span>Available: {detail.row.available} → <strong style={{ color: "var(--status-green)" }}>{previewAfter.available}</strong></span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4 }}>
                  <span>Damaged: {detail.row.figures.damaged} → <strong>{previewAfter.damaged}</strong></span>
                  <span>Quarantined: {detail.row.figures.quarantined} → <strong>{previewAfter.quarantined}</strong></span>
                </div>
              </div>
            )}

            <button type="submit" className="btn btn-teal" disabled={submitting} style={{ width: "100%", padding: "10px 14px", fontWeight: 700 }}>
              {submitting ? "Saving Movement..." : "Post Movement to Ledger →"}
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
