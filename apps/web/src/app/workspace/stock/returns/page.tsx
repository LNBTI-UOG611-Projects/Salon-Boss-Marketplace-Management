"use client";

import { useRef, useState } from "react";

type RmaStatus = "Awaiting Stocking" | "Awaiting QC" | "Locked by Finance" | "Completed";
type PanelMode = "inspect" | "view" | "audit";

interface AuditEntry {
  role: string;
  person: string;
  time: string;
  note: string;
  type: "deliverer" | "accountant" | "qc" | "stock";
}

interface AllocationSplit {
  restock: number;
  quarantine: number;
  damaged: number;
}

interface RmaEntry {
  id: string;
  rmaNo: string;
  orderNo: string;
  customer: string;
  customerCode: string;
  reason: string;
  sku: string;
  productName: string;
  totalUnits: number;
  maxRestockAllowed: number;
  returnedQty: string;
  returnedUnit: string;
  qcResult: string;
  acctSignOff: string;
  status: RmaStatus;
  bay: string;
  auditTrail: AuditEntry[];
  allocation: AllocationSplit;
}

const INITIAL_RMAS: RmaEntry[] = [
  {
    id: "1",
    rmaNo: "RMA-2024-0142",
    orderNo: "#ORD-2024-8831",
    customer: "Salon Elegance",
    customerCode: "Kandy Wholesale Hub",
    reason: "Client reported transit damage on outer carton",
    sku: "ARG-OIL-100",
    productName: "Argan Moisture Hair Oil (100ml)",
    totalUnits: 24,
    maxRestockAllowed: 12,
    returnedQty: "24 Bottles",
    returnedUnit: "1 Ctn (×24 PK) • ARG-OIL-100",
    qcResult: "QC: 12 Pass / 12 Crushed",
    acctSignOff: "Acct: Partial Credit Approved",
    status: "Awaiting Stocking",
    bay: "BAY 02",
    auditTrail: [
      {
        role: "Deliverer",
        person: "Kamal S. (EMP#DEL-04)",
        time: "08:45 AM",
        note: "Delivered in heavy rain. Client rejected Carton #2 due to moisture penetration on outer cardboard.",
        type: "deliverer",
      },
      {
        role: "Accountant Resolution",
        person: "M. Perera",
        time: "09:15 AM",
        note: "Credit Note #CR-882 sanctioned for 12 damaged units; 12 sellable units cleared for stock re-absorption.",
        type: "accountant",
      },
      {
        role: "QC Lead",
        person: "Dilshan T.",
        time: "10:00 AM",
        note: "12 Units: Cap safety tamper-seals intact, glass immaculate. 12 Units: Dropper pipette crushed with fluid leakage.",
        type: "qc",
      },
    ],
    allocation: { restock: 12, quarantine: 0, damaged: 12 },
  },
  {
    id: "2",
    rmaNo: "RMA-2024-0140",
    orderNo: "#ORD-2024-8815",
    customer: "Luxe Hair Studio",
    customerCode: "Colombo 03",
    reason: "Customer order cancelled prior to opening",
    sku: "KER-SRM-50",
    productName: "Keratin Smooth Serum (50ml)",
    totalUnits: 12,
    maxRestockAllowed: 12,
    returnedQty: "12 Bottles",
    returnedUnit: "0.5 Ctn • KER-SRM-50",
    qcResult: "QC: 12/12 Pristine Seal",
    acctSignOff: "Acct: Full Restock Auth",
    status: "Awaiting Stocking",
    bay: "BAY 04",
    auditTrail: [
      {
        role: "Deliverer",
        person: "Nuwan K. (EMP#DEL-07)",
        time: "08:10 AM",
        note: "Salon cancelled before delivery handover; unopened half-carton returned straight to Colombo DC.",
        type: "deliverer",
      },
      {
        role: "Accountant Resolution",
        person: "M. Perera",
        time: "09:05 AM",
        note: "Order cancellation reversal #CR-885 approved for full value upon stock restock confirmation.",
        type: "accountant",
      },
      {
        role: "QC Lead",
        person: "Dilshan T.",
        time: "09:40 AM",
        note: "All 12 tamper-evident factory seals pristine. Batch expiry 09/2027 verified. Cleared for Bin A-12.",
        type: "qc",
      },
    ],
    allocation: { restock: 12, quarantine: 0, damaged: 0 },
  },
  {
    id: "3",
    rmaNo: "RMA-2024-0139",
    orderNo: "#ORD-2024-8808",
    customer: "Aura Beauty Lounge",
    customerCode: "Nugegoda",
    reason: "Wrong variant shipped — seal intact",
    sku: "SLK-MSK-250",
    productName: "Silk Keratin Repair Mask (250g)",
    totalUnits: 12,
    maxRestockAllowed: 12,
    returnedQty: "12 Jars",
    returnedUnit: "1 Ctn (×12 PK) • SLK-MSK-250",
    qcResult: "QC: 12/12 Seal Verified",
    acctSignOff: "Acct: Swap Credit Cleared",
    status: "Awaiting Stocking",
    bay: "BAY 01",
    auditTrail: [
      {
        role: "Deliverer",
        person: "Kamal S. (EMP#DEL-04)",
        time: "09:00 AM",
        note: "Picked up unopened 12-jar carton after replacement shipment was delivered.",
        type: "deliverer",
      },
      {
        role: "Accountant Resolution",
        person: "M. Perera",
        time: "09:30 AM",
        note: "Zero-fee exchange adjustment #EX-412 approved. Units ready for inventory re-entry.",
        type: "accountant",
      },
      {
        role: "QC Lead",
        person: "S. Jayawardena",
        time: "10:10 AM",
        note: "12/12 jars sealed, labels clean, zero temperature exposure. Ready for Stock Manager classification.",
        type: "qc",
      },
    ],
    allocation: { restock: 12, quarantine: 0, damaged: 0 },
  },
  {
    id: "4",
    rmaNo: "RMA-2024-0141",
    orderNo: "#ORD-2024-8824",
    customer: "Velvet Touch Salon",
    customerCode: "Gampaha",
    reason: "Suspected cloudiness in serum batch",
    sku: "BOT-ELX-100",
    productName: "Botanical Elixir Drop (100ml)",
    totalUnits: 10,
    maxRestockAllowed: 0,
    returnedQty: "10 Bottles",
    returnedUnit: "Loose Units • BOT-ELX-100",
    qcResult: "QC: Pending Dock Bay",
    acctSignOff: "Acct: Pending QC Result",
    status: "Awaiting QC",
    bay: "QC DOCK",
    auditTrail: [
      {
        role: "Deliverer",
        person: "Ruwan P. (EMP#DEL-02)",
        time: "10:25 AM",
        note: "Collected 10 opened/unopened sample bottles from Gampaha branch for lab check.",
        type: "deliverer",
      },
    ],
    allocation: { restock: 0, quarantine: 0, damaged: 0 },
  },
  {
    id: "5",
    rmaNo: "RMA-2024-0138",
    orderNo: "#ORD-2024-8799",
    customer: "Crown Salon",
    customerCode: "Negombo Outlet",
    reason: "Scalp Treatment leakage claim",
    sku: "SCP-TRT",
    productName: "Scalp Treatment Concentrate (150ml)",
    totalUnits: 6,
    maxRestockAllowed: 2,
    returnedQty: "6 Bottles",
    returnedUnit: "Loose Units • SCP-TRT",
    qcResult: "QC: 2 Intact / 4 Leaking",
    acctSignOff: "Acct: Claim Review",
    status: "Locked by Finance",
    bay: "BAY 05",
    auditTrail: [
      {
        role: "Deliverer",
        person: "Nuwan K. (EMP#DEL-07)",
        time: "Yesterday, 04:15 PM",
        note: "Returned 6 loose bottles from Negombo outlet; outer sleeve stained with treatment solution.",
        type: "deliverer",
      },
      {
        role: "QC Lead",
        person: "Dilshan T.",
        time: "Today, 08:20 AM",
        note: "4 bottles have cracked neck seals; 2 bottles visually intact. Pending finance claim settlement.",
        type: "qc",
      },
      {
        role: "Accountant Resolution",
        person: "M. Perera",
        time: "Today, 09:50 AM",
        note: "Claim #CLM-204 under supplier warranty review. Stock intake locked until credit note is issued.",
        type: "accountant",
      },
    ],
    allocation: { restock: 0, quarantine: 0, damaged: 0 },
  },
  {
    id: "6",
    rmaNo: "RMA-2024-0135",
    orderNo: "#ORD-2024-8750",
    customer: "Colombo Spa Sanctuary",
    customerCode: "Galle Face Hotel Branch",
    reason: "Excess stock return (over-ordered)",
    sku: "CIN-ESS",
    productName: "Ceylon Cinnamon Essence (250ml)",
    totalUnits: 24,
    maxRestockAllowed: 24,
    returnedQty: "24 Bottles",
    returnedUnit: "1 Ctn (×24 PK) • CIN-ESS",
    qcResult: "QC: 24/24 Restock Verified",
    acctSignOff: "Acct: CN-871 Settled",
    status: "Completed",
    bay: "DONE",
    auditTrail: [
      {
        role: "Deliverer",
        person: "Kamal S. (EMP#DEL-04)",
        time: "Yesterday, 02:30 PM",
        note: "Returned 1 unopened master carton from Galle Face Spa store room.",
        type: "deliverer",
      },
      {
        role: "QC Lead",
        person: "Dilshan T.",
        time: "Yesterday, 03:45 PM",
        note: "24/24 bottles factory-sealed, lot #CIN-2024-19B intact. Approved for active inventory.",
        type: "qc",
      },
      {
        role: "Accountant Resolution",
        person: "M. Perera",
        time: "Yesterday, 04:20 PM",
        note: "Credit Note #CN-871 (LKR 48,000) settled to customer ledger.",
        type: "accountant",
      },
      {
        role: "Stock Manager",
        person: "Rajan P. (Senior Stock Manager)",
        time: "Yesterday, 04:45 PM",
        note: "Classified & confirmed: 24 units → Restock (Bin A-12), 0 Quarantine, 0 Damaged.",
        type: "stock",
      },
    ],
    allocation: { restock: 24, quarantine: 0, damaged: 0 },
  },
];

