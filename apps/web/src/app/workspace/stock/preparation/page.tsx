"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";

export default function OrderPreparationPage() {
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useState("All (4)");
  const [selectedOrderIndex, setSelectedOrderIndex] = useState(0);
  const [showSuccessToast, setShowSuccessToast] = useState(false);
  const [handedOff, setHandedOff] = useState(false);
  const [orderSearch, setOrderSearch] = useState("");

  // Verification state for checklist items
  const [verifiedLines, setVerifiedLines] = useState<{ [key: string]: boolean }>({
    "line-1": true,
    "line-2": true,
    "line-3": true,
  });

  const orders = [
    {
      id: "ORD-2024-8842",
      orderNo: "#ORD-2024-8842",
      time: "24 Oct, 11:15 AM",
      customer: "Salon Glow & Spa",
      hub: "Colombo 07 Central Branch",
      skusInfo: "3 SKUs · 132 / 144 Units",
      badge: "Shortage Resolved",
      badgeType: "warning",
      statusText: "Current Order →",
      billRef: "WH-BILL-9042",
      wave: "Wave 4 (Evening Hub)",
      officer: "Rajan P. (EMP#BOS-104)",
      rate: "91.6% (132 / 144 Btls)",
      items: [
        {
          id: "line-1",
          name: "Keratin Smooth Restorative Serum 250ml",
          sku: "KRT-SER-250",
          ordered: "72 Bottles",
          orderedSub: "6 Packs × 12",
          collected: "72 Bottles",
          collectedSub: "Matched 100%",
          ratio: "12 btls / pack · MOQ: 6 · LKR 29,400/pk",
          condition: "Good Condition",
          statusColor: "#16a34a",
        },
        {
          id: "line-2",
          name: "Argan Moisture Hair Oil 100ml",
          sku: "ARG-OIL-100",
          ordered: "48 Bottles",
          orderedSub: "2 Packs × 24",
          collected: "36 Bottles",
          collectedSub: "-12 Btls Short",
          ratio: "24 btls / pack · MOQ: 12 · LKR 44,400/pk",
          condition: "36 Inspected",
          statusColor: "#d97706",
          note: "Authorised Shortage Resolution: Reorder slip #RS-402 issued. Customer notified for partial dispatch approval. Approved by Dispatch Lead.",
        },
        {
          id: "line-3",
          name: "Intensive Scalp Treatment Ampoules 50ml",
          sku: "TRT-AMP-50",
          ordered: "24 Bottles",
          orderedSub: "2 Packs × 12",
          collected: "24 Bottles",
          collectedSub: "Matched 100%",
          ratio: "12 btls / pack · MOQ: 6 · LKR 37,200/pk",
          condition: "Good Condition",
          statusColor: "#16a34a",
        },
      ],
    },
    {
      id: "ORD-2024-8841",
      orderNo: "#ORD-2024-8841",
      time: "24 Oct, 10:45 AM",
      customer: "Nirvana Wellness Sanctuary",
      hub: "Kandy Hub Consignment",
      skusInfo: "5 SKUs · 320 Units Collected",
      badge: "Collected (100%)",
      badgeType: "success",
      statusText: "Queued #2",
      billRef: "WH-BILL-9038",
      wave: "Wave 4 (Evening Hub)",
      officer: "S. Muthu",
      rate: "100%",
      items: [],
    },
    {
      id: "ORD-2024-8839",
      orderNo: "#ORD-2024-8839",
      time: "24 Oct, 09:30 AM",
      customer: "Crown Salon Chain",
      hub: "Negombo Hub Outstation",
      skusInfo: "4 SKUs · 216 Units Collected",
      badge: "Collected (100%)",
      badgeType: "success",
      statusText: "Queued #3",
      billRef: "WH-BILL-9035",
      wave: "Wave 3",
      officer: "Dilshan T.",
      rate: "100%",
      items: [],
    },
  ];

  const currentOrder = orders[selectedOrderIndex];

  useEffect(() => {
    const requestedOrder = searchParams.get("order")?.replace(/^#/, "");
    if (!requestedOrder) return;
    const index = orders.findIndex((order) => order.id === requestedOrder);
    if (index >= 0) setSelectedOrderIndex(index);
  }, [searchParams]);

  const toggleLineVerified = (lineId: string) => {
    setVerifiedLines((prev) => ({
      ...prev,
      [lineId]: !prev[lineId],
    }));
  };

  const handleCompletePacking = () => {
    const requiredLines = currentOrder.items.map((item) => item.id);
    if (requiredLines.some((line) => !verifiedLines[line])) {
      window.alert("Verify each product line before handing the order to QC.");
      return;
    }
    setHandedOff(true);
    setShowSuccessToast(true);
    setTimeout(() => setShowSuccessToast(false), 4000);
  };

  return (
    <div className="sm-page sm-preparation-page" style={{ display: "flex", flexDirection: "column", height: "100%", background: "var(--bg-base)" }}>

      {/* ── Page Header ─────────────────────────────── */}
      <div className="sm-page-header" style={{
        padding: "16px 20px 14px",
        borderBottom: "1px solid var(--border)",
        background: "var(--bg-surface)",
        flexShrink: 0,
      }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, fontWeight: 700, color: "var(--text-muted)" }}>
            <span>BOSSONE.LK</span>
            <span>›</span>
            <span>RESERVATIONS &amp; ORDERS</span>
            <span>›</span>
            <span style={{ color: "var(--accent-teal)" }}>ORDER PREPARATION &amp; PACKING</span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: "var(--text-muted)" }}>
            <span>📍 ACTIVE WORKSTATION: Dock 02 · Station P-03 (Colombo WH)</span>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
          <div>
            <h1 style={{ fontSize: 24, fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.02em" }}>
              Order Preparation
            </h1>
            <p style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 2 }}>
              Check collected inventory and pack wholesale customer orders.
            </p>
          </div>
        </div>

        {/* ── 4-Step Pipeline Bar (Exact Mockup Match) ── */}
        <div className="sm-preparation-steps" style={{
          display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10, marginTop: 14,
        }}>
          <div style={{
            background: "var(--bg-card)", border: "1px solid var(--border)",
            borderRadius: 8, padding: "10px 12px", display: "flex", alignItems: "center", gap: 8,
          }}>
            <span style={{ color: "var(--status-green)", fontWeight: 800, fontSize: 14 }}>✓</span>
            <div>
              <div style={{ fontSize: 10, fontWeight: 800, color: "var(--text-muted)" }}>STEP 01</div>
              <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-primary)" }}>1. Order Placed</div>
            </div>
          </div>

          <div style={{
            background: "var(--bg-card)", border: "1px solid var(--border)",
            borderRadius: 8, padding: "10px 12px", display: "flex", alignItems: "center", gap: 8,
          }}>
            <span style={{ color: "var(--status-green)", fontWeight: 800, fontSize: 14 }}>✓</span>
            <div>
              <div style={{ fontSize: 10, fontWeight: 800, color: "var(--text-muted)" }}>STEP 02</div>
              <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-primary)" }}>2. Products Collected</div>
            </div>
          </div>

          <div style={{
            background: "#0b1e36", border: "1px solid #38bdf8",
            borderRadius: 8, padding: "10px 12px", display: "flex", alignItems: "center", gap: 8,
          }}>
            <span style={{ color: "#38bdf8", fontWeight: 800, fontSize: 14 }}>📦</span>
            <div>
              <div style={{ fontSize: 10, fontWeight: 800, color: "#38bdf8" }}>STEP 03 · ACTIVE NOW</div>
              <div style={{ fontSize: 12, fontWeight: 800, color: "#ffffff" }}>3. Preparing &amp; Packing</div>
            </div>
          </div>

          <div style={{
            background: "var(--bg-card)", border: "1px solid var(--border)",
            borderRadius: 8, padding: "10px 12px", display: "flex", alignItems: "center", gap: 8, opacity: 0.6,
          }}>
            <span style={{ color: "var(--text-muted)", fontSize: 14 }}>📋</span>
            <div>
              <div style={{ fontSize: 10, fontWeight: 800, color: "var(--text-muted)" }}>STEP 04</div>
              <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)" }}>4. Quality Check (QC)</div>
            </div>
          </div>
        </div>
      </div>

      {showSuccessToast && (
        <div style={{
          position: "fixed", top: 70, right: 24, zIndex: 100,
          background: "#065f46", color: "#ffffff", padding: "12px 20px",
          borderRadius: 8, boxShadow: "0 10px 25px rgba(0,0,0,0.4)",
          display: "flex", alignItems: "center", gap: 10, fontSize: 13, fontWeight: 700,
        }}>
          <span>✓</span>
          <span>Order {currentOrder.orderNo} packed &amp; handed off to Quality Controller (QC Inspection)!</span>
        </div>
      )}

      {/* ── Main Split ──────────────────────────────── */}
      <div className="sm-page-split sm-preparation-split" style={{ flex: 1, display: "flex", overflow: "hidden" }}>

        {/* ── Left: Orders Awaiting Preparation ──────── */}
        <div className="sm-order-list" style={{ flex: "0 0 380px", borderRight: "1px solid var(--border)", display: "flex", flexDirection: "column", background: "var(--bg-surface)" }}>
          <div style={{ padding: "12px 16px", borderBottom: "1px solid var(--border)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span>📦</span>
                <span style={{ fontSize: 13, fontWeight: 800, color: "var(--text-primary)" }}>Orders Awaiting Preparation</span>
              </div>
              <span style={{ fontSize: 11, fontWeight: 700, background: "var(--bg-input)", color: "var(--text-muted)", padding: "2px 8px", borderRadius: 4 }}>
                4 Active
              </span>
            </div>

            <div style={{
              display: "flex", alignItems: "center", gap: 6,
              background: "var(--bg-input)", border: "1px solid var(--border)",
              borderRadius: 6, padding: "0 10px",
            }}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
              <input
                className="input-base"
                placeholder="Search Order #, Salon, Hub..."
                style={{ background: "transparent", border: "none", padding: "6px 0", fontSize: 11.5, flex: 1, outline: "none" }}
                value={orderSearch}
                onChange={(event) => setOrderSearch(event.target.value)}
              />
            </div>

            <div style={{ display: "flex", gap: 4, marginTop: 8 }}>
              {["All (4)", "Collected (3)", "Shortage Resolved (1)"].map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  style={{
                    background: activeTab === tab ? "var(--accent-teal)" : "var(--bg-input)",
                    color: activeTab === tab ? "#ffffff" : "var(--text-secondary)",
                    border: `1px solid ${activeTab === tab ? "var(--accent-teal)" : "var(--border)"}`,
                    padding: "3px 8px", borderRadius: 5, fontSize: 11, fontWeight: 600, cursor: "pointer",
                  }}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          {/* Orders list */}
          <div style={{ flex: 1, overflowY: "auto", padding: "10px" }}>
            {orders.map((ord, idx) => {
              const matchesSearch = `${ord.orderNo} ${ord.customer} ${ord.hub}`.toLowerCase().includes(orderSearch.toLowerCase());
              const matchesTab = activeTab.startsWith("All") || (activeTab.startsWith("Collected") && ord.badge.includes("Collected")) || (activeTab.startsWith("Shortage") && ord.badge.includes("Shortage"));
              if (!matchesSearch || !matchesTab) return null;
              const isSelected = selectedOrderIndex === idx;
              return (
                <div
                  key={ord.id}
                  onClick={() => setSelectedOrderIndex(idx)}
                  style={{
                    background: isSelected ? "var(--bg-card)" : "var(--bg-input)",
                    border: `1px solid ${isSelected ? "var(--accent-teal)" : "var(--border)"}`,
                    borderRadius: 8, padding: "12px", marginBottom: 8, cursor: "pointer",
                    boxShadow: isSelected ? "var(--shadow-card)" : "none",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                    <span style={{ fontSize: 13, fontWeight: 800, color: isSelected ? "var(--accent-teal)" : "var(--text-primary)" }}>
                      {ord.orderNo}
                    </span>
                    <span style={{
                      fontSize: 10, fontWeight: 700,
                      background: ord.badgeType === "warning" ? "#fef3c7" : "#dcfce7",
                      color: ord.badgeType === "warning" ? "#b45309" : "#166534",
                      padding: "1px 6px", borderRadius: 4,
                    }}>
                      ● {ord.badge}
                    </span>
                  </div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{ord.time}</div>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: "var(--text-primary)", marginTop: 4 }}>{ord.customer}</div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{ord.hub}</div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8, borderTop: "1px solid var(--border)", paddingTop: 6 }}>
                    <span style={{ fontSize: 11, fontWeight: 600, color: "var(--text-secondary)" }}>{ord.skusInfo}</span>
                    <span style={{ fontSize: 11, fontWeight: 700, color: "var(--accent-teal)" }}>{ord.statusText}</span>
                  </div>
                </div>
              );
            })}
          </div>

          <div style={{
            padding: "10px 14px", borderTop: "1px solid var(--border)", background: "var(--bg-input)",
            display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11, color: "var(--text-muted)",
          }}>
            <span>Wave 4 Dispatch Target: Cutoff 03:30 PM</span>
            <span style={{ color: "var(--status-green)", fontWeight: 700 }}>2h 15m left</span>
          </div>
        </div>

        {/* ── Right: Active Packing Station ─────────── */}
        <div className="sm-preparation-detail" style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden", padding: "18px 24px" }}>
          {/* Header */}
          <div style={{
            background: "var(--bg-surface)", border: "1px solid var(--border)",
            borderRadius: 10, padding: "16px", marginBottom: 16,
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: 11, fontWeight: 800, color: "var(--text-muted)", textTransform: "uppercase" }}>ACTIVE PACKING ORDER</span>
                <span style={{ fontSize: 10.5, fontWeight: 800, background: "#0b1e36", color: "#38bdf8", padding: "2px 8px", borderRadius: 4 }}>
                  Priority Dispatch
                </span>
              </div>
              <span className="monospace" style={{ fontSize: 12, fontWeight: 700, color: "var(--accent-teal)" }}>
                📄 {currentOrder.billRef}
              </span>
            </div>

            <div style={{ fontSize: 18, fontWeight: 800, color: "var(--text-primary)" }}>
              Order {currentOrder.orderNo} — {currentOrder.customer}
            </div>
            <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
              Destination: {currentOrder.hub} · Ordered: {currentOrder.time}
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10, marginTop: 12, fontSize: 11.5 }}>
              <div>
                <div style={{ color: "var(--text-muted)" }}>Linked Collection Bill:</div>
                <div style={{ fontWeight: 700, color: "var(--text-primary)" }}>Ref #{currentOrder.billRef}</div>
              </div>
              <div>
                <div style={{ color: "var(--text-muted)" }}>Dispatch Wave:</div>
                <div style={{ fontWeight: 700, color: "var(--text-primary)" }}>{currentOrder.wave}</div>
              </div>
              <div>
                <div style={{ color: "var(--text-muted)" }}>Stock Officer:</div>
                <div style={{ fontWeight: 700, color: "var(--text-primary)" }}>{currentOrder.officer}</div>
              </div>
              <div>
                <div style={{ color: "var(--text-muted)" }}>Fulfillment Rate:</div>
                <div style={{ fontWeight: 800, color: "var(--status-green)" }}>{currentOrder.rate}</div>
              </div>
            </div>
          </div>

          {/* Product Preparation Table */}
          <div className="sm-preparation-table-scroll" style={{ flex: 1, overflowY: "auto", background: "var(--bg-surface)", border: "1px solid var(--border)", borderRadius: 10, marginBottom: 14 }}>
            <div style={{
              padding: "12px 16px", borderBottom: "1px solid var(--border)",
              display: "flex", justifyContent: "space-between", alignItems: "center",
            }}>
              <span style={{ fontSize: 13, fontWeight: 800, color: "var(--text-primary)" }}>
                Product Preparation Table
              </span>
              <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                {currentOrder.items.length} Product Lines to Verify
              </span>
            </div>

            <table className="bossone-table">
              <thead>
                <tr>
                  <th>Product &amp; SKU</th>
                  <th>Ordered</th>
                  <th>Collected</th>
                  <th>Pack Ratio &amp; Spec</th>
                  <th>Condition</th>
                  <th>Check &amp; Pack</th>
                </tr>
              </thead>
              <tbody>
                {currentOrder.items.map((it) => {
                  const isChecked = !!verifiedLines[it.id];
                  return (
                    <tr key={it.id}>
                      <td>
                        <div style={{ fontWeight: 700, color: "var(--text-primary)" }}>{it.name}</div>
                        <div className="monospace" style={{ fontSize: 11, color: "var(--accent-teal)" }}>{it.sku}</div>
                        {it.note && (
                          <div style={{
                            marginTop: 6, background: "#fef3c720", border: "1px solid #fef3c7",
                            borderRadius: 6, padding: "6px 8px", fontSize: 11, color: "#b45309",
                          }}>
                            ⓘ {it.note}
                          </div>
                        )}
                      </td>
                      <td>
                        <div style={{ fontWeight: 800, color: "var(--text-primary)" }}>{it.ordered}</div>
                        <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{it.orderedSub}</div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 800, color: it.statusColor }}>{it.collected}</div>
                        <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{it.collectedSub}</div>
                      </td>
                      <td>
                        <div style={{ fontSize: 11.5, color: "var(--text-secondary)" }}>{it.ratio}</div>
                      </td>
                      <td>
                        <span style={{
                          background: "#dcfce7", color: "#166534",
                          padding: "2px 8px", borderRadius: 4, fontSize: 11, fontWeight: 700,
                        }}>
                          {it.condition}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          onClick={() => toggleLineVerified(it.id)}
                          style={{
                            padding: "6px 12px", borderRadius: 6, cursor: "pointer",
                            background: isChecked ? "#16a34a" : "var(--bg-input)",
                            color: isChecked ? "#ffffff" : "var(--text-secondary)",
                            border: `1px solid ${isChecked ? "#16a34a" : "var(--border)"}`,
                            fontWeight: 700, fontSize: 11.5, display: "flex", alignItems: "center", gap: 6,
                          }}
                        >
                          <span>{isChecked ? "✓ Verified" : "○ Pack Line"}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Action Row */}
          <div className="sm-preparation-actions" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
              Ensure all carton security tape and QR routing labels are applied before handoff.
            </span>

            <div style={{ display: "flex", gap: 10 }}>
              <button className="btn btn-ghost" onClick={() => window.print()} style={{ padding: "10px 16px" }}>
                Print Master Carton Packing Slips
              </button>
              <button
                onClick={handleCompletePacking}
                className="btn btn-navy"
                style={{ padding: "10px 20px" }}
              >
                {handedOff ? "Demo Handoff Recorded ✓" : "Complete Packing &amp; Transfer Custody to QC →"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

