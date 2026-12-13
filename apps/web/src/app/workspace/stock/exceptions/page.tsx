"use client";

import { useRef, useState } from "react";

type SeverityLevel = "CRITICAL" | "HIGH" | "MEDIUM";
type ExceptionCategory =
  | "Shortage in Collection"
  | "Collection Damage"
  | "Stock Count Mismatch"
  | "Quarantine Overdue";

type EscalationState =
  | "Awaiting Owner Approval"
  | "Pending Write-off Review"
  | "Under Owner Review"
  | "Lab Retest In Progress";

interface AuditTimelineItem {
  time: string;
  team: string;
  note: string;
}

interface ExceptionDetail {
  orderRef: string;
  itemName: string;
  metricLabels: [string, string, string];
  metricValues: [string, string, string];
  metricSubs: [string, string, string];
  ownerStatus: string;
  ownerNote: string;
  ownerSent: string;
  ownerViewed?: string;
  accountantStatus: string;
  accountantNote: string;
  timeline: AuditTimelineItem[];
}

interface StockException {
  id: string;
  level: SeverityLevel;
  category: ExceptionCategory;
  sku: string;
  skuColor: string;
  description: string;
  cause: string;
  staff: string;
  escalationStatus: string;
  escalationTo: string;
  escalationState: EscalationState;
  detail: ExceptionDetail;
}

