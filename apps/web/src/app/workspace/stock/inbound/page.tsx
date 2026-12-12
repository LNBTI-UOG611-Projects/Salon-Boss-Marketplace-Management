"use client";

import { useMemo, useRef, useState } from "react";

interface GrnItem {
  id: string;
  grnNo: string;
  date: string;
  time: string;
  source: "External PO" | "Owner Hub";
  supplier: string;
  supplierCode: string;
  units: number;
  packs: string;
  skusCount: number;
  billProof: string;
  dockPhotosCount: number;
  officer: string;
  status: "Matched" | "-12 Deficit" | "Pending QA" | "Awaiting count" | "Variance";
  statusColor: string;
  lineItems: {
    sku: string;
    name: string;
    ratio: string;
    docUnits: number;
    docPacks: string;
    actualUnits: number;
    actualPacks: string;
    unitPrice: string;
    packPrice: string;
    matched: boolean;
    note?: string;
    expectedUnits?: number;
  }[];
}

const MOCK_GRNS: GrnItem[] = [
  {
    id: "1",
    grnNo: "GRN-2024-0891",
    date: "24 Oct",
    time: "10:15 AM",
    source: "External PO",
    supplier: "Dilmah Ceylon Tea",
    supplierCode: "WP-CAD-4092",
    units: 588,
    packs: "49 Pks",
    skusCount: 2,
    billProof: "DLM-8841",
    dockPhotosCount: 3,
    officer: "Rajan P.",
    status: "-12 Deficit",
    statusColor: "#d97706",
    lineItems: [
      {
        sku: "TEA-DLM-500",
        name: "Dilmah Premium Ceylon Tea 500g",
        ratio: "12 units/pack",
        docUnits: 480, docPacks: "40 Packs (1:12)",
        actualUnits: 480, actualPacks: "40 Packs (100%)",
        unitPrice: "LKR 1,850.00", packPrice: "LKR 22,200.00",
        matched: true,
      },
      {
        sku: "TEA-DLM-200",
        name: "Ceylon Spiced Chai 200g",
        ratio: "12 units/pack",
        docUnits: 120, docPacks: "10 Packs (1:12)",
        actualUnits: 108, actualPacks: "9 Packs (-1 Ctn)",
        unitPrice: "LKR 1,450.00", packPrice: "LKR 17,400.00",
        matched: false,
        note: "Dock Inspector Note: Carton outer tamper seal split at unloading; 1 wholesale pack withheld from stock intake.",
      },
    ],
  },
  {
    id: "2",
    grnNo: "GRN-2024-0890",
    date: "24 Oct",
    time: "09:30 AM",
    source: "Owner Hub",
    supplier: "Kandy Central Store",
    supplierCode: "TRF-9021-K",
    units: 1200,
    packs: "100 Pks",
    skusCount: 4,
    billProof: "TRF-DOC",
    dockPhotosCount: 2,
    officer: "S. Muthu",
    status: "Matched",
    statusColor: "#16a34a",
    lineItems: [
      {
        sku: "KRT-SER-250",
        name: "Keratin Smooth Restorative Serum 250ml",
        ratio: "12 units/pack",
        docUnits: 1200, docPacks: "100 Packs (1:12)",
        actualUnits: 1200, actualPacks: "100 Packs (100%)",
        unitPrice: "LKR 2,450.00", packPrice: "LKR 29,400.00",
        matched: true,
      },
    ],
  },
  {
    id: "3",
    grnNo: "GRN-2024-0889",
    date: "24 Oct",
    time: "08:45 AM",
    source: "External PO",
    supplier: "Harischandra Mills",
    supplierCode: "SP-ND-1049",
    units: 1440,
    packs: "120 Pks",
    skusCount: 1,
    billProof: "H-99201",
    dockPhotosCount: 4,
    officer: "Rajan P.",
    status: "Matched",
    statusColor: "#16a34a",
    lineItems: [
      {
        sku: "COF-HAR-200",
        name: "Harischandra Pure Roasted Coffee 200g",
        ratio: "12 units/pack",
        docUnits: 1440, docPacks: "120 Packs",
        actualUnits: 1440, actualPacks: "120 Packs",
        unitPrice: "LKR 950.00", packPrice: "LKR 11,400.00",
        matched: true,
      },
    ],
  },
  {
    id: "4",
    grnNo: "GRN-2024-0888",
    date: "24 Oct",
    time: "07:15 AM",
    source: "External PO",
    supplier: "Ceylon Agro Food Co",
    supplierCode: "CA-6612-B",
    units: 612,
    packs: "51 Pks",
    skusCount: 3,
    billProof: "AGRO-441",
    dockPhotosCount: 1,
    officer: "A. Kumara",
    status: "Matched",
    statusColor: "#16a34a",
    lineItems: [],
  },
];