const STATUS_STYLES: Record<RmaStatus, { bg: string; color: string; border: string }> = {
  "Awaiting Stocking": { bg: "#1e3a5f20", color: "var(--status-blue)", border: "#3b82f635" },
  "Awaiting QC":       { bg: "#71350020", color: "var(--status-yellow)", border: "#eab30835" },
  "Locked by Finance": { bg: "#7c2d1220", color: "var(--status-orange)", border: "#f9731635" },
  "Completed":         { bg: "#14532d20", color: "var(--status-green)", border: "#16a34a35" },
};

const AUDIT_COLORS = {
  deliverer: "var(--status-blue)",
  accountant: "var(--accent-amber)",
  qc: "var(--status-green)",
  stock: "var(--accent-teal)",
};

const AUDIT_LABELS = {
  deliverer: "DELIVERER NOTE",
  accountant: "FINANCIAL SIGN-OFF",
  qc: "QC INSPECTION",
  stock: "STOCK CLASSIFICATION",
};

function StatusBadge({ status }: { status: RmaStatus }) {
  const s = STATUS_STYLES[status];
  return (
    <span style={{
      display: "inline-block", background: s.bg, color: s.color,
      border: `1px solid ${s.border}`, borderRadius: 7,
      padding: "4px 9px", fontSize: 11, fontWeight: 700, whiteSpace: "nowrap",
    }}>{status}</span>
  );
}