const INITIAL_EXCEPTIONS: StockException[] = [
  {
    id: "EXP-2024-0089",
    level: "CRITICAL",
    category: "Shortage in Collection",
    sku: "ARG-OIL-100",
    skuColor: "var(--status-red)",
    description: "Ordered 48 Bottles (2.0 Packs); only 36 Bottles available in pick face.",
    cause: "Bay A-04 physical count variance. Supervisor slip #RS-402 filed. Balance stock exhausted in primary pick face.",
    staff: "Rajan P. (Senior Mgr)",
    escalationStatus: "Awaiting Owner Approval",
    escalationTo: "Main Owner & Accountant",
    escalationState: "Awaiting Owner Approval",
    detail: {
      orderRef: "#ORD-2024-8842 (Salon Glow & Spa)",
      itemName: "Pure Argan Treatment 100ml",
      metricLabels: ["Ordered", "Collected", "Deficit"],
      metricValues: ["48", "36", "-12"],
      metricSubs: ["2.0 Master Pks", "1.5 Master Pks", "0.5 Master Pk"],
      ownerStatus: "Awaiting Action",
      ownerNote: "Required: Approve partial dispatch of 36 units to prevent courier miss; issue backorder authorization for remaining 12 units.",
      ownerSent: "Today 11:25 AM",
      ownerViewed: "Today 11:32 AM",
      accountantStatus: "Actioned 11:40 AM",
      accountantNote: "Invoice #INV-B842 revised down by LKR 22,200 (12 Bottles @ LKR 1,850/unit) with credit voucher #CR-1049 attached.",
      timeline: [
        { time: "11:42 AM", team: "Logistics Dispatch Team", note: "Salon Glow informed of split-dispatch schedule via Wave 4 desk." },
        { time: "11:40 AM", team: "Accountant (M. Perera)", note: "Provisional credit voucher #CR-1049 attached to #ORD-2024-8842." },
        { time: "11:25 AM", team: "Stock Manager (Rajan P.)", note: "Shortage slip #RS-402 raised and escalated to Main Owner." },
      ],
    },
  },
  {
    id: "EXP-2024-0088",
    level: "HIGH",
    category: "Collection Damage",
    sku: "KRT-SER-250",
    skuColor: "var(--status-orange)",
    description: "Forklift pallet knock dented 4 cartons (48 units) during Bay D-03 staging.",
    cause: "Dock handling incident at Bay D-03 during morning pallet transfer for Wave 4 dispatch.",
    staff: "Kusal M. (Forklift Op)",
    escalationStatus: "Pending Write-off Review",
    escalationTo: "Main Owner",
    escalationState: "Pending Write-off Review",
    detail: {
      orderRef: "#ORD-2024-8839 (Crown Salon Chain)",
      itemName: "Keratin Smooth Restorative Serum 250ml",
      metricLabels: ["Staged", "Intact", "Damaged"],
      metricValues: ["120", "72", "-48"],
      metricSubs: ["10 Master Pks", "6 Master Pks", "4 Cartons Dented"],
      ownerStatus: "Pending Review",
      ownerNote: "Write-off request #WO-204 submitted for 48 dented units; replacement cartons pulled from overflow Bay D-08.",
      ownerSent: "Today 10:15 AM",
      ownerViewed: "Today 10:28 AM",
      accountantStatus: "Pending Write-off",
      accountantNote: "Estimated scrap loss LKR 117,600 (4 × LKR 29,400/pk). Awaiting Owner scrap sign-off before ledger write-off.",
      timeline: [
        { time: "10:28 AM", team: "Owner Operations Desk", note: "Incident photos reviewed; awaiting final write-off authorization." },
        { time: "10:15 AM", team: "Stock Manager (Rajan P.)", note: "Quarantined 48 damaged bottles to Quarantine Bay D; logged dock photo proof." },
      ],
    },
  },
  {
    id: "EXP-2024-0082",
    level: "MEDIUM",
    category: "Stock Count Mismatch",
    sku: "TRT-AMP-50",
    skuColor: "var(--status-yellow)",
    description: "Physical count logged +2 units surplus above ERP system balance.",
    cause: "Cycle count audit #CNT-2024-W42 uncovered 2 unrecorded loose ampoule boxes in Bay B-02.",
    staff: "Dilshan T. (Auditor)",
    escalationStatus: "Under Owner Review",
    escalationTo: "Owner (Audit #CNT-W42)",
    escalationState: "Under Owner Review",
    detail: {
      orderRef: "Audit #CNT-2024-W42 (Zone B)",
      itemName: "Intensive Scalp Treatment Ampoules 50ml",
      metricLabels: ["System Qty", "Counted Qty", "Variance"],
      metricValues: ["120", "122", "+2"],
      metricSubs: ["10 Master Pks", "10 Pks + 2 Units", "+2 Surplus"],
      ownerStatus: "Under Review",
      ownerNote: "Dual-witness count signed by Rajan P. & Kusal M. Requesting approval to post +2 reconciliation adjustment.",
      ownerSent: "Today 10:10 AM",
      accountantStatus: "Synced (No Loss)",
      accountantNote: "Positive inventory variance (+LKR 6,200). Pending Owner approval to adjust asset valuation.",
      timeline: [
        { time: "10:12 AM", team: "Cycle Audit System", note: "Batch #CNT-2024-W42 discrepancy automatically linked to #EXP-2024-0082." },
        { time: "10:10 AM", team: "Dilshan T. & Kusal M.", note: "Dual-checker verification completed at Bay B-02." },
      ],
    },
  },
  {
    id: "EXP-2024-0078",
    level: "MEDIUM",
    category: "Quarantine Overdue",
    sku: "CIN-CEY-025",
    skuColor: "var(--accent-purple)",
    description: "24 Bottles quarantined >72h awaiting supplier cap seal verification.",
    cause: "Batch #LOT-CIN-09 held at Quarantine Bay pending manufacturer seal integrity assay.",
    staff: "Rajan P. (Senior Mgr)",
    escalationStatus: "Lab Retest In Progress",
    escalationTo: "QC Lead & Owner",
    escalationState: "Lab Retest In Progress",
    detail: {
      orderRef: "GRN-2024-0874 / Hold #QH-19",
      itemName: "Ceylon Cinnamon Essence 250ml",
      metricLabels: ["Received", "Cleared", "On Hold"],
      metricValues: ["180", "156", "24"],
      metricSubs: ["7.5 Master Pks", "6.5 Master Pks", "1 Pack >72h Hold"],
      ownerStatus: "QC Escalated",
      ownerNote: "72-hour SLA exceeded. QC Lead instructed to finalize supplier return or release within current shift.",
      ownerSent: "Yesterday 04:00 PM",
      ownerViewed: "Today 08:30 AM",
      accountantStatus: "Supplier Debit Hold",
      accountantNote: "LKR 31,200 supplier credit hold placed pending QC lab assay outcome.",
      timeline: [
        { time: "08:30 AM", team: "QC Lead (Dilshan T.)", note: "Seal pressure test scheduled at 01:30 PM today." },
        { time: "Yesterday", team: "Stock Manager (Rajan P.)", note: "Segregated 24 bottles into Quarantine Hold Bay Q-02." },
      ],
    },
  },
];

const CAMERA_SNAPS = [
  { id: "Bay A-04", title: "Pick Face A-04 Shortage", time: "11:18 AM", tag: "EXP-0089", color: "#ef4444", note: "Empty rear shelf slot captured during Wave 4 pick for #ORD-2024-8842." },
  { id: "Bay D-03", title: "Dented Carton Inspection", time: "10:12 AM", tag: "EXP-0088", color: "#f97316", note: "4 outer wholesale cartons crushed on lower corner after pallet bump." },
  { id: "Bay B-02", title: "Cycle Audit Surplus Box", time: "09:58 AM", tag: "EXP-0082", color: "#eab308", note: "2 loose units found behind primary ampoule tray during W42 count." },
  { id: "Bay Q-02", title: "Quarantine Hold Seal", time: "08:30 AM", tag: "EXP-0078", color: "#10b981", note: "Quarantine Bay Q-02 tamper tape applied awaiting QC lab verification." },
];

const LEVEL_STYLES: Record<SeverityLevel, { bg: string; color: string; border: string; dot: string }> = {
  CRITICAL: { bg: "#7f1d1d20", color: "var(--status-red)", border: "#ef444440", dot: "#ef4444" },
  HIGH:     { bg: "#7c2d1220", color: "var(--status-orange)", border: "#f9731640", dot: "#f97316" },
  MEDIUM:   { bg: "#71350020", color: "var(--status-yellow)", border: "#eab30840", dot: "#eab308" },
};

