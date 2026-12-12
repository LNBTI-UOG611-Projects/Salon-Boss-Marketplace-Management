"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

const MOCK_LEDGER_PRODUCTS = {
  "KRT-SER-250": { name: "Keratin Smooth Restorative Serum 250ml", category: "Hair Treatment", bay: "Bay A, Rack A-06", barcode: "4792019482501", batch: "LOT-2024-K25", origin: "Sri Lanka", physical: 1440, physicalPack: "120 Pks", reserved: 144, reservedPack: "12 Pks", damaged: 12, damagedPack: "1 Pk", quarantined: 0, quarantinePack: "0 Pk", availablePack: "107 Pks", packSize: 12, unitPrice: 2200 },
  "ARG-OIL-100": { name: "Argan Moisture Hair Oil 100ml", category: "Luxury Hair Care", bay: "Sector A, Rack A-12, Bin 04", barcode: "4792019481023", batch: "LOT-2024-88A", origin: "Morocco / Bottled LK", physical: 240, physicalPack: "10 Pks On-Shelf", reserved: 120, reservedPack: "5 Pks Orders", damaged: 24, damagedPack: "1 Pk Bay B-04", quarantined: 24, quarantinePack: "1 Pk Batch QA", availablePack: "3 Pks", packSize: 24, unitPrice: 1850 },
  "TEA-DLM-500": { name: "Dilmah Premium Ceylon Tea 500g", category: "Beverage Raw Stock", bay: "Bay C, Rack C-02", barcode: "4792019485006", batch: "LOT-2024-T50", origin: "Sri Lanka", physical: 3600, physicalPack: "300 Pks", reserved: 480, reservedPack: "40 Pks", damaged: 0, damagedPack: "0 Pk", quarantined: 0, quarantinePack: "0 Pk", availablePack: "260 Pks", packSize: 12, unitPrice: 950 },
  "CIN-CEY-025": { name: "Ceylon Cinnamon Essence 250ml", category: "Essential Oils", bay: "Bay B, Rack B-07", barcode: "4792019480251", batch: "LOT-2024-C25", origin: "Sri Lanka", physical: 180, physicalPack: "7.5 Pks", reserved: 36, reservedPack: "1.5 Pks", damaged: 24, damagedPack: "1 Pk", quarantined: 0, quarantinePack: "0 Pk", availablePack: "5 Pks", packSize: 24, unitPrice: 1450 },
  "BIS-MUN-490": { name: "Munchee Super Cream Cracker 490g", category: "Food Service Supplies", bay: "Bay D, Rack D-01", barcode: "4792019480497", batch: "LOT-2024-M49", origin: "Sri Lanka", physical: 96, physicalPack: "2 Pks", reserved: 96, reservedPack: "2 Pks", damaged: 0, damagedPack: "0 Pk", quarantined: 0, quarantinePack: "0 Pk", availablePack: "0 Pks", packSize: 48, unitPrice: 420 },
} as const;