function getPanelMode(status: RmaStatus): PanelMode {
  if (status === "Awaiting Stocking") return "inspect";
  if (status === "Completed") return "audit";
  return "view";
}

export default function StockReturnsPage() {
  const [rmas, setRmas] = useState<RmaEntry[]>(INITIAL_RMAS);
  const [activePipeline, setActivePipeline] = useState(2);
  const [activeSubTab, setActiveSubTab] = useState(1);
  const [selectedId, setSelectedId] = useState<string>(INITIAL_RMAS[0].id);
  const [draftAlloc, setDraftAlloc] = useState<AllocationSplit>(INITIAL_RMAS[0].allocation);
  const [notice, setNotice] = useState("");
  const [panelFlash, setPanelFlash] = useState(false);

  const sidePanelRef = useRef<HTMLDivElement>(null);
  const queueTopRef = useRef<HTMLDivElement>(null);

  const selectedRma = rmas.find((r) => r.id === selectedId) ?? rmas[0];
  const panelMode = getPanelMode(selectedRma.status);

  // Dynamic counts synced with table
  const awaitingStockList = rmas.filter((r) => r.status === "Awaiting Stocking");
  const awaitingQcList = rmas.filter((r) => r.status === "Awaiting QC");
  const awaitingAcctList = rmas.filter((r) => r.status === "Locked by Finance");
  const completedList = rmas.filter((r) => r.status === "Completed");
  const awaitingUnitsTotal = awaitingStockList.reduce((acc, r) => acc + r.totalUnits, 0);

  const pipelineCards = [
    { label: "Awaiting Physical Return", count: 2, sub: "Approved by Service Mgr" },
    { label: "Awaiting QC Inspection", count: awaitingQcList.length, sub: "In Dock QC Queue" },
    { label: "Awaiting Classification", count: awaitingStockList.length, alert: awaitingStockList.length > 0 },
    { label: "Completed & Processed", count: 17 + completedList.length, sub: `${completedList.length} in current queue` },
  ];

  const subTabs = [
    `All Returns (${rmas.length})`,
    `Awaiting Stock (${awaitingStockList.length})`,
    `Awaiting QC (${awaitingQcList.length})`,
    `Awaiting Accountant (${awaitingAcctList.length})`,
    `Completed (${completedList.length})`,
  ];

  const visibleRmas = rmas.filter((rma) =>
    activeSubTab === 0
    || (activeSubTab === 1 && rma.status === "Awaiting Stocking")
    || (activeSubTab === 2 && rma.status === "Awaiting QC")
    || (activeSubTab === 3 && rma.status === "Locked by Finance")
    || (activeSubTab === 4 && rma.status === "Completed")
  );

  const openActionPanel = (rma: RmaEntry) => {
    setSelectedId(rma.id);
    setDraftAlloc(rma.allocation);
    setPanelFlash(true);
    setTimeout(() => setPanelFlash(false), 900);
    // Bring side panel cleanly into view on <=1600px stacked viewports
    requestAnimationFrame(() => {
      sidePanelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const updateQty = (field: keyof AllocationSplit, rawValue: number) => {
    const safeVal = Number.isNaN(rawValue) ? 0 : Math.max(0, Math.min(selectedRma.totalUnits, Math.floor(rawValue)));
    setDraftAlloc((prev) => ({ ...prev, [field]: safeVal }));
  };

  const allocatedSum = draftAlloc.restock + draftAlloc.quarantine + draftAlloc.damaged;
  const exceedsQcRestock = draftAlloc.restock > selectedRma.maxRestockAllowed;
  const isSumValid = allocatedSum === selectedRma.totalUnits;
  const canConfirm = panelMode === "inspect" && isSumValid && !exceedsQcRestock;

  const handleConfirmClassification = () => {
    if (!canConfirm) return;
    const nowTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const stockNote: AuditEntry = {
      role: "Stock Manager",
      person: "Rajan P. (Senior Stock Manager)",
      time: `Today, ${nowTime}`,
      note: `Classified & confirmed: ${draftAlloc.restock} units → Restock (Bin A-12), ${draftAlloc.quarantine} Quarantine, ${draftAlloc.damaged} Damaged.`,
      type: "stock",
    };

    setRmas((prev) =>
      prev.map((item) =>
        item.id === selectedRma.id
          ? {
              ...item,
              status: "Completed",
              bay: "DONE",
              allocation: { ...draftAlloc },
              auditTrail: [...item.auditTrail, stockNote],
            }
          : item
      )
    );

    try {
      localStorage.setItem(
        "bossone-return-classification",
        JSON.stringify({ rma: selectedRma.rmaNo, ...draftAlloc })
      );
    } catch {
      // ignore storage failure
    }

    setNotice(
      `✓ ${selectedRma.rmaNo} confirmed (${draftAlloc.restock} Restock, ${draftAlloc.quarantine} Quarantine, ${draftAlloc.damaged} Damaged) and moved to Completed.`
    );
  };

  return (
    <div className="sm-page sm-returns-page" style={{ display: "flex", flexDirection: "column", height: "100%", background: "var(--bg-base)" }}>
      {notice && (
        <div
          role="status"
          onClick={() => setNotice("")}
          style={{
            position: "fixed", zIndex: 30, bottom: 20, right: 24, maxWidth: 460,
            padding: "11px 16px", borderRadius: 8, background: "#0b1e36",
            border: "1px solid var(--accent-teal)", color: "white",
            boxShadow: "0 8px 28px rgba(0,0,0,0.28)", fontSize: 12.5, fontWeight: 600,
            cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10,
          }}
        >
          <span>{notice}</span>
          <strong style={{ opacity: 0.75 }}>×</strong>
        </div>
      )}

      {/* ── Page Header ─────────────────────────────── */}
      <div className="sm-page-header" style={{
        padding: "14px 20px 12px",
        borderBottom: "1px solid var(--border)",
        background: "var(--bg-surface)",
        flexShrink: 0,
      }}>
        {/* Breadcrumb */}
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
          <span style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 600, letterSpacing: "0.05em" }}>WAREHOUSE PROTOCOL • HUB WH01</span>
          <span style={{ color: "var(--border-bright)" }}>›</span>
          <span style={{ fontSize: 11, color: "var(--accent-amber)", fontWeight: 600 }}>REVERSE LOGISTICS</span>
        </div>

        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.02em", marginBottom: 4 }}>
              Customer Returns &amp; Stock Classification
            </h1>
            <p style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
              Verify QC-inspected customer returns and systematically classify received units into Restock, Quarantine, or Damaged channels.
            </p>
          </div>
          {/* Alert badges */}
          <div style={{ display: "flex", flexDirection: "column", gap: 6, flexShrink: 0 }}>
            <div style={{
              display: "flex", alignItems: "center", gap: 7,
              background: "#7f1d1d20", border: "1px solid #ef444430",
              borderRadius: 8, padding: "6px 12px",
            }}>
              <span style={{ fontSize: 11, color: "var(--status-red)", fontWeight: 700 }}>⚠ AWAITING STOCK ACTION</span>
              <span style={{ fontSize: 13, fontWeight: 800, color: "var(--status-red)" }}>
                {awaitingStockList.length} Returns ({awaitingUnitsTotal} Units)
              </span>
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <div style={{
                display: "flex", alignItems: "center", gap: 6,
                background: "#064e3b20", border: "1px solid #10b98130",
                borderRadius: 8, padding: "5px 10px", flex: 1,
              }}>
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="var(--status-green)" strokeWidth="3">
                  <path d="M20 6L9 17l-5-5"/>
                </svg>
                <span style={{ fontSize: 11, color: "var(--status-green)", fontWeight: 600 }}>QC VERIFIED 100% (Action Queue)</span>
              </div>
              <div style={{
                display: "flex", alignItems: "center", gap: 6,
                background: "#71350020", border: "1px solid #eab30830",
                borderRadius: 8, padding: "5px 10px", flex: 1,
              }}>
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="var(--status-yellow)" strokeWidth="3">
                  <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>
                </svg>
                <span style={{ fontSize: 11, color: "var(--status-yellow)", fontWeight: 600 }}>ACCOUNTANT SIGN-OFF Required Prior Intake</span>
              </div>
            </div>
          </div>
        </div>

        {/* ── Pipeline tabs ───────────────────────── */}
        <div className="sm-kpi-grid" style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 8, marginTop: 14 }}>
          {pipelineCards.map((tab, i) => (
            <button
              key={tab.label}
              onClick={() => {
                setActivePipeline(i);
                setActiveSubTab(i === 0 ? 0 : i === 1 ? 2 : i === 2 ? 1 : 4);
              }}
              style={{
                background: activePipeline === i ? "#14b8a615" : "var(--bg-card)",
                border: `1px solid ${activePipeline === i ? "var(--accent-teal)" : "var(--border)"}`,
                borderRadius: 9, padding: "10px 12px",
                cursor: "pointer", textAlign: "left", transition: "all 0.15s",
              }}
            >
              <div style={{ fontSize: 24, fontWeight: 800, color: activePipeline === i ? "var(--accent-teal)" : "var(--text-primary)", lineHeight: 1 }}>
                {tab.count}
              </div>
              <div style={{ fontSize: 11, color: activePipeline === i ? "var(--accent-teal)" : "var(--text-muted)", marginTop: 3, fontWeight: 500, lineHeight: 1.3 }}>
                {tab.label}
                {tab.alert && <span style={{ color: "var(--status-red)", marginLeft: 4 }}>● Requires Stock Manager Action</span>}
                {!tab.alert && tab.sub && <span style={{ display: "block", fontSize: 10, opacity: 0.8 }}>{tab.sub}</span>}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* ── Body ────────────────────────────────────── */}
      <div className="sm-page-split sm-returns-split" style={{ flex: 1, display: "flex", overflow: "hidden" }}>

        {/* ── Left side ─────────────────────────────── */}
        <div ref={queueTopRef} className="sm-list-panel" style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden", minWidth: 0 }}>

          {/* Sub tab bar */}
          <div style={{
            padding: "0 16px", borderBottom: "1px solid var(--border)",
            background: "var(--bg-sidebar)", flexShrink: 0,
            display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, overflowX: "auto",
          }}>
            <div className="tab-bar" style={{ border: "none", flex: 1 }}>
              {subTabs.map((tab, i) => (
                <button key={tab} className={`tab-item ${activeSubTab === i ? "tab-active" : ""}`} onClick={() => setActiveSubTab(i)}>
                  {tab}
                </button>
              ))}
            </div>
            <span style={{ fontSize: 11, color: "var(--text-muted)", flexShrink: 0 }}>⊕ PRIORITY: SHIFT A</span>
          </div>

          {/* Queue header */}
          <div style={{
            padding: "8px 16px", borderBottom: "1px solid var(--border)",
            background: "var(--bg-sidebar)", flexShrink: 0,
            display: "flex", justifyContent: "space-between", alignItems: "center",
          }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: "#f8fafc" }}>
              Active Return Intake Queue <span style={{ color: "#f87171", fontSize: 11, marginLeft: 4 }}>Real-time Live</span>
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span className="live-dot" />
              <span style={{ fontSize: 11, color: "#94a3b8" }}>Real-Time Sync: Colombo DC</span>
            </div>
          </div>

          {/* Table */}
          <div className="sm-table-scroll" style={{ flex: 1, overflowY: "auto" }}>
            <table className="bossone-table">
              <thead>
                <tr>
                  <th>RMA / Order</th>
                  <th>Customer &amp; Reason</th>
                  <th>Returned Stock</th>
                  <th>QC &amp; Sign-Off</th>
                  <th>Status</th>
                  <th>Act.</th>
                </tr>
              </thead>
              <tbody>
                {visibleRmas.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: "center", padding: "32px 16px", color: "var(--text-muted)" }}>
                      No returns currently in this queue stage.
                    </td>
                  </tr>
                ) : (
                  visibleRmas.map((rma) => {
                    const rowMode = getPanelMode(rma.status);
                    const btnLabel = rowMode === "inspect" ? "Inspect" : rowMode === "audit" ? "Audit" : "View";
                    const btnClass = rowMode === "inspect" ? "btn btn-teal" : "btn btn-ghost";
                    return (
                      <tr
                        key={rma.id}
                        className={selectedRma.id === rma.id ? "row-active" : ""}
                        onClick={() => openActionPanel(rma)}
                        style={{ cursor: "pointer" }}
                      >
                        <td>
                          <div style={{ fontSize: 12.5, fontWeight: 800, color: "var(--accent-amber)" }}>{rma.rmaNo}</div>
                          <div style={{ fontSize: 10.5, color: "var(--status-blue)" }}>{rma.orderNo}</div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 700, fontSize: 12.5, color: "var(--text-primary)" }}>{rma.customer}</div>
                          <div style={{ fontSize: 10.5, color: "var(--text-muted)" }}>{rma.customerCode}</div>
                          <div style={{ fontSize: 10.5, color: "var(--text-muted)", marginTop: 2 }}>&ldquo;{rma.reason}&rdquo;</div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 700, fontSize: 12.5, color: "var(--text-primary)" }}>{rma.returnedQty}</div>
                          <div style={{ fontSize: 10.5, color: "var(--text-muted)" }}>{rma.returnedUnit}</div>
                        </td>
                        <td>
                          <div style={{ fontSize: 10.5, color: rma.qcResult.includes("Pending") ? "var(--status-yellow)" : "var(--status-green)" }}>
                            {rma.qcResult.includes("Pending") ? "⏳" : "✓"} {rma.qcResult}
                          </div>
                          <div style={{ fontSize: 10.5, color: "var(--accent-amber)", marginTop: 2 }}>
                            {rma.acctSignOff.includes("Review") || rma.acctSignOff.includes("Pending") ? "⏳" : "✓"} {rma.acctSignOff}
                          </div>
                        </td>
                        <td><StatusBadge status={rma.status} /></td>
                        <td>
                          <button
                            type="button"
                            className={btnClass}
                            onClick={(event) => {
                              event.stopPropagation();
                              openActionPanel(rma);
                            }}
                            style={{ padding: "5px 11px", fontSize: 11 }}
                          >
                            {btnLabel}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* ── Right: Stock Classification / View / Audit Panel ── */}
        <div
          ref={sidePanelRef}
          className="split-panel sm-side-panel"
          style={{
            display: "flex",
            flexDirection: "column",
            boxShadow: panelFlash ? "inset 0 0 0 2px var(--accent-teal), var(--shadow-panel)" : "var(--shadow-panel)",
            transition: "box-shadow 0.25s ease",
          }}
        >
          {/* Panel Header */}
          <div style={{ padding: "14px 16px", borderBottom: "1px solid var(--border)", flexShrink: 0 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
              <span style={{ fontSize: 10, fontWeight: 800, color: "var(--text-muted)", letterSpacing: "0.1em" }}>
                {panelMode === "inspect"
                  ? "STOCK CLASSIFICATION REVIEW"
                  : panelMode === "audit"
                  ? "COMPLETED RETURN AUDIT HISTORY"
                  : "LOCKED RETURN DETAILS (READ-ONLY)"}
              </span>
              <span style={{
                fontSize: 9.5,
                fontWeight: 800,
                padding: "2px 7px",
                borderRadius: 5,
                background: panelMode === "inspect" ? "#0d948820" : panelMode === "audit" ? "#16a34a20" : "#ea580c20",
                color: panelMode === "inspect" ? "var(--accent-teal)" : panelMode === "audit" ? "var(--status-green)" : "var(--status-orange)",
                border: `1px solid ${panelMode === "inspect" ? "#0d948840" : panelMode === "audit" ? "#16a34a40" : "#ea580c40"}`,
              }}>
                {panelMode === "inspect" ? "ACTION REQUIRED" : panelMode === "audit" ? "READ-ONLY AUDIT" : "LOCKED VIEW"}
              </span>
            </div>

            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span style={{ fontSize: 15, fontWeight: 800, color: "var(--accent-amber)" }}>{selectedRma.rmaNo}</span>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{
                  background: "var(--bg-card)", border: "1px solid var(--border)",
                  borderRadius: 6, padding: "2px 7px", fontSize: 10.5, fontWeight: 700, color: "var(--accent-teal)",
                }}>{selectedRma.bay}</span>
                <button
                  type="button"
                  onClick={() => queueTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
                  className="btn btn-ghost"
                  style={{ padding: "2px 8px", fontSize: 10 }}
                  title="Scroll back up to return queue"
                >
                  ↑ Queue
                </button>
              </div>
            </div>
            <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 3 }}>
              Order Ref: {selectedRma.orderNo} • Client: {selectedRma.customer} ({selectedRma.customerCode})
            </div>
          </div>

          <div style={{ flex: 1, overflowY: "auto", padding: "14px 16px" }}>
            {/* Mode-specific Banner */}
            {panelMode === "view" && (
              <div style={{
                background: "#7c2d1220", border: "1px solid #f9731640",
                borderRadius: 8, padding: "10px 12px", marginBottom: 14,
                fontSize: 11.5, color: "var(--status-orange)", lineHeight: 1.45,
              }}>
                <strong>{selectedRma.status === "Locked by Finance" ? "🔒 Locked by Finance:" : "⏳ Awaiting QC Inspection:"}</strong>{" "}
                {selectedRma.status === "Locked by Finance"
                  ? "Read-only preview. Stock classification is blocked until the Accountant settles the financial claim."
                  : "Read-only preview. Waiting for Quality Controller dock inspection before Stock Manager intake."}
              </div>
            )}

            {panelMode === "audit" && (
              <div style={{
                background: "#14532d20", border: "1px solid #16a34a40",
                borderRadius: 8, padding: "10px 12px", marginBottom: 14,
                fontSize: 11.5, color: "var(--status-green)", lineHeight: 1.45,
              }}>
                <strong>✓ Completed &amp; Settled (Read-Only Audit):</strong> Full chronological record of Deliverer, QC, Accountant, and Stock Manager allocations.
              </div>
            )}

            {/* PRE-CLASSIFICATION AUDIT TRAIL */}
            <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", letterSpacing: "0.1em", marginBottom: 10 }}>
              {panelMode === "audit" ? "COMPLETE AUDIT HISTORY" : "PRE-CLASSIFICATION AUDIT TRAIL"}
            </div>

            {selectedRma.auditTrail.map((entry, i) => {
              const color = AUDIT_COLORS[entry.type];
              const label = AUDIT_LABELS[entry.type];
              return (
                <div key={i} style={{
                  background: "var(--bg-card)", border: "1px solid var(--border)",
                  borderRadius: 8, padding: "10px 12px", marginBottom: 8,
                  borderLeft: `3px solid ${color}`,
                }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 5 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                      <div style={{
                        width: 24, height: 24, borderRadius: 99,
                        background: `${color}25`, border: `1px solid ${color}50`,
                        display: "flex", alignItems: "center", justifyContent: "center",
                        fontSize: 9, fontWeight: 800, color: color,
                      }}>
                        {entry.person.substring(0, 2).toUpperCase()}
                      </div>
                      <span style={{ fontSize: 12, fontWeight: 700, color: "var(--text-primary)" }}>{entry.person}</span>
                    </div>
                    <span style={{ fontSize: 10.5, color: "var(--text-muted)" }}>{entry.time}</span>
                  </div>
                  <span style={{
                    display: "inline-block", background: `${color}20`,
                    border: `1px solid ${color}40`, color: color,
                    borderRadius: 5, padding: "1px 7px",
                    fontSize: 9.5, fontWeight: 700, letterSpacing: "0.07em", marginBottom: 6,
                  }}>{label}</span>
                  <p style={{ fontSize: 11.5, color: "var(--text-secondary)", lineHeight: 1.55 }}>&ldquo;{entry.note}&rdquo;</p>
                  {(entry.type === "deliverer" || entry.type === "qc") && (
                    <div style={{ marginTop: 6, display: "flex", gap: 8 }}>
                      <span style={{ fontSize: 10, color: "var(--status-blue)" }}>📎 dock_evidence_{selectedRma.rmaNo.slice(-4)}.jpg</span>
                      <span style={{ fontSize: 10, color: "var(--status-blue)" }}>📎 carton_seal_{selectedRma.rmaNo.slice(-4)}.jpg</span>
                    </div>
                  )}
                </div>
              );
            })}

            <hr className="divider" style={{ margin: "14px 0" }} />

            {/* Physical Stock Allocation */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
              <span style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", letterSpacing: "0.1em" }}>
                {panelMode === "audit" ? "FINAL STOCK ALLOCATION" : "PHYSICAL STOCK ALLOCATION"}
              </span>
              {panelMode === "inspect" && (
                <span style={{
                  fontSize: 10.5,
                  fontWeight: 800,
                  color: isSumValid ? "var(--status-green)" : "var(--status-red)",
                }}>
                  {allocatedSum} / {selectedRma.totalUnits} Units {isSumValid ? "✓" : "• Must match"}
                </span>
              )}
            </div>
            <div style={{ fontSize: 11.5, color: "var(--text-secondary)", marginBottom: 10 }}>
              {selectedRma.productName} • <span className="monospace">{selectedRma.sku}</span> • {selectedRma.totalUnits} Total Units
            </div>

            {(
              [
                {
                  key: "restock" as const,
                  label: "1. Restock (Sellable Stock)",
                  sub: selectedRma.maxRestockAllowed < selectedRma.totalUnits && panelMode === "inspect"
                    ? `Pristine seals. Enters Bin A-12 (QC max: ${selectedRma.maxRestockAllowed})`
                    : "Pristine seals. Enters Active Bin A-12",
                  color: "var(--status-green)",
                  icon: "✓",
                },
                {
                  key: "quarantine" as const,
                  label: "2. Quarantine (Hold / Re-Test)",
                  sub: "Secondary batch chemical assay required",
                  color: "var(--status-yellow)",
                  icon: "⚠",
                },
                {
                  key: "damaged" as const,
                  label: "3. Damaged (Scrap Write-Off)",
                  sub: "Liquid leak / ruptured glass. Quarantine Bay D",
                  color: "var(--status-red)",
                  icon: "✕",
                },
              ]
            ).map((alloc) => {
              const displayVal = panelMode === "view" ? "—" : panelMode === "audit" ? selectedRma.allocation[alloc.key] : draftAlloc[alloc.key];
              return (
                <div key={alloc.label} style={{
                  display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8,
                  background: "var(--bg-card)", border: `1px solid ${alloc.color}30`,
                  borderRadius: 8, padding: "10px 12px", marginBottom: 6,
                  opacity: panelMode === "view" ? 0.72 : 1,
                }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 9, minWidth: 0 }}>
                    <div style={{
                      width: 28, height: 28, borderRadius: 99,
                      background: `${alloc.color}20`, border: `1px solid ${alloc.color}50`,
                      display: "flex", alignItems: "center", justifyContent: "center",
                      fontSize: 13, color: alloc.color, flexShrink: 0,
                    }}>{alloc.icon}</div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-primary)" }}>{alloc.label}</div>
                      <div style={{ fontSize: 10.5, color: "var(--text-muted)", marginTop: 1 }}>{alloc.sub}</div>
                    </div>
                  </div>

                  {panelMode === "inspect" ? (
                    <div style={{ display: "flex", alignItems: "center", gap: 4, flexShrink: 0 }}>
                      <button
                        type="button"
                        onClick={() => updateQty(alloc.key, draftAlloc[alloc.key] - 1)}
                        className="btn btn-ghost"
                        style={{ width: 24, height: 28, padding: 0, justifyContent: "center" }}
                        aria-label={`Decrease ${alloc.label}`}
                      >−</button>
                      <input
                        type="number"
                        min={0}
                        max={selectedRma.totalUnits}
                        value={draftAlloc[alloc.key]}
                        onChange={(e) => updateQty(alloc.key, parseInt(e.target.value, 10))}
                        className="input-base"
                        style={{
                          width: 48, height: 28, textAlign: "center",
                          fontSize: 14, fontWeight: 800, color: alloc.color,
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => updateQty(alloc.key, draftAlloc[alloc.key] + 1)}
                        className="btn btn-ghost"
                        style={{ width: 24, height: 28, padding: 0, justifyContent: "center" }}
                        aria-label={`Increase ${alloc.label}`}
                      >+</button>
                    </div>
                  ) : (
                    <div style={{ fontSize: 20, fontWeight: 800, color: alloc.color, flexShrink: 0 }}>
                      {displayVal}
                    </div>
                  )}
                </div>
              );
            })}

            {panelMode === "inspect" && exceedsQcRestock && (
              <div style={{
                marginTop: 8, padding: "8px 10px", borderRadius: 7,
                background: "#7f1d1d25", border: "1px solid #ef444450",
                color: "var(--status-red)", fontSize: 11, fontWeight: 600,
              }}>
                ⚠ QC Guardrail: Only {selectedRma.maxRestockAllowed} units passed QC inspection. Remaining units cannot be marked Restock.
              </div>
            )}

            {panelMode === "inspect" && !isSumValid && (
              <div style={{
                marginTop: 8, padding: "8px 10px", borderRadius: 7,
                background: "#71350025", border: "1px solid #eab30850",
                color: "var(--status-yellow)", fontSize: 11, fontWeight: 600,
              }}>
                Allocated total ({allocatedSum}) must equal returned quantity ({selectedRma.totalUnits} units).
              </div>
            )}

            {/* Action Footer */}
            {panelMode === "inspect" && (
              <button
                type="button"
                className="btn btn-teal"
                disabled={!canConfirm}
                onClick={handleConfirmClassification}
                style={{
                  width: "100%", marginTop: 12, justifyContent: "center", padding: "9px 14px",
                  opacity: canConfirm ? 1 : 0.5, cursor: canConfirm ? "pointer" : "not-allowed",
                }}
              >
                Confirm Stock Classification →
              </button>
            )}

            {panelMode === "view" && (
              <button
                type="button"
                disabled
                className="btn btn-ghost"
                style={{ width: "100%", marginTop: 12, justifyContent: "center", padding: "9px 14px", opacity: 0.6, cursor: "not-allowed" }}
              >
                🔒 Classification Locked ({selectedRma.status})
              </button>
            )}

            {panelMode === "audit" && (
              <div style={{
                marginTop: 12, padding: "9px 12px", borderRadius: 8, textAlign: "center",
                background: "var(--bg-card)", border: "1px solid #16a34a40",
                color: "var(--status-green)", fontSize: 12, fontWeight: 700,
              }}>
                ✓ Completed &amp; Recorded in Immutable Stock Ledger
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
