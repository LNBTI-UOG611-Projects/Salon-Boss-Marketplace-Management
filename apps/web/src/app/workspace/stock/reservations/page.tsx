"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

interface ReservationOrder {
  id: string;
  orderNo: string;
  date: string;
  time: string;
  customer: string;
  customerTier: string;
  location: string;
  productsUnits: number;
  productsSkus: number;
  packsCount: string;
  status: "Partial (132/144)" | "Collected" | "Not Collected";
  statusColor: string;
  whBill: string;
  proofCount: number;
  officer: string;
  billValue: string;
  items: {
    sku: string;
    name: string;
    moq: string;
    ordered: number;
    orderedPks: string;
    actualPicked: number;
    actualPickedPks: string;
    packPricing: string;
    fulfilledRate: string;
    shortage?: boolean;
    shortageNote?: string;
  }[];
}

const MOCK_ORDERS: ReservationOrder[] = [
  {
    id: "1",
    orderNo: "ORD-2024-8842",
    date: "24 Oct",
    time: "11:15 AM",
    customer: "Salon Glow & Spa",
    customerTier: "Tier 1 Wholesale",
    location: "Colombo 07 Central Branch",
    productsUnits: 144,
    productsSkus: 3,
    packsCount: "12 Packs",
    status: "Partial (132/144)",
    statusColor: "#d97706",
    whBill: "WH-9042",
    proofCount: 3,
    officer: "Rajan P.",
    billValue: "LKR 184,500.00",
    items: [
      {
        sku: "KRT-SER-250",
        name: "Keratin Smooth Restorative Serum 250ml",
        moq: "12 units/pack · MOQ: 6",
        ordered: 72, orderedPks: "6 Packs × 12",
        actualPicked: 72, actualPickedPks: "6 Packs",
        packPricing: "LKR 176,400 (@ 29,400/pk)",
        fulfilledRate: "100% Fulfilled",
      },
      {
        sku: "ARG-OIL-100",
        name: "Argan Moisture Hair Oil 100ml",
        moq: "24 units/pack · MOQ: 12",
        ordered: 48, orderedPks: "2 Packs × 24",
        actualPicked: 36, actualPickedPks: "1.5 Packs",
        packPricing: "LKR 66,600",
        fulfilledRate: "75% Collected",
        shortage: true,
        shortageNote: "-12 Units Short (Supervisor Reorder Slip #RS-402 filed)",
      },
      {
        sku: "TRT-AMP-50",
        name: "Intensive Scalp Treatment Ampoules 50ml",
        moq: "12 units/pack · MOQ: 6",
        ordered: 24, orderedPks: "2 Packs × 12",
        actualPicked: 24, actualPickedPks: "2 Packs",
        packPricing: "LKR 74,400",
        fulfilledRate: "100% Fulfilled",
      },
    ],
  },
  {
    id: "2",
    orderNo: "ORD-2024-8841",
    date: "24 Oct",
    time: "10:45 AM",
    customer: "Nirvana Wellness Sanctuary",
    customerTier: "Kandy Hub Consignment",
    location: "Kandy Center",
    productsUnits: 320,
    productsSkus: 5,
    packsCount: "26 Packs",
    status: "Collected",
    statusColor: "#16a34a",
    whBill: "WH-9038",
    proofCount: 4,
    officer: "S. Muthu",
    billValue: "LKR 412,000.00",
    items: [],
  },
  {
    id: "3",
    orderNo: "ORD-2024-8840",
    date: "24 Oct",
    time: "10:10 AM",
    customer: "Luxe Hair Studio",
    customerTier: "Galle Face Hotel Lane",
    location: "Colombo 03",
    productsUnits: 48,
    productsSkus: 2,
    packsCount: "4 Packs",
    status: "Not Collected",
    statusColor: "#dc2626",
    whBill: "Pending Bill",
    proofCount: 0,
    officer: "Unassigned",
    billValue: "LKR 58,000.00",
    items: [],
  },
];