export default function StockLotsAdjustmentPage() {
  const searchParams = useSearchParams();
  const requestedSku = searchParams.get("sku") ?? "ARG-OIL-100";
  const selectedSku = requestedSku in MOCK_LEDGER_PRODUCTS ? requestedSku as keyof typeof MOCK_LEDGER_PRODUCTS : "ARG-OIL-100";
  const product = MOCK_LEDGER_PRODUCTS[selectedSku];
  const [adjustType, setAdjustType] = useState<"increase" | "decrease">("increase");
  const [adjustUnits, setAdjustUnits] = useState(48);
  const [reasonCode, setReasonCode] = useState("Physical Cycle Count Reconciliation");
  const [authNote, setAuthNote] = useState("Dock discrepancy resolved after recounting Rack A-12 lower shelf.");
  const [historyFilter, setHistoryFilter] = useState<"all" | "increases" | "decreases">("all");
  const [showSuccessToast, setShowSuccessToast] = useState(false);
  const [physicalStock, setPhysicalStock] = useState<number>(product.physical);
  const [demoHistory, setDemoHistory] = useState<Array<{ date: string; shift: string; type: string; delta: string; deltaColor: string; physicalBefore: number; physicalAfter: number; reason: string }>>([]);

  const initialPhysical = physicalStock;
  const reserved = product.reserved;
  const damaged = product.damaged;
  const quarantined = product.quarantined;

  const currentAvailable = initialPhysical - reserved - damaged - quarantined;
  const ledgerStatus = currentAvailable <= 0 ? "Out of Stock" : currentAvailable < 96 ? "Low Stock Alert" : "Available";

  const projectedPhysical = adjustType === "increase"
    ? initialPhysical + adjustUnits
    : Math.max(0, initialPhysical - adjustUnits);

  const projectedAvailable = adjustType === "increase"
    ? currentAvailable + adjustUnits
    : Math.max(0, currentAvailable - adjustUnits);

  const handleApplyAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    if (adjustUnits <= 0 || !reasonCode) return;
    if (adjustType === "decrease" && adjustUnits > currentAvailable) {
      window.alert(`This demo cannot reduce by ${adjustUnits} units; only ${currentAvailable} units are available to sell.`);
      return;
    }
    setDemoHistory((entries) => [{ date: "Just now", shift: "Local demo · Not synced", type: reasonCode, delta: `${adjustType === "increase" ? "+" : "-"}${adjustUnits} Units`, deltaColor: adjustType === "increase" ? "var(--status-green)" : "var(--status-red)", physicalBefore: initialPhysical, physicalAfter: projectedPhysical, reason: authNote || "No note added" }, ...entries]);
    setPhysicalStock(projectedPhysical);
    localStorage.setItem(`bossone-stock-ledger-${selectedSku}`, JSON.stringify({ physical: projectedPhysical, reasonCode, authNote, delta: adjustType === "increase" ? adjustUnits : -adjustUnits }));
    setShowSuccessToast(true);
    setTimeout(() => {
      setShowSuccessToast(false);
    }, 4000);
  };

  const historyEntries = [...demoHistory, ...(selectedSku === "ARG-OIL-100" ? [
    {
      date: "Today, 09:15 AM", shift: "Shift A · Rec#ADJ-4409",
      type: "Cycle Count Reconciliation", delta: "+48 Units (+2 Pk)",
      deltaColor: "var(--status-green)", physicalBefore: 240, physicalAfter: 288,
      reason: "Physical count recount on Bay A-12",
    },
    {
      date: "22 Oct 2024, 16:30 PM", shift: "Shift B · Rec#ADJ-4381",
      type: "Damaged Stock Segregation", delta: "-24 Units (-1 Pk)",
      deltaColor: "var(--status-red)", physicalBefore: 264, physicalAfter: 240,
      reason: "Quarantine hold moved to Bay B-04",
    },
    {
      date: "19 Oct 2024, 11:00 AM", shift: "Shift A · Rec#ADJ-4310",
      type: "Inbound GRN-2024-0842", delta: "+120 Units (+5 Pk)",
      deltaColor: "var(--status-green)", physicalBefore: 144, physicalAfter: 264,
      reason: "Verified PO from Moroccan Supplier",
    },
    {
      date: "14 Oct 2024, 14:15 PM", shift: "Shift B · Rec#ADJ-4255",
      type: "Damaged Seal Write-off", delta: "-12 Units (-0.5 Pk)",
      deltaColor: "var(--status-red)", physicalBefore: 156, physicalAfter: 144,
      reason: "Crushed carton write-off authorised by Owner",
    },
    {
      date: "08 Oct 2024, 10:00 AM", shift: "Shift A · Rec#ADJ-4190",
      type: "Supplier Batch Return", delta: "-24 Units (-1 Pk)",
      deltaColor: "var(--status-red)", physicalBefore: 180, physicalAfter: 156,
      reason: "Consignor recall claim #CLM-89",
    },
  ] : [])];
  const visibleHistory = historyEntries.filter((entry) => historyFilter === "all"
    || (historyFilter === "increases" ? entry.delta.startsWith("+") : entry.delta.startsWith("-")));

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", background: "var(--bg-base)" }}>

      {/* ── Page Header ─────────────────────────────── */}
      <div style={{
        padding: "16px 20px 14px",
        borderBottom: "1px solid var(--border)",
        background: "var(--bg-surface)",
        flexShrink: 0,
      }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, fontWeight: 700, color: "var(--text-muted)" }}>
            <Link href="/workspace/stock/inventory" style={{ color: "var(--text-muted)", textDecoration: "none" }}>
              ← BACK TO UI03: WAREHOUSE INVENTORY &amp; AVAILABILITY
            </Link>
            <span>/</span>
            <span style={{ color: "var(--accent-teal)" }}>ADJUSTMENT LEDGER</span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--text-muted)" }}>
              <span>📍 Colombo Main · {product.bay}</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11, color: "var(--status-green)", fontWeight: 700 }}>
              <span>🛡 Responsible Officer: Rajan P. (EMP#BOS-104)</span>
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <h1 style={{ fontSize: 24, fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.02em" }}>
                Stock Quantity Management
              </h1>
              <span style={{
                background: "#0b1e36", color: "#38bdf8",
                fontSize: 11, fontWeight: 800, padding: "2px 8px", borderRadius: 4,
              }}>
                SKU: {selectedSku}
              </span>
            </div>
            <p style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 2 }}>
              Record an authorised physical count adjustment and review this SKU’s stock movement history.
            </p>
          </div>
        </div>
      </div>

      {/* Toast Notification */}
      {showSuccessToast && (
        <div style={{
          position: "fixed", top: 70, right: 24, zIndex: 100,
          background: "#065f46", color: "#ffffff", padding: "12px 20px",
          borderRadius: 8, boxShadow: "0 10px 25px rgba(0,0,0,0.4)",
          display: "flex", alignItems: "center", gap: 10, fontSize: 13, fontWeight: 700,
        }}>
          <span>✓</span>
          <span>Demo adjustment applied on this page: {adjustType === "increase" ? "+" : "-"}{adjustUnits} units. Browser only; not saved to Supabase.</span>
        </div>
      )}

      {/* ── Main 2-Column Split ─────────────────────── */}
      <div style={{ flex: 1, display: "flex", overflow: "hidden" }}>

        {/* ── Left Column: Adjustment Form & Specs ───── */}
        <div style={{ flex: "0 0 520px", borderRight: "1px solid var(--border)", overflowY: "auto", padding: "18px 20px" }}>

          {/* Product Profile Spec */}
          <div style={{
            background: "var(--bg-surface)", border: "1px solid var(--border)",
            borderRadius: 10, padding: "16px", marginBottom: 16,
          }}>
            <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
              <div style={{
                width: 52, height: 52, borderRadius: 8, background: "#f8fafc",
                border: "1px solid var(--border)", display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: 26, flexShrink: 0,
              }}>
                🧴
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <div>
                    <div style={{ fontSize: 10.5, fontWeight: 800, color: "var(--text-muted)", letterSpacing: "0.08em" }}>
                      {product.category.toUpperCase()}
                    </div>
                    <div style={{ fontSize: 15, fontWeight: 800, color: "var(--text-primary)" }}>
                      {product.name}
                    </div>
                  </div>
                  <span className="monospace" style={{ fontSize: 11, color: "var(--text-muted)" }}>
                    Barcode: {product.barcode}
                  </span>
                </div>
                <div style={{ display: "flex", gap: 12, fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>
                  <span>Batch ref: <strong>{product.batch}</strong></span>
                  <span>Origin: {product.origin}</span>
                </div>
              </div>
            </div>

            {/* Wholesale Specs */}
            <div style={{
              marginTop: 12, background: "var(--bg-input)", border: "1px solid var(--border)",
              borderRadius: 8, padding: "10px 12px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8,
              fontSize: 11.5,
            }}>
              <div>
                <div style={{ color: "var(--text-muted)" }}>Wholesale Contract:</div>
                <div style={{ fontWeight: 700, color: "var(--text-primary)" }}>1 Master Pack = {product.packSize} Units</div>
                <div style={{ color: "var(--text-muted)", marginTop: 2 }}>Pack size is recorded for this SKU’s wholesale tier.</div>
              </div>
              <div>
                <div style={{ color: "var(--text-muted)" }}>Wholesale Tier Rate:</div>
                <div style={{ fontWeight: 700, color: "var(--accent-teal)" }}>LKR {product.unitPrice.toLocaleString()}/u · LKR {(product.unitPrice * product.packSize).toLocaleString()}/Pk</div>
                <div style={{ color: "var(--status-green)", marginTop: 2 }}>Admin Locked 🔒</div>
              </div>
            </div>
          </div>

          {/* Physical Ledger Balance Box */}
          <div style={{
            background: "var(--bg-surface)", border: "1px solid var(--border)",
            borderRadius: 10, padding: "16px", marginBottom: 16,
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <span style={{ fontSize: 11, fontWeight: 800, color: "var(--text-muted)", letterSpacing: "0.08em" }}>
                PHYSICAL LEDGER BALANCE
              </span>
              <span style={{ fontSize: 10.5, fontWeight: 800, background: "#fef3c7", color: "#b45309", padding: "2px 8px", borderRadius: 4 }}>
                Status: {ledgerStatus}
              </span>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 6, textAlign: "center" }}>
              <div style={{ background: "var(--bg-input)", border: "1px solid var(--border)", borderRadius: 6, padding: "8px 4px" }}>
                <div style={{ fontSize: 9.5, color: "var(--text-muted)", fontWeight: 700 }}>PHYSICAL</div>
                <div style={{ fontSize: 16, fontWeight: 900, color: "var(--text-primary)" }}>{initialPhysical}</div>
                <div style={{ fontSize: 9.5, color: "var(--text-muted)" }}>{product.physicalPack}</div>
              </div>
              <div style={{ background: "var(--bg-input)", border: "1px solid var(--border)", borderRadius: 6, padding: "8px 4px" }}>
                <div style={{ fontSize: 9.5, color: "var(--text-muted)", fontWeight: 700 }}>(−) RESERV.</div>
                <div style={{ fontSize: 16, fontWeight: 800, color: "var(--text-primary)" }}>{reserved}</div>
                <div style={{ fontSize: 9.5, color: "var(--text-muted)" }}>{product.reservedPack}</div>
              </div>
              <div style={{ background: "var(--bg-input)", border: "1px solid var(--border)", borderRadius: 6, padding: "8px 4px" }}>
                <div style={{ fontSize: 9.5, color: "var(--status-red)", fontWeight: 700 }}>(−) DMG.</div>
                <div style={{ fontSize: 16, fontWeight: 800, color: "var(--status-red)" }}>{damaged}</div>
                <div style={{ fontSize: 9.5, color: "var(--text-muted)" }}>{product.damagedPack}</div>
              </div>
              <div style={{ background: "var(--bg-input)", border: "1px solid var(--border)", borderRadius: 6, padding: "8px 4px" }}>
                <div style={{ fontSize: 9.5, color: "var(--accent-amber)", fontWeight: 700 }}>(−) Q/A</div>
                <div style={{ fontSize: 16, fontWeight: 800, color: "var(--accent-amber)" }}>{quarantined}</div>
                <div style={{ fontSize: 9.5, color: "var(--text-muted)" }}>{product.quarantinePack}</div>
              </div>
              <div style={{ background: "#fef3c730", border: "1px solid #fef3c7", borderRadius: 6, padding: "8px 4px" }}>
                <div style={{ fontSize: 9.5, color: "var(--accent-amber)", fontWeight: 800 }}>AVAILABLE</div>
                <div style={{ fontSize: 16, fontWeight: 900, color: "var(--accent-amber)" }}>{currentAvailable}</div>
                <div style={{ fontSize: 9.5, color: "var(--accent-amber)" }}>{product.availablePack} available</div>
              </div>
            </div>
          </div>

          {/* Interactive Adjustment Form */}
          <form onSubmit={handleApplyAdjustment} style={{
            background: "var(--bg-surface)", border: "1px solid var(--border)",
            borderRadius: 10, padding: "16px",
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ width: 8, height: 8, borderRadius: "50%", background: "var(--accent-teal)" }} />
                <span style={{ fontSize: 13, fontWeight: 800, color: "var(--text-primary)" }}>Physical Stock Adjustment</span>
              </div>
              <span style={{ fontSize: 11, color: "var(--text-muted)" }}>Ledger Action</span>
            </div>

            {/* Toggle Increase / Decrease */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 14 }}>
              <button
                type="button"
                onClick={() => setAdjustType("increase")}
                style={{
                  padding: "10px", borderRadius: 8, cursor: "pointer",
                  background: adjustType === "increase" ? "#16a34a" : "var(--bg-input)",
                  color: adjustType === "increase" ? "#ffffff" : "var(--text-secondary)",
                  border: `1px solid ${adjustType === "increase" ? "#16a34a" : "var(--border)"}`,
                  fontWeight: 700, fontSize: 12, display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
                }}
              >
                <span>[+] Increase Physical Stock</span>
              </button>
              <button
                type="button"
                onClick={() => setAdjustType("decrease")}
                style={{
                  padding: "10px", borderRadius: 8, cursor: "pointer",
                  background: adjustType === "decrease" ? "#dc2626" : "var(--bg-input)",
                  color: adjustType === "decrease" ? "#ffffff" : "var(--text-secondary)",
                  border: `1px solid ${adjustType === "decrease" ? "#dc2626" : "var(--border)"}`,
                  fontWeight: 700, fontSize: 12, display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
                }}
              >
                <span>[−] Decrease Physical Stock</span>
              </button>
            </div>

            {/* Quantity Input */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 14 }}>
              <div>
                <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: "var(--text-muted)", marginBottom: 4 }}>
                  Quantity to Adjust (Units)
                </label>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <input
                    type="number"
                    min="1"
                    max="1000"
                    value={adjustUnits}
                    onChange={(e) => setAdjustUnits(parseInt(e.target.value) || 0)}
                    className="input-base"
                    style={{ width: "100%", padding: "8px 12px", fontSize: 16, fontWeight: 800 }}
                  />
                </div>
                <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>
                  = {Math.round((adjustUnits / product.packSize) * 10) / 10} Master Wholesale Packs (LKR {(adjustUnits * product.unitPrice).toLocaleString()})
                </div>
              </div>

              <div>
                <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: "var(--text-muted)", marginBottom: 4 }}>
                  Reason Code (Mandatory) *
                </label>
                <select
                  value={reasonCode}
                  onChange={(e) => setReasonCode(e.target.value)}
                  className="input-base"
                  style={{ width: "100%", padding: "8px 10px", fontSize: 12 }}
                >
                  <option>Physical Cycle Count Reconciliation</option>
                  <option>Damaged Stock Segregation</option>
                  <option>Supplier Return Intake</option>
                  <option>Storefront Display Sample</option>
                  <option>Quarantine Transfer Bay B</option>
                </select>
                <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>
                  Category: Internal Audit Ledger
                </div>
              </div>
            </div>

            {/* Notes */}
            <div style={{ marginBottom: 14 }}>
              <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: "var(--text-muted)", marginBottom: 4 }}>
                Authorised Notes / Internal Memo
              </label>
              <textarea
                value={authNote}
                onChange={(e) => setAuthNote(e.target.value)}
                rows={2}
                className="input-base"
                style={{ width: "100%", padding: "8px 12px", fontSize: 12 }}
              />
            </div>

            {/* Real-time Projected Ledger Impact */}
            <div style={{
              background: "#0284c715", border: "1px solid #0284c740",
              borderRadius: 8, padding: "12px", marginBottom: 14,
            }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <span style={{ fontSize: 11, fontWeight: 800, color: "#0284c7" }}>REAL-TIME PROJECTED LEDGER</span>
                <span style={{ fontSize: 11, color: "var(--status-green)", fontWeight: 700 }}>✓ Non-negative Guardrail Passed</span>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, fontSize: 12 }}>
                <div>
                  <div style={{ color: "var(--text-muted)" }}>Physical Stock Impact:</div>
                  <div style={{ fontWeight: 800, color: "var(--text-primary)" }}>
                    {initialPhysical}u → <strong style={{ color: adjustType === "increase" ? "var(--status-green)" : "var(--status-red)" }}>{projectedPhysical} Units</strong>
                  </div>
                </div>
                <div>
                  <div style={{ color: "var(--text-muted)" }}>Sellable Available Impact:</div>
                  <div style={{ fontWeight: 800, color: "var(--text-primary)" }}>
                    {currentAvailable}u → <strong style={{ color: adjustType === "increase" ? "var(--status-green)" : "var(--status-red)" }}>{projectedAvailable} Units</strong>
                  </div>
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="btn btn-teal"
              style={{ width: "100%", padding: "11px", justifyContent: "center", fontSize: 13, fontWeight: 700 }}
            >
              Preview Ledger Adjustment
            </button>
            <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 8, textAlign: "center" }}>
              Frontend demo only; connect the backend before recording real stock changes.
            </div>
          </form>
        </div>

        {/* ── Right Column: Stock Adjustment History ───── */}
        <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden", minWidth: 0, padding: "18px 20px" }}>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <div>
              <div style={{ fontSize: 15, fontWeight: 800, color: "var(--text-primary)" }}>
                Stock Adjustment History
              </div>
              <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                Permanent ledger history for SKU: {selectedSku}
              </div>
            </div>

            <div style={{ display: "flex", gap: 4 }}>
              {[
                { label: `All (${historyEntries.length})`, value: "all" as const },
                { label: "Increases (+)", value: "increases" as const },
                { label: "Decreases (−)", value: "decreases" as const },
              ].map((tab) => (
                <button
                  key={tab.value}
                  onClick={() => setHistoryFilter(tab.value)}
                  style={{
                    background: historyFilter === tab.value ? "var(--accent-teal)" : "var(--bg-input)",
                    color: historyFilter === tab.value ? "#ffffff" : "var(--text-secondary)",
                    border: `1px solid ${historyFilter === tab.value ? "var(--accent-teal)" : "var(--border)"}`,
                    padding: "4px 10px", borderRadius: 6, fontSize: 11.5, fontWeight: 600, cursor: "pointer",
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* History Table */}
          <div style={{ flex: 1, overflowY: "auto", background: "var(--bg-surface)", border: "1px solid var(--border)", borderRadius: 10 }}>
            <table className="bossone-table">
              <thead>
                <tr>
                  <th>Date &amp; Time</th>
                  <th>Adjustment Type</th>
                  <th>Delta Units</th>
                  <th>Physical Ledger</th>
                  <th>Reason &amp; Notes</th>
                </tr>
              </thead>
              <tbody>
                {visibleHistory.map((h, i) => (
                  <tr key={i}>
                    <td>
                      <div style={{ fontWeight: 700, color: "var(--text-primary)" }}>{h.date}</div>
                      <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{h.shift}</div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600, color: "var(--text-primary)" }}>{h.type}</div>
                    </td>
                    <td>
                      <span style={{ fontWeight: 800, color: h.deltaColor, fontSize: 13 }}>
                        {h.delta}
                      </span>
                    </td>
                    <td>
                      <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                        {h.physicalBefore} → <strong style={{ color: "var(--text-primary)" }}>{h.physicalAfter}</strong>
                      </div>
                    </td>
                    <td>
                      <div style={{ fontSize: 11.5, color: "var(--text-secondary)" }}>{h.reason}</div>
                    </td>
                  </tr>
                ))}
                {visibleHistory.length === 0 && <tr><td colSpan={5} style={{ padding: 28, textAlign: "center", color: "var(--text-muted)" }}>No sample adjustment history is available for this SKU.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