export default function InboundReceivingPage() {
  const [selectedGrn, setSelectedGrn] = useState<GrnItem>(MOCK_GRNS[0]);
  const [activeSourceFilter, setActiveSourceFilter] = useState("All Sources");
  const [search, setSearch] = useState("");
  const [localReceipts, setLocalReceipts] = useState<GrnItem[]>(MOCK_GRNS);
  const [incomingOpen, setIncomingOpen] = useState(false);
  const [incomingQuery, setIncomingQuery] = useState("");
  const [activeIncomingId, setActiveIncomingId] = useState<string | null>(null);
  const [receivedOrderIds, setReceivedOrderIds] = useState<string[]>([]);
  const [uploadedDocumentName, setUploadedDocumentName] = useState("");
  const incomingOrders = [{ id: "PO-2024-9941", supplier: "Dilmah Ceylon Tea", code: "WP-CAD-4092", expected: "600 Units · 50 Packs · 2 SKUs", delivery: "Today · Bay 03", bill: "INV-DLM-8841" }];
  const activeIncomingOrder = incomingOrders.find((order) => order.id === activeIncomingId);
  const isReceivingDraft = selectedGrn.id.startsWith("draft-");
  const confirmedUnits = isReceivingDraft ? selectedGrn.lineItems.reduce((total, item) => total + item.actualUnits, 0) : selectedGrn.units;
  const setDraftLineQuantity = (index: number, field: "docUnits" | "actualUnits", value: number) => {
    setSelectedGrn((current) => {
      if (!current.id.startsWith("draft-")) return current;
      const lineItems = current.lineItems.map((item, itemIndex) => {
        if (itemIndex !== index) return item;
        const next = { ...item, [field]: value };
        next.matched = next.docUnits > 0 && next.actualUnits > 0 && next.docUnits === next.actualUnits;
        next.docPacks = next.docUnits > 0 ? `${(next.docUnits / 12).toFixed(next.docUnits % 12 ? 1 : 0)} Packs (1:12)` : "Not entered";
        next.actualPacks = next.actualUnits > 0 ? `${(next.actualUnits / 12).toFixed(next.actualUnits % 12 ? 1 : 0)} Packs (1:12)` : "Not counted";
        return next;
      });
      return { ...current, lineItems, units: lineItems.reduce((total, item) => total + item.actualUnits, 0) };
    });
  };
  const receipts = localReceipts;
  const [notice, setNotice] = useState("");
  const [inspectionExpanded, setInspectionExpanded] = useState(false);
  const receiptSearchRef = useRef<HTMLInputElement>(null);

  const visibleReceipts = useMemo(() => receipts.filter((grn) => {
    const sourceMatch = activeSourceFilter === "All Sources" || (activeSourceFilter === "Owner Stock" ? grn.source === "Owner Hub" : grn.source === "External PO");
    const queryMatch = `${grn.grnNo} ${grn.supplier} ${grn.supplierCode} ${grn.billProof}`.toLowerCase().includes(search.toLowerCase());
    return sourceMatch && queryMatch;
  }), [receipts, activeSourceFilter, search]);

  const openIncoming = (query = "") => {
    setIncomingQuery(query);
    setIncomingOpen(true);
  };
  const selectIncomingOrder = (orderId: string) => {
    const order = incomingOrders.find((item) => item.id === orderId);
    if (!order) return;
    setActiveIncomingId(order.id);
    setUploadedDocumentName("");
    const draft: GrnItem = {
      id: `draft-${order.id}`, grnNo: `DRAFT · ${order.id}`, date: "Today", time: "Awaiting count",
      source: "External PO", supplier: order.supplier, supplierCode: order.code, units: 600,
      packs: "50 Pks", skusCount: 2, billProof: order.bill, dockPhotosCount: 0, officer: "Rajan P.",
      status: "Awaiting count", statusColor: "#64748b", billProof: "Not attached",
      lineItems: [
        { sku: "TEA-DLM-500", name: "Dilmah Premium Ceylon Tea 500g", ratio: "12 units/pack", expectedUnits: 480, docUnits: 0, docPacks: "Not entered", actualUnits: 0, actualPacks: "Not counted", unitPrice: "LKR 1,850.00", packPrice: "LKR 22,200.00", matched: false },
        { sku: "TEA-DLM-200", name: "Ceylon Spiced Chai 200g", ratio: "12 units/pack", expectedUnits: 120, docUnits: 0, docPacks: "Not entered", actualUnits: 0, actualPacks: "Not counted", unitPrice: "LKR 1,450.00", packPrice: "LKR 17,400.00", matched: false },
      ],
    };
    setLocalReceipts((current) => current.some((item) => item.id === draft.id) ? current : [draft, ...current]);
    setSelectedGrn(draft);
    setIncomingOpen(false);
    setNotice(`${order.id} opened as a receiving draft. Compare the delivery note with the physical count, then confirm. Demo data is saved in this browser only.`);
  };
  const handleConfirmStockReceipt = () => {
    if (!activeIncomingOrder || !selectedGrn.id.startsWith("draft-")) {
      setNotice("This row is an existing sample receipt. Use Receive from Approved Order to start a new receiving draft.");
      return;
    }
    if (!uploadedDocumentName) {
      setNotice("Upload the supplier delivery note or invoice before confirming the receipt.");
      return;
    }
    if (selectedGrn.lineItems.some((item) => item.docUnits <= 0 || item.actualUnits <= 0)) {
      setNotice("Enter the quantity shown on the supplier document and the physical count for every product before confirming.");
      return;
    }
    const grnNo = `GRN-DEMO-${Date.now().toString().slice(-6)}`;
    const hasVariance = selectedGrn.lineItems.some((item) => item.docUnits !== item.actualUnits);
    const confirmed = { ...selectedGrn, id: grnNo, grnNo, time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }), packs: `${(selectedGrn.units / 12).toFixed(selectedGrn.units % 12 ? 1 : 0)} Pks`, status: hasVariance ? "Variance" as const : "Matched" as const, statusColor: hasVariance ? "#d97706" : "#16a34a" };
    setLocalReceipts((current) => current.map((item) => item.id === selectedGrn.id ? confirmed : item));
    setReceivedOrderIds((current) => [...current, activeIncomingOrder.id]);
    setSelectedGrn(confirmed);
    setActiveIncomingId(null);
    setNotice(`${grnNo} created for ${activeIncomingOrder.id} in this demo. A real system would save the receipt, stock movement and ledger entry to the database.`);
  };

  return (
    <div className="sm-page sm-inbound-page" style={{ display: "flex", flexDirection: "column", height: "100%", background: "var(--bg-base)" }}>
      {notice && <div role="status" style={{ position: "fixed", top: 70, right: 24, zIndex: 100, maxWidth: 480, background: "#0b1e36", color: "#fff", padding: "12px 18px", borderRadius: 8, boxShadow: "0 10px 25px #0004" }}>{notice}<button onClick={() => setNotice("")} aria-label="Dismiss" style={{ marginLeft: 12, color: "white", background: "transparent", border: 0, cursor: "pointer" }}>×</button></div>}
      {incomingOpen && <div role="dialog" aria-modal="true" aria-labelledby="incoming-title" style={{ position: "fixed", inset: 0, zIndex: 120, background: "#07182bb3", display: "grid", placeItems: "center", padding: 16 }}>
        <div style={{ width: "min(560px, 100%)", background: "var(--bg-surface)", color: "var(--text-primary)", border: "1px solid var(--border)", borderRadius: 12, padding: 20, boxShadow: "0 20px 60px #0005" }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "start" }}>
            <div><h2 id="incoming-title" style={{ fontSize: 19, fontWeight: 800 }}>Approved deliveries awaiting receipt</h2><p style={{ color: "var(--text-muted)", fontSize: 13, marginTop: 5 }}>Choose the order printed on the delivery note. A handheld barcode scanner can type its code here; a camera scanner is not connected in this demo.</p></div>
            <button className="btn btn-ghost" onClick={() => setIncomingOpen(false)} aria-label="Close">×</button>
          </div>
          <input autoFocus value={incomingQuery} onChange={(event) => setIncomingQuery(event.target.value)} placeholder="Enter or scan PO, delivery note, supplier..." style={{ width: "100%", margin: "14px 0", padding: "10px 12px", borderRadius: 7, border: "1px solid var(--border)", background: "var(--bg-input)", color: "var(--text-primary)" }} />
          {incomingOrders.filter((order) => !receivedOrderIds.includes(order.id) && `${order.id} ${order.supplier} ${order.code} ${order.bill}`.toLowerCase().includes(incomingQuery.toLowerCase())).map((order) => <button key={order.id} onClick={() => selectIncomingOrder(order.id)} style={{ width: "100%", textAlign: "left", padding: 14, borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg-input)", color: "var(--text-primary)", cursor: "pointer", marginBottom: 8 }}>
            <strong>{order.id} · {order.supplier}</strong><div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 5 }}>{order.expected} · {order.delivery}</div><div style={{ fontSize: 12, color: "var(--accent-teal)", marginTop: 4 }}>Approved demo order · supplier document is not attached yet</div>
          </button>)}
          {incomingOrders.every((order) => receivedOrderIds.includes(order.id)) && <p style={{ padding: 12, color: "var(--text-muted)" }}>No approved demo orders are waiting. New approved orders would appear here after an authorised user creates them.</p>}
          {!incomingOrders.some((order) => !receivedOrderIds.includes(order.id) && `${order.id} ${order.supplier} ${order.code} ${order.bill}`.toLowerCase().includes(incomingQuery.toLowerCase())) && !incomingOrders.every((order) => receivedOrderIds.includes(order.id)) && <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No matching approved delivery. Try PO-2024-9941 or INV-DLM-8841.</p>}
          <p style={{ marginTop: 12, fontSize: 11, color: "var(--text-muted)" }}>Demo only: approved order data is sample data. In the real app this list must come from the purchase order/transfer records created by the authorised purchasing or admin role.</p>
        </div>
      </div>}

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
            <span>INBOUND &amp; RECEIVING</span>
            <span>›</span>
            <span style={{ color: "var(--accent-teal)" }}>RECEIVING &amp; EVIDENCE RECORDS</span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: "var(--status-green)", fontWeight: 700 }}>
            <span className="live-dot" />
            <span>Live Dock: Active Shift A · Bay 03 &amp; 04</span>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
          <div>
            <h1 style={{ fontSize: 24, fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.02em" }}>
              Stock Receiving &amp; Records
            </h1>
            <p style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 2 }}>
              Verify supplier consignments, wholesale pack counts, and capture photographic dock evidence.
            </p>
          </div>

          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn btn-ghost" style={{ padding: "8px 14px" }} onClick={() => openIncoming()}>
              <span>📷 Scan Barcode / Delivery Note</span>
            </button>
            <button className="btn btn-navy" style={{ padding: "8px 14px" }} onClick={() => openIncoming()}>
              <span>+ Receive from Approved Order</span>
            </button>
          </div>
        </div>

        {/* ── Summary KPI Row ────────────────────────── */}
        <div className="sm-kpi-grid" style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 14, marginTop: 14 }}>
          <div className="stat-card">
            <div className="stat-card-label">TODAY&apos;S RECEIPTS</div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 4 }}>
              <span style={{ fontSize: 30, fontWeight: 800, color: "var(--text-primary)", lineHeight: 1 }}>14</span>
              <span style={{ fontSize: 13, color: "var(--text-muted)", fontWeight: 600 }}>GRNs Active</span>
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-card-label">UNITS RECEIVED</div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 4 }}>
              <span style={{ fontSize: 30, fontWeight: 800, color: "var(--accent-teal)", lineHeight: 1 }}>3,840</span>
              <span style={{ fontSize: 13, color: "var(--text-muted)", fontWeight: 600 }}>320 Packs</span>
            </div>
          </div>

          <div className="stat-card" style={{ borderLeft: "4px solid var(--accent-amber)" }}>
            <div className="stat-card-label">VARIANCE FLAGGED</div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 4 }}>
              <span style={{ fontSize: 30, fontWeight: 800, color: "var(--accent-amber)", lineHeight: 1 }}>2</span>
              <span style={{ fontSize: 11, fontWeight: 700, background: "#fef3c7", color: "#b45309", padding: "1px 6px", borderRadius: 4 }}>Discrepancy</span>
            </div>
          </div>

          <div className="stat-card" style={{ borderLeft: "4px solid var(--status-green)" }}>
            <div className="stat-card-label">DOC &amp; PHOTO MATCH</div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 4 }}>
              <span style={{ fontSize: 30, fontWeight: 800, color: "var(--status-green)", lineHeight: 1 }}>100%</span>
              <span style={{ fontSize: 13, color: "var(--text-muted)", fontWeight: 600 }}>Verified</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── Main Split ──────────────────────────────── */}
        <div className="sm-page-split sm-inbound-split" style={{ flex: 1, display: "flex", overflow: "hidden" }}>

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
                  ref={receiptSearchRef}
                  className="input-base"
                  placeholder="Filter Receipt #, Supplier, PO/GRN..."
                  style={{ background: "transparent", border: "none", padding: "6px 0", fontSize: 12, flex: 1, outline: "none" }}
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>

              <div style={{ display: "flex", gap: 4 }}>
                {["All Sources", "Owner Stock", "External"].map((source) => (
                  <button
                    key={source}
                    onClick={() => setActiveSourceFilter(source)}
                    style={{
                      background: activeSourceFilter === source ? "var(--accent-teal)" : "var(--bg-input)",
                      color: activeSourceFilter === source ? "#ffffff" : "var(--text-secondary)",
                      border: `1px solid ${activeSourceFilter === source ? "var(--accent-teal)" : "var(--border)"}`,
                      padding: "5px 12px", borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: "pointer",
                    }}
                  >
                    {source}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "var(--text-muted)" }}>
              <span>📅 Oct 24, 2024</span>
              <span>⚙</span>
            </div>
          </div>

          {/* Table */}
          <div className="sm-table-scroll" style={{ flex: 1, overflowY: "auto" }}>
            <table className="bossone-table">
              <thead>
                <tr>
                  <th>Receipt / GRN</th>
                  <th>Source</th>
                  <th>Consignor / Supplier</th>
                  <th>Wholesale Qty</th>
                  <th>Bill Proof</th>
                  <th>Dock Photos</th>
                  <th>Officer</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {visibleReceipts.map((grn) => {
                  const isSelected = selectedGrn.id === grn.id;
                  return (
                    <tr
                      key={grn.id}
                      className={isSelected ? "row-active" : ""}
                      onClick={() => setSelectedGrn(grn)}
                      style={{ cursor: "pointer" }}
                    >
                      <td>
                        <div style={{ fontWeight: 800, color: "var(--text-primary)", fontSize: 13 }}>
                          {grn.grnNo}
                        </div>
                        <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
                          {grn.date} · {grn.time}
                        </div>
                      </td>
                      <td>
                        <span style={{
                          background: grn.source === "External PO" ? "#0284c715" : "#16a34a15",
                          color: grn.source === "External PO" ? "#0284c7" : "#16a34a",
                          border: `1px solid ${grn.source === "External PO" ? "#0284c740" : "#16a34a40"}`,
                          padding: "2px 8px", borderRadius: 4, fontSize: 11, fontWeight: 700,
                        }}>
                          {grn.source}
                        </span>
                      </td>
                      <td>
                        <div style={{ fontWeight: 700, color: "var(--text-primary)" }}>{grn.supplier}</div>
                        <div className="monospace" style={{ fontSize: 11, color: "var(--text-muted)" }}>{grn.supplierCode}</div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 800, color: "var(--text-primary)" }}>{grn.units} Units</div>
                        <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{grn.packs} · {grn.skusCount} SKUs</div>
                      </td>
                      <td>
                        <span style={{
                          display: "inline-flex", alignItems: "center", gap: 4,
                          fontSize: 11, color: "var(--accent-teal)", fontWeight: 700,
                        }}>
                          📄 {grn.billProof}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                          <span style={{ fontSize: 16 }}>📦</span>
                          <span style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)" }}>+{grn.dockPhotosCount}</span>
                        </div>
                      </td>
                      <td>
                        <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)" }}>{grn.officer}</span>
                      </td>
                      <td>
                        <span style={{
                          background: `${grn.statusColor}18`, color: grn.statusColor,
                          border: `1px solid ${grn.statusColor}40`,
                          padding: "3px 8px", borderRadius: 6, fontSize: 11, fontWeight: 800,
                        }}>
                          {grn.status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div style={{
            padding: "10px 18px", borderTop: "1px solid var(--border)",
            background: "var(--bg-surface)", display: "flex", justifyContent: "space-between", alignItems: "center",
          }}>
            <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
              Showing 1 to 4 of 14 logged receipts
            </span>
            <div style={{ display: "flex", gap: 4 }}>
              <button className="btn btn-ghost" style={{ padding: "4px 8px", fontSize: 11 }}>‹</button>
              <button className="btn btn-teal" style={{ padding: "4px 10px", fontSize: 11 }}>1</button>
              <button className="btn btn-ghost" style={{ padding: "4px 10px", fontSize: 11 }}>2</button>
              <button className="btn btn-ghost" style={{ padding: "4px 8px", fontSize: 11 }}>›</button>
            </div>
          </div>
        </div>

        {/* ── Right Panel: Record Inspection (Exact Mockup Match) ── */}
        <div className="split-panel sm-side-panel" style={inspectionExpanded ? { flex: "0 0 68%", maxWidth: "68%" } : undefined}>
          <div style={{
            padding: "14px 18px", borderBottom: "1px solid var(--border)",
            background: "#0b1e36", color: "#ffffff",
            display: "flex", justifyContent: "space-between", alignItems: "center",
          }}>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ color: "#38bdf8" }}>📋</span>
                <span style={{ fontSize: 14, fontWeight: 800 }}>{selectedGrn.id.startsWith("draft-") ? "Receive Approved Order" : "Record Inspection"}</span>
              </div>
              <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 2 }}>{selectedGrn.grnNo}</div>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button aria-label="Print selected receipt" onClick={() => window.print()} style={{ background: "transparent", border: "none", color: "#94a3b8", cursor: "pointer", fontSize: 16 }}>🖨</button>
              <button aria-label={inspectionExpanded ? "Return to split view" : "Expand inspection"} onClick={() => setInspectionExpanded((value) => !value)} style={{ background: "transparent", border: "none", color: "#94a3b8", cursor: "pointer", fontSize: 16 }}>{inspectionExpanded ? "↙" : "⤢"}</button>
            </div>
          </div>

          <div style={{ flex: 1, overflowY: "auto", padding: "16px 18px" }}>
            {/* 1. Consignment Metadata */}
            <div style={{ marginBottom: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                <span style={{ fontSize: 10.5, fontWeight: 800, color: "var(--text-muted)", letterSpacing: "0.08em" }}>
                  1. CONSIGNMENT METADATA
                </span>
                <span style={{ fontSize: 10.5, fontWeight: 700, color: "var(--status-green)" }}>
                  {activeIncomingOrder ? `Approved ${activeIncomingOrder.id}` : "Existing receipt record"}
                </span>
              </div>

              <div style={{
                background: "var(--bg-input)", border: "1px solid var(--border)",
                borderRadius: 8, padding: "12px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8,
                fontSize: 12,
              }}>
                <div>
                  <div style={{ color: "var(--text-muted)", fontSize: 11 }}>Source Stream:</div>
                  <div style={{ fontWeight: 700, color: "var(--text-primary)" }}>{selectedGrn.source} (Direct)</div>
                </div>
                <div>
                  <div style={{ color: "var(--text-muted)", fontSize: 11 }}>Carrier &amp; Truck:</div>
                  <div style={{ fontWeight: 700, color: "var(--text-primary)" }}>K. Fernando (WP-CAD-4092)</div>
                </div>
              </div>

              {!isReceivingDraft ? <div style={{
                marginTop: 8, background: "var(--bg-surface)", border: "1px solid var(--border)",
                borderRadius: 8, padding: "10px 12px", display: "flex", justifyContent: "space-between", alignItems: "center",
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: 18 }}>📄</span>
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-primary)" }}>INV-DLM-8841.pdf</div>
                    <div style={{ fontSize: 10.5, color: "var(--text-muted)" }}>1.4 MB · Dilmah Inbound Invoice</div>
                  </div>
                </div>
                <span style={{ fontSize: 10, fontWeight: 800, background: "#dcfce7", color: "#166534", padding: "2px 6px", borderRadius: 4 }}>
                  OCR Matched
                </span>
              </div> : <div style={{ marginTop: 8, padding: 12, border: "1px dashed var(--border)", borderRadius: 8, background: "var(--bg-surface)" }}>
                <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Supplier delivery note / invoice</div>
                <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 8 }}>The Stock Manager uploads the paper or digital document received with the delivery. OCR is not connected in this demo.</div>
                <input type="file" accept=".pdf,image/*" onChange={(event) => setUploadedDocumentName(event.target.files?.[0]?.name ?? "")} />
                {uploadedDocumentName && <div style={{ fontSize: 11, color: "var(--accent-teal)", marginTop: 6 }}>Selected: {uploadedDocumentName} · local only, not uploaded to a server</div>}
              </div>}
            </div>

            {/* 2. Stock Quantity Verification */}
            <div style={{ marginBottom: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                <span style={{ fontSize: 10.5, fontWeight: 800, color: "var(--text-muted)", letterSpacing: "0.08em" }}>
                  2. STOCK QUANTITY VERIFICATION
                </span>
                <span style={{ fontSize: 11, color: "var(--text-muted)" }}>{selectedGrn.lineItems.length} Line Items</span>
              </div>

              {selectedGrn.lineItems.map((item, idx) => (
                <div key={idx} style={{
                  background: "var(--bg-input)", border: `1px solid ${item.matched ? "var(--border)" : "#d9770640"}`,
                  borderRadius: 8, padding: "12px", marginBottom: 8,
                }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                    <div>
                      <div style={{ fontSize: 12.5, fontWeight: 800, color: "var(--text-primary)" }}>{item.name}</div>
                      <div className="monospace" style={{ fontSize: 10.5, color: "var(--text-muted)" }}>
                        SKU: {item.sku} · {item.ratio}
                      </div>
                    </div>
                    <span style={{
                      fontSize: 10, fontWeight: 800,
                      background: isReceivingDraft && item.docUnits === 0 && item.actualUnits === 0 ? "#e2e8f0" : item.matched ? "#dcfce7" : "#fef3c7",
                      color: isReceivingDraft && item.docUnits === 0 && item.actualUnits === 0 ? "#475569" : item.matched ? "#166534" : "#b45309",
                      padding: "2px 6px", borderRadius: 4,
                    }}>
                      {isReceivingDraft ? (item.docUnits === 0 || item.actualUnits === 0 ? "Not checked" : item.matched ? "Matched" : `${item.actualUnits - item.docUnits > 0 ? "+" : ""}${item.actualUnits - item.docUnits} Unit Difference`) : item.matched ? "Matched" : "-12 Deficit"}
                    </span>
                  </div>

                  {isReceivingDraft ? <>
                    <div style={{ fontSize: 11, color: "var(--text-muted)", margin: "8px 0" }}>Approved order expects {item.expectedUnits} units ({item.expectedUnits ? `${item.expectedUnits / 12} packs` : ""}). Check the supplier document and count the delivered goods.</div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, fontSize: 11.5, marginTop: 8 }}>
                      <label style={{ color: "var(--text-muted)" }}>Quantity on supplier document
                        <input type="number" min="0" value={item.docUnits || ""} placeholder="Enter units" onChange={(event) => setDraftLineQuantity(idx, "docUnits", Number(event.target.value))} style={{ display: "block", width: "100%", marginTop: 5, padding: "8px", borderRadius: 6, border: "1px solid var(--border)", background: "var(--bg-surface)", color: "var(--text-primary)" }} />
                      </label>
                      <label style={{ color: "var(--text-muted)" }}>Physical quantity counted
                        <input type="number" min="0" value={item.actualUnits || ""} placeholder="Count units" onChange={(event) => setDraftLineQuantity(idx, "actualUnits", Number(event.target.value))} style={{ display: "block", width: "100%", marginTop: 5, padding: "8px", borderRadius: 6, border: "1px solid var(--border)", background: "var(--bg-surface)", color: "var(--text-primary)" }} />
                      </label>
                    </div>
                  </> : <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, fontSize: 11.5, marginTop: 8 }}>
                    <div>
                      <div style={{ color: "var(--text-muted)" }}>Documented (Bill):</div>
                      <div style={{ fontWeight: 800, color: "var(--text-primary)" }}>{item.docUnits} Units</div>
                      <div style={{ color: "var(--text-muted)", fontSize: 10.5 }}>{item.docPacks}</div>
                    </div>
                    <div>
                      <div style={{ color: "var(--text-muted)" }}>
                        {item.matched ? "Actual Received:" : "Physically Counted:"}
                      </div>
                      <div style={{ fontWeight: 800, color: item.matched ? "var(--status-green)" : "var(--status-red)" }}>
                        {item.actualUnits} Units
                      </div>
                      <div style={{ color: "var(--text-muted)", fontSize: 10.5 }}>{item.actualPacks}</div>
                    </div>
                  </div>}

                  {item.note && (
                    <div style={{
                      marginTop: 8, background: "#fef3c720", border: "1px solid #fef3c7",
                      borderRadius: 6, padding: "6px 8px", fontSize: 11, color: "#b45309",
                    }}>
                      ⓘ {item.note}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* 3. Dock Photographic Evidence */}
            <div style={{ marginBottom: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                <span style={{ fontSize: 10.5, fontWeight: 800, color: "var(--text-muted)", letterSpacing: "0.08em" }}>
                  3. DOCK PHOTOGRAPHIC EVIDENCE
                </span>
                <span style={{ fontSize: 11, color: "var(--text-muted)" }}>{selectedGrn.dockPhotosCount} sample captures · choose to attach locally</span>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
                {["Pallet Unloading", "Bill Document", "Damage Box"].map((label, idx) => (
                  <label key={idx} style={{
                    height: 64, borderRadius: 6, background: "var(--bg-input)", border: "1px solid var(--border)",
                    display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
                    cursor: "pointer",
                  }}>
                    <span style={{ fontSize: 18 }}>📸</span>
                    <span style={{ fontSize: 9.5, color: "var(--text-muted)", marginTop: 2 }}>Choose {label}</span>
                    <input type="file" accept="image/*" capture="environment" hidden onChange={(event) => setNotice(event.target.files?.[0] ? `${event.target.files[0].name} selected for ${label}. The image has not been uploaded.` : "No photo selected.")} />
                  </label>
                ))}
              </div>
            </div>

            {/* Confirmed Receiving Total & Button */}
            <div style={{
              background: "var(--bg-surface)", border: "1px solid var(--border)",
              borderRadius: 8, padding: "14px", marginTop: 12,
            }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)" }}>Confirmed Receiving Total:</span>
                <span style={{ fontSize: 16, fontWeight: 900, color: "var(--text-primary)" }}>
                  {confirmedUnits} Units ({isReceivingDraft ? `${(confirmedUnits / 12).toFixed(confirmedUnits % 12 ? 1 : 0)} Pks counted` : selectedGrn.packs})
                </span>
              </div>

              <div style={{ display: "flex", gap: 8 }}>
                <button className="btn btn-ghost" style={{ flex: 1, padding: "10px", justifyContent: "center" }} onClick={() => { localStorage.setItem("bossone-inbound-draft", JSON.stringify(selectedGrn)); setNotice(`Draft ${selectedGrn.grnNo} saved in this browser only.`); }}>
                  Save Draft
                </button>
                <button
                  onClick={handleConfirmStockReceipt}
                  className="btn btn-navy"
                  style={{ flex: 2, padding: "10px", justifyContent: "center" }}
                >
                  ✓ Confirm Stock Receipt (demo only)
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