const ESCALATION_STATE_STYLES: Record<EscalationState, { color: string; bg: string }> = {
  "Awaiting Owner Approval":  { color: "var(--status-orange)", bg: "#7c2d1225" },
  "Pending Write-off Review": { color: "var(--status-yellow)", bg: "#71350025" },
  "Under Owner Review":       { color: "var(--status-blue)",   bg: "#1e3a5f25" },
  "Lab Retest In Progress":   { color: "var(--accent-purple)", bg: "#6d28d925" },
};

function SeverityBadge({ level }: { level: SeverityLevel }) {
  const s = LEVEL_STYLES[level];
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", gap: 4,
      background: s.bg, color: s.color, border: `1px solid ${s.border}`,
      borderRadius: 7, padding: "3px 8px",
      fontSize: 10.5, fontWeight: 800, letterSpacing: "0.07em", whiteSpace: "nowrap",
    }}>
      <span style={{ width: 6, height: 6, borderRadius: "50%", background: s.dot, flexShrink: 0 }} />
      {level}
    </span>
  );
}

export default function StockExceptionsPage() {
  const [exceptions, setExceptions] = useState<StockException[]>(INITIAL_EXCEPTIONS);
  const [activeTab, setActiveTab] = useState(0);
  const [sortMode, setSortMode] = useState<"severity" | "newest">("severity");
  const [selectedId, setSelectedId] = useState<string>(INITIAL_EXCEPTIONS[0].id);
  const [notice, setNotice] = useState("");
  const [detailExpanded, setDetailExpanded] = useState(false);
  const [panelFlash, setPanelFlash] = useState(false);

  // Modals
  const [showLogModal, setShowLogModal] = useState(false);
  const [newCategory, setNewCategory] = useState<ExceptionCategory>("Shortage in Collection");
  const [newLevel, setNewLevel] = useState<SeverityLevel>("HIGH");
  const [newSku, setNewSku] = useState("ARG-OIL-100");
  const [newOrderRef, setNewOrderRef] = useState("#ORD-2024-8845");
  const [newUnitsAffected, setNewUnitsAffected] = useState(12);
  const [newDesc, setNewDesc] = useState("");
  const [newCause, setNewCause] = useState("");
  const [previewSnap, setPreviewSnap] = useState<(typeof CAMERA_SNAPS)[number] | null>(null);

  const sidePanelRef = useRef<HTMLDivElement>(null);
  const feedTopRef = useRef<HTMLDivElement>(null);

  const selected = exceptions.find((e) => e.id === selectedId) ?? exceptions[0];

  const shortageCount = exceptions.filter((e) => e.category === "Shortage in Collection").length;
  const damageCount = exceptions.filter((e) => e.category === "Collection Damage").length;
  const mismatchCount = exceptions.filter((e) => e.category === "Stock Count Mismatch").length;
  const quarantineCount = exceptions.filter((e) => e.category === "Quarantine Overdue").length;
  const criticalCount = exceptions.filter((e) => e.level === "CRITICAL" || e.level === "HIGH").length;

  const filterTabs = [
    `All Open (${exceptions.length})`,
    `Warehouse Shortages (${shortageCount})`,
    `Damaged in Collection (${damageCount})`,
    `Stock Mismatch (${mismatchCount})`,
  ];

  const severityRank: Record<SeverityLevel, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2 };

  const visibleExceptions = exceptions
    .filter((item) =>
      activeTab === 0
      || (activeTab === 1 && item.category === "Shortage in Collection")
      || (activeTab === 2 && item.category === "Collection Damage")
      || (activeTab === 3 && item.category === "Stock Count Mismatch")
    )
    .sort((a, b) => (sortMode === "severity" ? severityRank[a.level] - severityRank[b.level] : 0));

  const openResolutionHub = (exc: StockException) => {
    setSelectedId(exc.id);
    setPanelFlash(true);
    setTimeout(() => setPanelFlash(false), 850);
    requestAnimationFrame(() => {
      sidePanelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const handleCreateException = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDesc.trim()) return;
    const nextId = `EXP-2024-00${90 + exceptions.length}`;
    const levelColor =
      newLevel === "CRITICAL" ? "var(--status-red)" : newLevel === "HIGH" ? "var(--status-orange)" : "var(--status-yellow)";

    const created: StockException = {
      id: nextId,
      level: newLevel,
      category: newCategory,
      sku: newSku.trim().toUpperCase() || "UNASSIGNED",
      skuColor: levelColor,
      description: newDesc.trim(),
      cause: newCause.trim() || "Logged by Senior Stock Manager during Shift A.",
      staff: "Rajan P. (Senior Mgr)",
      escalationStatus: "Awaiting Owner Approval",
      escalationTo: "Main Owner & Accountant",
      escalationState: "Awaiting Owner Approval",
      detail: {
        orderRef: newOrderRef.trim() || "Manual Warehouse Log",
        itemName: `SKU ${newSku.trim().toUpperCase() || "UNASSIGNED"}`,
        metricLabels: ["Expected", "Verified", "Variance"],
        metricValues: [`${newUnitsAffected}`, "0", `-${newUnitsAffected}`],
        metricSubs: ["Logged Baseline", "Pending Action", "Exception Impact"],
        ownerStatus: "Awaiting Action",
        ownerNote: `${newCategory}: ${newDesc.trim()}`,
        ownerSent: "Just now",
        accountantStatus: "Pending Review",
        accountantNote: "Escalated from Stock Manager console; awaiting financial valuation check.",
        timeline: [
          { time: "Just now", team: "Stock Manager (Rajan P.)", note: `Logged ${nextId} (${newCategory}) for ${newSku.toUpperCase()}.` },
        ],
      },
    };

    setExceptions((prev) => [created, ...prev]);
    setSelectedId(created.id);
    setActiveTab(0);
    setShowLogModal(false);
    setNewDesc("");
    setNewCause("");
    setNotice(`✓ ${nextId} logged and selected in Exception Resolution Hub.`);
    requestAnimationFrame(() => {
      sidePanelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  return (
    <div className="sm-page sm-exceptions-page" style={{ display: "flex", flexDirection: "column", height: "100%", background: "var(--bg-base)" }}>
      {notice && (
        <div
          role="status"
          onClick={() => setNotice("")}
          style={{
            position: "fixed", zIndex: 40, bottom: 20, right: 24, maxWidth: 440,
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
          <span style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 600, letterSpacing: "0.05em" }}>WAREHOUSE HUB: WH01</span>
          <span style={{ color: "var(--border-bright)" }}>›</span>
          <span style={{ fontSize: 11, color: "var(--status-orange)", fontWeight: 600 }}>TELEMETRY SECURE</span>
        </div>

        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.02em", marginBottom: 4 }}>
              Stock Exceptions &amp; Issue Management
            </h1>
            <p style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
              Track, escalate, and resolve operational warehouse exceptions across stock availability, picking shortages, and customer order delays.
            </p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
              <div style={{
                display: "flex", alignItems: "center", gap: 5,
                background: "var(--bg-card)", border: "1px solid var(--border)",
                borderRadius: 7, padding: "5px 10px",
              }}>
                <span style={{ fontSize: 11, color: "var(--text-muted)" }}>OPEN CASELOAD</span>
                <span style={{ fontSize: 14, fontWeight: 800, color: "var(--status-red)" }}>{exceptions.length} Active</span>
              </div>
              <div style={{
                display: "flex", alignItems: "center", gap: 5,
                background: "var(--bg-card)", border: "1px solid #10b98130",
                borderRadius: 7, padding: "5px 10px",
              }}>
                <span style={{ fontSize: 11, color: "var(--text-muted)" }}>SLA COMPLIANCE</span>
                <span style={{ fontSize: 14, fontWeight: 800, color: "var(--status-green)" }}>94.2%</span>
                <span style={{ fontSize: 11, color: "var(--status-green)" }}>+1.4%</span>
              </div>
            </div>
            <button type="button" className="btn btn-danger" onClick={() => setShowLogModal(true)}>
              + Log New Exception
            </button>
          </div>
        </div>

        {/* ── Stat tiles ───────────────────────────── */}
        <div className="sm-kpi-grid" style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 12, marginTop: 14 }}>
          {[
            { label: "Critical & High Blockers", value: `${criticalCount}`, sub: "Issues", subsub: "Impacting active Wave 4 dispatch", color: "var(--status-red)", icon: "🚫" },
            { label: "Warehouse Shortages", value: `${shortageCount}`, sub: "Issue", subsub: "Order collection deficit in Bay A", color: "var(--status-orange)", icon: "🛒" },
            { label: "Quarantine Holds", value: `${quarantineCount}`, sub: "Lot on Hold", subsub: "Returned stock awaiting lab check", color: "var(--status-yellow)", icon: "⚖" },
            { label: "Executive Escalations", value: `${exceptions.length}`, sub: "Open Loops", subsub: "Owner Review • Accountant Audit", color: "var(--accent-purple)", icon: "📋" },
          ].map((s) => (
            <div key={s.label} className="stat-card" style={{ padding: "14px 16px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <div>
                  <div className="stat-card-label">{s.label}</div>
                  <div style={{ display: "flex", alignItems: "baseline", gap: 6, marginTop: 4 }}>
                    <span style={{ fontSize: 28, fontWeight: 800, color: s.color, lineHeight: 1 }}>{s.value}</span>
                    <span style={{ fontSize: 12.5, color: "var(--text-muted)", fontWeight: 500 }}>{s.sub}</span>
                  </div>
                </div>
                <span style={{ fontSize: 18 }}>{s.icon}</span>
              </div>
              <div style={{ fontSize: 10.5, color: s.color, opacity: 0.85, marginTop: 5 }}>⚠ {s.subsub}</div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Body ────────────────────────────────────── */}
      <div className="sm-page-split sm-exceptions-split" style={{ flex: 1, display: "flex", overflow: "hidden" }}>

        {/* ── Left side ─────────────────────────────── */}
        <div ref={feedTopRef} className="sm-list-panel" style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden", minWidth: 0 }}>

          {/* Filter tabs */}
          <div style={{
            padding: "0 16px", borderBottom: "1px solid var(--border)",
            background: "var(--bg-sidebar)", flexShrink: 0,
            display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, overflowX: "auto",
          }}>
            <div className="tab-bar" style={{ border: "none", flex: 1 }}>
              {filterTabs.map((tab, i) => (
                <button key={tab} className={`tab-item ${activeTab === i ? "tab-active" : ""}`} onClick={() => setActiveTab(i)}>
                  {tab}
                </button>
              ))}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
              <span style={{ fontSize: 11, color: "#94a3b8" }}>Sort:</span>
              <select
                aria-label="Sort exceptions"
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as "severity" | "newest")}
                style={{
                  background: "rgba(255,255,255,0.08)",
                  border: "1px solid rgba(255,255,255,0.16)",
                  borderRadius: 6,
                  color: "#f8fafc",
                  fontSize: 11,
                  padding: "3px 8px",
                }}
              >
                <option value="severity" style={{ color: "#0f172a" }}>Severity Highest</option>
                <option value="newest" style={{ color: "#0f172a" }}>Newest First</option>
              </select>
            </div>
          </div>

          {/* Feed header */}
          <div style={{
            padding: "8px 16px", borderBottom: "1px solid var(--border)",
            background: "var(--bg-sidebar)", flexShrink: 0,
            display: "flex", justifyContent: "space-between", alignItems: "center",
          }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: "#f8fafc" }}>
              Active Exceptions Feed{" "}
              <span style={{
                fontSize: 10, background: "rgba(239, 68, 68, 0.2)", color: "#fca5a5",
                border: "1px solid rgba(239, 68, 68, 0.35)", borderRadius: 5, padding: "2px 7px", fontWeight: 700, marginLeft: 4,
              }}>Real-time Live</span>
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ fontSize: 11, color: "#94a3b8" }}>Auto-refreshed 2m ago</span>
              <button
                type="button"
                onClick={() => setNotice("✓ Exception telemetry feed refreshed.")}
                style={{ background: "transparent", border: 0, fontSize: 12, color: "#38bdf8", cursor: "pointer" }}
                title="Refresh feed"
              >↺</button>
            </div>
          </div>

          {/* Table */}
          <div className="sm-table-scroll" style={{ flex: 1, overflowY: "auto" }}>
            <table className="bossone-table">
              <thead>
                <tr>
                  <th>Exception &amp; Level</th>
                  <th>Category / SKU</th>
                  <th>Description &amp; Cause</th>
                  <th>Escalation &amp; Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {visibleExceptions.map((exc) => {
                  const escStyle = ESCALATION_STATE_STYLES[exc.escalationState];
                  return (
                    <tr
                      key={exc.id}
                      className={selected.id === exc.id ? "row-active" : ""}
                      onClick={() => openResolutionHub(exc)}
                      style={{ cursor: "pointer" }}
                    >
                      <td>
                        <div style={{ fontWeight: 800, fontSize: 12, color: "var(--text-primary)", marginBottom: 4, whiteSpace: "nowrap" }}>{exc.id}</div>
                        <SeverityBadge level={exc.level} />
                      </td>
                      <td>
                        <div style={{ fontWeight: 600, fontSize: 12, color: "var(--text-primary)" }}>{exc.category}</div>
                        <div style={{
                          display: "inline-block", marginTop: 4,
                          background: "var(--bg-input)", border: "1px solid var(--border)",
                          borderRadius: 5, padding: "1px 7px",
                        }}>
                          <span className="monospace" style={{ color: exc.skuColor, fontSize: 11, fontWeight: 700 }}>{exc.sku}</span>
                        </div>
                        <div style={{ fontSize: 10.5, color: "var(--text-muted)", marginTop: 3 }}>Staff: {exc.staff}</div>
                      </td>
                      <td style={{ maxWidth: 260 }}>
                        <div style={{ fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.45 }}>{exc.description}</div>
                      </td>
                      <td>
                        <div style={{ fontSize: 10.5, color: "var(--text-muted)", marginBottom: 5 }}>{exc.escalationTo}</div>
                        <span style={{
                          display: "inline-block",
                          background: escStyle.bg, color: escStyle.color,
                          borderRadius: 6, padding: "3px 8px",
                          fontSize: 10.5, fontWeight: 700, whiteSpace: "nowrap",
                        }}>{exc.escalationState}</span>
                      </td>
                      <td>
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            openResolutionHub(exc);
                          }}
                          className="btn btn-teal"
                          style={{ padding: "5px 11px", fontSize: 11 }}
                        >
                          {exc.level === "CRITICAL" ? "Inspect" : "Review"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Footer */}
          <div style={{
            padding: "8px 16px", borderTop: "1px solid var(--border)",
            background: "var(--bg-sidebar)", flexShrink: 0,
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <span style={{ fontSize: 11.5, color: "#cbd5e1" }}>
                Showing {visibleExceptions.length} of {exceptions.length} unresolved warehouse exceptions
              </span>
            </div>
            {/* Warehouse Inspection Feed strip */}
            <div style={{
              background: "var(--bg-card)", border: "1px solid var(--border)",
              borderRadius: 8, padding: "8px 12px",
              display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap",
            }}>
              <div>
                <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", letterSpacing: "0.1em", marginBottom: 2 }}>WAREHOUSE INSPECTION FEED</div>
                <div style={{ fontSize: 11.5, color: "var(--text-secondary)" }}>Staging Bay Camera &amp; QC Snaps (Click to inspect)</div>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {CAMERA_SNAPS.map((snap) => (
                  <button
                    key={snap.id}
                    type="button"
                    onClick={() => setPreviewSnap(snap)}
                    style={{
                      background: "var(--bg-input)",
                      border: `1px solid ${snap.color}50`,
                      borderRadius: 6,
                      padding: "4px 9px",
                      display: "flex",
                      alignItems: "center",
                      gap: 5,
                      fontSize: 11,
                      fontWeight: 700,
                      color: "var(--text-primary)",
                      cursor: "pointer",
                    }}
                  >
                    <span style={{ width: 7, height: 7, borderRadius: "50%", background: snap.color }} />
                    {snap.id}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* ── Right: Resolution Hub ──────────────────── */}
        <div
          ref={sidePanelRef}
          className="split-panel sm-side-panel"
          style={{
            display: "flex",
            flexDirection: "column",
            boxShadow: panelFlash ? "inset 0 0 0 2px var(--accent-teal), var(--shadow-panel)" : "var(--shadow-panel)",
            transition: "box-shadow 0.25s ease",
            ...(detailExpanded ? { flex: "0 0 65%", maxWidth: "65%", width: "65%" } : {}),
          }}
        >
          <div style={{ padding: "14px 16px", borderBottom: "1px solid var(--border)", flexShrink: 0 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", letterSpacing: "0.1em" }}>EXCEPTION RESOLUTION HUB</div>
                <SeverityBadge level={selected.level} />
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <button
                  type="button"
                  onClick={() => feedTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
                  className="btn btn-ghost"
                  style={{ padding: "3px 8px", fontSize: 10 }}
                  title="Scroll back to feed"
                >
                  ↑ Feed
                </button>
                <button
                  type="button"
                  style={{
                    background: "var(--bg-card)", border: "1px solid var(--border)",
                    borderRadius: 5, padding: "3px 7px", cursor: "pointer",
                    fontSize: 11, color: "var(--text-muted)",
                  }}
                  onClick={() => setDetailExpanded((expanded) => !expanded)}
                  aria-label={detailExpanded ? "Return to split view" : "Expand case details"}
                >
                  {detailExpanded ? "↙" : "⤢"}
                </button>
              </div>
            </div>
            <div style={{ fontSize: 15, fontWeight: 800, color: "var(--accent-teal)" }}>CASE #{selected.id}</div>
          </div>

          <div style={{ flex: 1, overflowY: "auto", padding: "14px 16px" }}>
            {/* Incident Overview */}
            <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", letterSpacing: "0.1em", marginBottom: 10 }}>
              INCIDENT OVERVIEW <span style={{ color: "var(--accent-teal)" }}>Wave 4 – Colombo Express</span>
            </div>

            <div style={{
              background: "var(--bg-card)", border: "1px solid var(--border)",
              borderRadius: 8, padding: "12px 14px", marginBottom: 14,
            }}>
              <div style={{ marginBottom: 10 }}>
                <div style={{ fontSize: 10, color: "var(--text-muted)", marginBottom: 2 }}>Linked Order / Audit Ref</div>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: "var(--status-blue)" }}>{selected.detail.orderRef}</div>
              </div>
              <div style={{ marginBottom: 10 }}>
                <div style={{ fontSize: 10, color: "var(--text-muted)", marginBottom: 2 }}>Item / SKU</div>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: "var(--text-primary)" }}>
                  {selected.detail.itemName} • <span className="monospace">{selected.sku}</span>
                </div>
              </div>

              {/* Quantities */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
                {[0, 1, 2].map((idx) => {
                  const color = idx === 0 ? "var(--text-primary)" : idx === 1 ? "var(--status-yellow)" : "var(--status-red)";
                  return (
                    <div key={idx} style={{
                      background: "var(--bg-input)", border: `1px solid ${color}30`,
                      borderRadius: 7, padding: "8px 10px", textAlign: "center",
                    }}>
                      <div style={{ fontSize: 9.5, color: "var(--text-muted)", fontWeight: 700, marginBottom: 3 }}>
                        {selected.detail.metricLabels[idx]}
                      </div>
                      <div style={{ fontSize: 20, fontWeight: 800, color, lineHeight: 1 }}>
                        {selected.detail.metricValues[idx]}
                      </div>
                      <div style={{ fontSize: 9.5, color: "var(--text-muted)", marginTop: 3 }}>
                        {selected.detail.metricSubs[idx]}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Root cause */}
              <div style={{ marginTop: 10, background: "#7f1d1d20", border: "1px solid #ef444430", borderRadius: 7, padding: "8px 10px" }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: "var(--status-red)", marginBottom: 3 }}>Root Cause</div>
                <div style={{ fontSize: 11.5, color: "var(--text-secondary)", lineHeight: 1.5 }}>{selected.cause}</div>
              </div>
            </div>

            {/* Dual-path Escalation */}
            <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", letterSpacing: "0.1em", marginBottom: 10 }}>
              DUAL-PATH ESCALATION STATUS
            </div>

            {/* Main Owner track */}
            <div style={{
              background: "var(--bg-card)", border: "1px solid var(--border)",
              borderRadius: 8, padding: "12px 14px", marginBottom: 8,
              borderLeft: "3px solid var(--status-orange)",
            }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--status-orange)" strokeWidth="2.5" strokeLinecap="round">
                    <path d="M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zm0-6V8m-4 4h8"/>
                  </svg>
                  <span style={{ fontSize: 12, fontWeight: 700, color: "var(--text-primary)" }}>Main Owner (Operations Release)</span>
                </div>
                <span style={{
                  background: "#7c2d1220", color: "var(--status-orange)",
                  border: "1px solid #f9731630", borderRadius: 6, padding: "2px 7px",
                  fontSize: 10, fontWeight: 700,
                }}>{selected.detail.ownerStatus}</span>
              </div>
              <div style={{ fontSize: 11.5, color: "var(--text-secondary)", lineHeight: 1.5, marginBottom: 6 }}>
                {selected.detail.ownerNote}
              </div>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <span style={{ fontSize: 10, color: "var(--text-muted)" }}>Sent: {selected.detail.ownerSent}</span>
                {selected.detail.ownerViewed && (
                  <span style={{ fontSize: 10, color: "var(--status-green)" }}>Viewed by Owner: {selected.detail.ownerViewed}</span>
                )}
              </div>
            </div>

            {/* Accountant track */}
            <div style={{
              background: "var(--bg-card)", border: "1px solid var(--border)",
              borderRadius: 8, padding: "12px 14px", marginBottom: 14,
              borderLeft: "3px solid var(--accent-teal)",
            }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--accent-teal)" strokeWidth="2.5" strokeLinecap="round">
                    <rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>
                  </svg>
                  <span style={{ fontSize: 12, fontWeight: 700, color: "var(--text-primary)" }}>Accountant (Invoice &amp; Credit Note)</span>
                </div>
                <span style={{
                  background: "#064e3b30", color: "var(--status-green)",
                  border: "1px solid #10b98130", borderRadius: 6, padding: "2px 7px",
                  fontSize: 10, fontWeight: 700,
                }}>{selected.detail.accountantStatus}</span>
              </div>
              <div style={{ fontSize: 11.5, color: "var(--text-secondary)", lineHeight: 1.5 }}>
                {selected.detail.accountantNote}
              </div>
            </div>

            {/* Audit timeline */}
            <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", letterSpacing: "0.1em", marginBottom: 8 }}>
              LIVE AUDIT TIMELINE <span style={{ color: "var(--text-disabled)", fontWeight: 500 }}>{selected.detail.timeline.length} Events Logged</span>
            </div>
            {selected.detail.timeline.map((ev, i) => (
              <div key={i} style={{
                display: "flex", gap: 10,
                borderLeft: "2px solid var(--border-bright)", paddingLeft: 12, paddingBottom: 10,
              }}>
                <div>
                  <div style={{ fontSize: 10.5, color: "var(--accent-teal)", fontWeight: 700, marginBottom: 2 }}>{ev.time}</div>
                  <div style={{ fontSize: 11.5, fontWeight: 600, color: "var(--text-primary)", marginBottom: 2 }}>{ev.team}</div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{ev.note}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Log New Exception Modal ─────────────────── */}
      {showLogModal && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: "fixed", inset: 0, zIndex: 50,
            background: "rgba(9, 13, 20, 0.7)",
            display: "flex", alignItems: "center", justifyContent: "center", padding: 16,
          }}
          onClick={() => setShowLogModal(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateException}
            style={{
              width: "100%", maxWidth: 480,
              background: "var(--bg-card)", border: "1px solid var(--border)",
              borderRadius: 12, padding: 20, boxShadow: "var(--shadow-panel)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <h2 style={{ fontSize: 16, fontWeight: 800, color: "var(--text-primary)" }}>Log Warehouse Stock Exception</h2>
              <button type="button" onClick={() => setShowLogModal(false)} className="btn btn-ghost" style={{ padding: "3px 8px" }}>✕</button>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 10 }}>
              <div>
                <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: "var(--text-muted)", marginBottom: 4 }}>Category</label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as ExceptionCategory)}
                  className="input-base"
                  style={{ width: "100%", padding: "7px 9px", fontSize: 12 }}
                >
                  <option value="Shortage in Collection">Shortage in Collection</option>
                  <option value="Collection Damage">Collection Damage</option>
                  <option value="Stock Count Mismatch">Stock Count Mismatch</option>
                  <option value="Quarantine Overdue">Quarantine Overdue</option>
                </select>
              </div>
              <div>
                <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: "var(--text-muted)", marginBottom: 4 }}>Severity</label>
                <select
                  value={newLevel}
                  onChange={(e) => setNewLevel(e.target.value as SeverityLevel)}
                  className="input-base"
                  style={{ width: "100%", padding: "7px 9px", fontSize: 12 }}
                >
                  <option value="CRITICAL">CRITICAL</option>
                  <option value="HIGH">HIGH</option>
                  <option value="MEDIUM">MEDIUM</option>
                </select>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 90px", gap: 10, marginBottom: 10 }}>
              <div>
                <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: "var(--text-muted)", marginBottom: 4 }}>SKU Code</label>
                <input
                  value={newSku}
                  onChange={(e) => setNewSku(e.target.value)}
                  className="input-base"
                  style={{ width: "100%", padding: "7px 9px", fontSize: 12 }}
                  placeholder="ARG-OIL-100"
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: "var(--text-muted)", marginBottom: 4 }}>Order / Batch Ref</label>
                <input
                  value={newOrderRef}
                  onChange={(e) => setNewOrderRef(e.target.value)}
                  className="input-base"
                  style={{ width: "100%", padding: "7px 9px", fontSize: 12 }}
                  placeholder="#ORD-2024-8845"
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: "var(--text-muted)", marginBottom: 4 }}>Units</label>
                <input
                  type="number"
                  min={1}
                  value={newUnitsAffected}
                  onChange={(e) => setNewUnitsAffected(Math.max(1, Number(e.target.value) || 1))}
                  className="input-base"
                  style={{ width: "100%", padding: "7px 9px", fontSize: 12 }}
                />
              </div>
            </div>

            <div style={{ marginBottom: 10 }}>
              <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: "var(--text-muted)", marginBottom: 4 }}>Issue Description *</label>
              <textarea
                required
                rows={2}
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                className="input-base"
                style={{ width: "100%", padding: "7px 9px", fontSize: 12 }}
                placeholder="e.g., 12 bottles missing from Bay A-04 during Wave 4 picking..."
              />
            </div>

            <div style={{ marginBottom: 14 }}>
              <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: "var(--text-muted)", marginBottom: 4 }}>Root Cause / Immediate Note</label>
              <input
                value={newCause}
                onChange={(e) => setNewCause(e.target.value)}
                className="input-base"
                style={{ width: "100%", padding: "7px 9px", fontSize: 12 }}
                placeholder="e.g., Supervisor shortage slip #RS-408 filed"
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button type="button" onClick={() => setShowLogModal(false)} className="btn btn-ghost" style={{ padding: "7px 14px" }}>Cancel</button>
              <button type="submit" className="btn btn-danger" style={{ padding: "7px 14px" }}>Submit &amp; Escalate Exception</button>
            </div>
          </form>
        </div>
      )}

      {/* ── Camera Snap Preview Modal ───────────────── */}
      {previewSnap && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: "fixed", inset: 0, zIndex: 50,
            background: "rgba(9, 13, 20, 0.7)",
            display: "flex", alignItems: "center", justifyContent: "center", padding: 16,
          }}
          onClick={() => setPreviewSnap(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%", maxWidth: 420,
              background: "var(--bg-card)", border: "1px solid var(--border)",
              borderRadius: 12, padding: 18, boxShadow: "var(--shadow-panel)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <span style={{ fontSize: 13, fontWeight: 800, color: "var(--text-primary)" }}>
                📷 {previewSnap.title} ({previewSnap.id})
              </span>
              <button type="button" onClick={() => setPreviewSnap(null)} className="btn btn-ghost" style={{ padding: "2px 8px" }}>✕</button>
            </div>
            <div style={{
              height: 150, borderRadius: 8, background: "var(--bg-input)",
              border: `1px dashed ${previewSnap.color}60`,
              display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6, marginBottom: 10,
            }}>
              <span style={{ fontSize: 11, fontWeight: 800, color: previewSnap.color }}>BAY TELEMETRY CAPTURE • {previewSnap.tag}</span>
              <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>Captured {previewSnap.time} • Warehouse Cam WH01</span>
            </div>
            <p style={{ fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.5 }}>{previewSnap.note}</p>
          </div>
        </div>
      )}
    </div>
  );
}