export default function ReservationsOrdersPage() {
  const [selectedOrder, setSelectedOrder] = useState<ReservationOrder>(MOCK_ORDERS[0]);
  const [activeTab, setActiveTab] = useState("All Orders (18)");
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState("");
  const filteredOrders = useMemo(() => MOCK_ORDERS.filter((order) => {
    const matchesQuery = `${order.orderNo} ${order.customer} ${order.whBill}`.toLowerCase().includes(query.toLowerCase());
    const matchesTab = activeTab.startsWith("Not Collected") ? order.status === "Not Collected"
      : activeTab.startsWith("Partially Collected") ? order.status.startsWith("Partial")
      : activeTab.startsWith("Collected") ? order.status === "Collected" : true;
    return matchesQuery && matchesTab;
  }), [query, activeTab]);

  return (
    <div className="sm-page sm-reservations-page" style={{ display: "flex", flexDirection: "column", height: "100%", background: "var(--bg-base)" }}>
      {notice && <div role="status" onClick={() => setNotice("")} style={{ position: "fixed", zIndex: 30, top: 72, right: 24, maxWidth: 440, padding: "12px 16px", borderRadius: 8, background: "#0b1e36", color: "white", boxShadow: "0 8px 28px #0003", cursor: "pointer" }}>{notice} <strong style={{ marginLeft: 8 }}>×</strong></div>}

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
            <span style={{
              background: "#0b1e36", color: "#38bdf8",
              padding: "2px 8px", borderRadius: 4, fontSize: 10, fontWeight: 800,
            }}>
              ORDER STOCK COLLECTION &amp; RECORDS
            </span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
              Colombo Main Warehouse Dock 02 · Active Order Wave #4
            </span>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
          <div>
            <h1 style={{ fontSize: 24, fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.02em" }}>
              Order Stock Collection &amp; Records
            </h1>
            <p style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 2 }}>
              Record products pulled from Main Warehouse for customer orders, match warehouse bills, and capture packaging photo proof.
            </p>
          </div>

          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn btn-ghost" style={{ padding: "8px 14px" }} onClick={() => { const value = window.prompt("Enter an order number, customer name, or warehouse bill:"); if (value) setQuery(value); }}>
              <span>📷 Scan Manifest / Barcode</span>
            </button>
            <Link href={`/workspace/stock/preparation?order=${encodeURIComponent(selectedOrder.orderNo)}`} className="btn btn-navy" style={{ padding: "8px 14px", textDecoration: "none" }}>
              <span>+ New Order Collection</span>
            </Link>
          </div>
        </div>

        {/* ── KPI Row ────────────────────────────────── */}
        <div className="sm-kpi-grid" style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 14, marginTop: 14 }}>
          <div className="stat-card">
            <div className="stat-card-label">AWAITING COLLECTION</div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 4 }}>
              <span style={{ fontSize: 30, fontWeight: 800, color: "var(--text-primary)", lineHeight: 1 }}>8</span>
              <span style={{ fontSize: 13, color: "var(--text-muted)", fontWeight: 600 }}>Orders</span>
            </div>
            <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 6 }}>
              56 SKUs pending pick · Wave 04
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-card-label">UNITS COLLECTED TODAY</div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 4 }}>
              <span style={{ fontSize: 30, fontWeight: 800, color: "var(--accent-teal)", lineHeight: 1 }}>1,480</span>
              <span style={{ fontSize: 13, color: "var(--text-muted)", fontWeight: 600 }}>Units</span>
            </div>
            <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 6 }}>
              124 Master Packs processed (+18.4%)
            </div>
          </div>

          <div className="stat-card" style={{ borderLeft: "4px solid var(--status-red)" }}>
            <div className="stat-card-label">SHORTAGE / MISSING FLAGGED</div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 4 }}>
              <span style={{ fontSize: 30, fontWeight: 800, color: "var(--status-red)", lineHeight: 1 }}>3</span>
              <span style={{ fontSize: 11, fontWeight: 800, background: "#fee2e2", color: "#991b1b", padding: "1px 6px", borderRadius: 4 }}>
                SKUs Flagged
              </span>
            </div>
            <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 6 }}>
              Recorded shortages with Reorder Slip
            </div>
          </div>

          <div className="stat-card" style={{ borderLeft: "4px solid var(--status-green)" }}>
            <div className="stat-card-label">BILL &amp; PHOTO VERIFIED</div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 4 }}>
              <span style={{ fontSize: 30, fontWeight: 800, color: "var(--status-green)", lineHeight: 1 }}>94.2%</span>
              <span style={{ fontSize: 13, color: "var(--text-muted)", fontWeight: 600 }}>Audit Rate</span>
            </div>
            <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 6 }}>
              Strict ISO 9001 Protocol Doc Lock ON
            </div>
          </div>
        </div>
      </div>

      {/* ── Main Split ──────────────────────────────── */}
      <div className="sm-page-split sm-reservations-split" style={{ flex: 1, display: "flex", overflow: "hidden" }}>

        {/* ── Left Table Area ───────────────────────── */}
        <div className="sm-list-panel" style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden", minWidth: 0 }}>

          {/* Filter Bar */}
          <div className="sm-filter-bar" style={{
            padding: "10px 18px", borderBottom: "1px solid var(--border)",
            background: "var(--bg-surface)", display: "flex", alignItems: "center", justifyContent: "space-between",
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{
                display: "flex", alignItems: "center", gap: 6,
                background: "var(--bg-input)", border: "1px solid var(--border)",
                borderRadius: 7, padding: "0 10px", width: "260px",
              }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                <input
                  className="input-base"
                  placeholder="Filter Order #, Salon/Customer, Invoice..."
                  style={{ background: "transparent", border: "none", padding: "6px 0", fontSize: 12, flex: 1, outline: "none" }}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </div>

              <div style={{ display: "flex", gap: 4 }}>
                {["All Orders (18)", "Not Collected (4)", "Partially Collected (3)", "Collected (11)"].map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setActiveTab(tab)}
                    style={{
                      background: activeTab === tab ? "var(--accent-teal)" : "var(--bg-input)",
                      color: activeTab === tab ? "#ffffff" : "var(--text-secondary)",
                      border: `1px solid ${activeTab === tab ? "var(--accent-teal)" : "var(--border)"}`,
                      padding: "5px 12px", borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: "pointer",
                    }}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
              📅 Oct 24, 2024
            </div>
          </div>

          {/* Table */}
          <div className="sm-table-scroll" style={{ flex: 1, overflowY: "auto" }}>
            <table className="bossone-table">
              <thead>
                <tr>
                  <th>Order # &amp; Date</th>
                  <th>Customer / Salon</th>
                  <th>Products / Qty</th>
                  <th>Status</th>
                  <th>WH Bill</th>
                  <th>Proof</th>
                  <th>Officer</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.map((ord) => {
                  const isSelected = selectedOrder.id === ord.id;
                  return (
                    <tr
                      key={ord.id}
                      className={isSelected ? "row-active" : ""}
                      onClick={() => setSelectedOrder(ord)}
                      style={{ cursor: "pointer" }}
                    >
                      <td>
                        <div style={{ fontWeight: 800, color: "var(--text-primary)", fontSize: 13 }}>
                          {ord.orderNo}
                        </div>
                        <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
                          {ord.date} · {ord.time}
                        </div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 700, color: "var(--text-primary)" }}>{ord.customer}</div>
                        <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{ord.location}</div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 800, color: "var(--text-primary)" }}>{ord.productsUnits} Units</div>
                        <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{ord.productsSkus} SKUs ({ord.packsCount})</div>
                      </td>
                      <td>
                        <span style={{
                          background: `${ord.statusColor}18`, color: ord.statusColor,
                          border: `1px solid ${ord.statusColor}40`,
                          padding: "3px 8px", borderRadius: 6, fontSize: 11, fontWeight: 800,
                        }}>
                          {ord.status}
                        </span>
                      </td>
                      <td>
                        <span style={{ fontSize: 11, color: "var(--accent-teal)", fontWeight: 700 }}>
                          📄 {ord.whBill}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                          <span>📸</span>
                          <span style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)" }}>{ord.proofCount}</span>
                        </div>
                      </td>
                      <td>
                        <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)" }}>{ord.officer}</span>
                      </td>
                      <td>
                        <Link
                          href={`/workspace/stock/preparation?order=${encodeURIComponent(ord.orderNo)}`}
                          className="btn btn-navy"
                          style={{ padding: "4px 10px", fontSize: 11.5, textDecoration: "none" }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          Pack Order
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* ── Right Panel: Collection Inspection & Evidence ─ */}
        <div className="split-panel sm-side-panel">
          <div style={{
            padding: "14px 18px", borderBottom: "1px solid var(--border)",
            background: "#0b1e36", color: "#ffffff",
            display: "flex", justifyContent: "space-between", alignItems: "center",
          }}>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ color: "#38bdf8" }}>📦</span>
                <span style={{ fontSize: 14, fontWeight: 800 }}>Collection Inspection &amp; Evidence</span>
              </div>
              <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 2 }}>
                {selectedOrder.orderNo} · {selectedOrder.customer}
              </div>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button aria-label="Print collection details" onClick={() => window.print()} style={{ background: "transparent", border: "none", color: "#94a3b8", cursor: "pointer", fontSize: 16 }}>🖨</button>
              <button aria-label="Explain expand control" onClick={() => setNotice("The selected order details are already shown in this side panel.")} style={{ background: "transparent", border: "none", color: "#94a3b8", cursor: "pointer", fontSize: 16 }}>⤢</button>
            </div>
          </div>

          <div style={{ flex: 1, overflowY: "auto", padding: "16px 18px" }}>
            {/* 1. Attached Warehouse Bill */}
            <div style={{ marginBottom: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                <span style={{ fontSize: 10.5, fontWeight: 800, color: "var(--text-muted)", letterSpacing: "0.08em" }}>
                  1. ATTACHED WAREHOUSE BILL
                </span>
                <span style={{ fontSize: 10, fontWeight: 800, background: "#dcfce7", color: "#166534", padding: "2px 6px", borderRadius: 4 }}>
                  ✓ OCR Validated
                </span>
              </div>

              <div style={{
                background: "var(--bg-input)", border: "1px solid var(--border)",
                borderRadius: 8, padding: "12px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8,
                fontSize: 12,
              }}>
                <div>
                  <div style={{ color: "var(--text-muted)", fontSize: 11 }}>Destination:</div>
                  <div style={{ fontWeight: 700, color: "var(--text-primary)" }}>{selectedOrder.customer} ({selectedOrder.location})</div>
                </div>
                <div>
                  <div style={{ color: "var(--text-muted)", fontSize: 11 }}>Delivery Slot:</div>
                  <div style={{ fontWeight: 700, color: "var(--text-primary)" }}>Today Evening · Wave 4</div>
                </div>
                <div style={{ marginTop: 4 }}>
                  <div style={{ color: "var(--text-muted)", fontSize: 11 }}>Warehouse Bill Ref:</div>
                  <div style={{ fontWeight: 700, color: "var(--accent-teal)" }}>{selectedOrder.whBill}</div>
                </div>
                <div style={{ marginTop: 4 }}>
                  <div style={{ color: "var(--text-muted)", fontSize: 11 }}>Stock Officer:</div>
                  <div style={{ fontWeight: 700, color: "var(--text-primary)" }}>{selectedOrder.officer}</div>
                </div>
              </div>

              <div style={{
                marginTop: 8, background: "var(--bg-surface)", border: "1px solid var(--border)",
                borderRadius: 8, padding: "10px 12px", display: "flex", justifyContent: "space-between", alignItems: "center",
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: 18 }}>📄</span>
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-primary)" }}>WH-BILL-9042-MainWarehouse.pdf</div>
                    <div style={{ fontSize: 10.5, color: "var(--text-muted)" }}>1.8 MB · Generated 24 Oct, 10:50 AM</div>
                  </div>
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <button className="btn btn-ghost" style={{ padding: "4px 8px", fontSize: 11 }} onClick={() => setNotice("Demo bill WH-BILL-9042. File preview will be connected when document storage is added.")}>View</button>
                  <label className="btn btn-ghost" style={{ padding: "4px 8px", fontSize: 11, cursor: "pointer" }}>Replace<input type="file" accept="application/pdf,image/*" hidden onChange={(event) => setNotice(event.target.files?.[0] ? `Selected ${event.target.files[0].name}; this demo does not upload it.` : "No file selected.")} /></label>
                </div>
              </div>

              <div style={{ marginTop: 8, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>Documented Bill Value:</span>
                <span style={{ fontSize: 15, fontWeight: 800, color: "var(--text-primary)" }}>{selectedOrder.billValue}</span>
              </div>
            </div>

            {/* 2. Quantity Verification */}
            <div style={{ marginBottom: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                <span style={{ fontSize: 10.5, fontWeight: 800, color: "var(--text-muted)", letterSpacing: "0.08em" }}>
                  2. QUANTITY VERIFICATION (UNITS VS PACKS)
                </span>
                <span style={{ fontSize: 11, color: "var(--text-muted)" }}>{selectedOrder.items.length} Line Items</span>
              </div>

              <div style={{
                background: "#0284c715", border: "1px solid #0284c730",
                borderRadius: 6, padding: "6px 10px", fontSize: 11, color: "#0284c7", marginBottom: 10,
              }}>
                ⓘ Wholesale Standard: 24 bottles = 2 packs × 12 bottles. Never confuse units with master cartons.
              </div>

              {selectedOrder.items.map((it, idx) => (
                <div key={idx} style={{
                  background: "var(--bg-input)", border: `1px solid ${it.shortage ? "#dc262640" : "var(--border)"}`,
                  borderRadius: 8, padding: "12px", marginBottom: 8,
                }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                    <div>
                      <div style={{ fontSize: 12.5, fontWeight: 800, color: "var(--text-primary)" }}>{it.name}</div>
                      <div className="monospace" style={{ fontSize: 10.5, color: "var(--text-muted)" }}>
                        SKU: {it.sku} · {it.moq}
                      </div>
                    </div>
                    <span style={{
                      fontSize: 10, fontWeight: 800,
                      background: it.shortage ? "#fee2e2" : "#dcfce7",
                      color: it.shortage ? "#991b1b" : "#166534",
                      padding: "2px 6px", borderRadius: 4,
                    }}>
                      {it.shortage ? "⚠ -12 Units Short" : "✓ 100% Fulfilled"}
                    </span>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6, fontSize: 11, marginTop: 8 }}>
                    <div>
                      <div style={{ color: "var(--text-muted)" }}>ORDERED</div>
                      <div style={{ fontWeight: 800, color: "var(--text-primary)" }}>{it.ordered} Units</div>
                      <div style={{ color: "var(--text-muted)" }}>{it.orderedPks}</div>
                    </div>
                    <div>
                      <div style={{ color: "var(--text-muted)" }}>ACTUAL PICKED</div>
                      <div style={{ fontWeight: 800, color: it.shortage ? "var(--status-red)" : "var(--status-green)" }}>
                        {it.actualPicked} Units
                      </div>
                      <div style={{ color: "var(--text-muted)" }}>{it.actualPickedPks}</div>
                    </div>
                    <div>
                      <div style={{ color: "var(--text-muted)" }}>PACK PRICING</div>
                      <div style={{ fontWeight: 700, color: "var(--text-secondary)" }}>{it.packPricing}</div>
                    </div>
                  </div>

                  {it.shortageNote && (
                    <div style={{
                      marginTop: 8, background: "#fee2e220", border: "1px solid #fee2e2",
                      borderRadius: 6, padding: "6px 8px", fontSize: 11, color: "#991b1b",
                    }}>
                      {it.shortageNote}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <Link
              href="/workspace/stock/preparation"
              className="btn btn-navy"
              style={{ width: "100%", padding: "10px", justifyContent: "center", textDecoration: "none" }}
            >
              Proceed to Packing Station →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

