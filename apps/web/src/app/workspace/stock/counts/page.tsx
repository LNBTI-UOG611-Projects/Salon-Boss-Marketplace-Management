"use client";

import { useState } from "react";

type CountStatus = "Active Counting" | "Submitted for Approval" | "Completed";

interface CountItem {
  sku: string;
  name: string;
  bay: string;
  packRatio: string;
  systemQty: number;
  systemPk: string;
  countedQty: number | null;
}

interface DocketInfo {
  id: string;
  status: string;
  evidence: string;
  evidenceTime: string;
  attestation: string;
  scanner: string;
}

interface CountBatch {
  id: string;
  batchNo: string;
  zone: string;
  zoneShort: string;
  auditor: string;
  witness: string;
  witnessBadge: string;
  completedAt: string;
  status: CountStatus;
  items: CountItem[];
  docket: DocketInfo;
}

interface CatalogSnapshotSku {
  sku: string;
  name: string;
  bay: string;
  zoneTag: string;
  packRatio: string;
  systemQty: number;
}

const WAREHOUSE_CATALOG_SNAPSHOT: CatalogSnapshotSku[] = [
  { sku: "ARG-OIL-100", name: "Argan Moisture Hair Oil 100ml", bay: "Bay A-04", zoneTag: "Zone A", packRatio: "1:24", systemQty: 240 },
  { sku: "KRT-SER-250", name: "Keratin Smooth Serum 250ml", bay: "Bay A-06", zoneTag: "Zone A", packRatio: "1:12", systemQty: 1440 },
  { sku: "TRT-AMP-50",  name: "Scalp Intensive Treatment 50ml", bay: "Bay B-02", zoneTag: "Zone B", packRatio: "1:12", systemQty: 120 },
  { sku: "CIN-CEY-025", name: "Ceylon Cinnamon Essence 250ml", bay: "Bay B-07", zoneTag: "Zone B", packRatio: "1:24", systemQty: 204 },
  { sku: "SLK-MSK-250", name: "Silk Keratin Repair Mask 250g", bay: "Bay C-01", zoneTag: "Zone C", packRatio: "1:12", systemQty: 180 },
  { sku: "BOT-ELX-100", name: "Botanical Elixir Drop 100ml", bay: "Bay C-05", zoneTag: "Zone C", packRatio: "1:24", systemQty: 96 },
  { sku: "CRM-CRK-490", name: "Salon Prep Cleansing Tonic 500ml", bay: "Bay D-02", zoneTag: "Zone D", packRatio: "1:12", systemQty: 360 },
];

const SCOPE_PRESETS = [
  { label: "Zone A & B High-Value Racks", short: "Sector A & B", filterTag: "Zone A" },
  { label: "Zone C — Masks & Botanicals", short: "Sector C", filterTag: "Zone C" },
  { label: "Zone D — Bulk Floor Cartons", short: "Sector D", filterTag: "Zone D" },
  { label: "Full Warehouse High-Velocity SKUs", short: "All Sectors", filterTag: "ALL" },
];

function formatPacks(qty: number, packRatio: string): string {
  const packSize = Number(packRatio.split(":").at(-1)) || 1;
  const pks = qty / packSize;
  const formatted = Number.isInteger(pks) ? `${pks}` : pks.toFixed(1);
  return `${formatted} ${pks === 1 ? "Master Pk" : "Master Pks"}`;
}

function getLineStatus(item: CountItem): {
  variance: number | null;
  status: "matched" | "variance" | "pending";
} {
  if (item.countedQty === null) {
    return { variance: null, status: "pending" };
  }
  const variance = item.countedQty - item.systemQty;
  return {
    variance,
    status: variance === 0 ? "matched" : "variance",
  };
}

const INITIAL_BATCHES: CountBatch[] = [
  {
    id: "CNT-2024-W42",
    batchNo: "#CNT-2024-W42",
    zone: "Zone A & B High-Value Racks",
    zoneShort: "Sector A & B",
    auditor: "Rajan P. (Lead)",
    witness: "Kusal M. (Witness)",
    witnessBadge: "Badge #EMP-844 · Verified",
    completedAt: "10:10 AM",
    status: "Submitted for Approval",
    items: [
      { sku: "ARG-OIL-100", name: "Argan Moisture Hair Oil", bay: "Bay A-04", packRatio: "1:24", systemQty: 240, systemPk: "10 Master Pks", countedQty: 228 },
      { sku: "KRT-SER-250", name: "Keratin Smooth Serum", bay: "Bay A-06", packRatio: "1:12", systemQty: 1440, systemPk: "120 Master Pks", countedQty: 1440 },
      { sku: "TRT-AMP-50", name: "Scalp Intensive Treatment", bay: "Bay B-02", packRatio: "1:12", systemQty: 120, systemPk: "10 Master Pks", countedQty: 122 },
      { sku: "CIN-CEY-025", name: "Ceylon Cinnamon Essence", bay: "Bay B-07", packRatio: "1:24", systemQty: 204, systemPk: "8.5 Master Pks", countedQty: 204 },
    ],
    docket: {
      id: "#CNT-2024-W42",
      status: "Submitted to Main Owner • Awaiting Authorization",
      evidence: "Bay-A04_DamageProof_01.jpg",
      evidenceTime: "Oct 24, 2024 • 09:48 AM • 2.4 MB",
      attestation:
        'Rajan P. (Senior Stock Manager): "Physical count completed with dual-checker sign-off by Kusal M. System stock remains at 240 units until Main Owner reviews discrepancy."',
      scanner: "Zebra TC-52",
    },
  },
  {
    id: "CNT-2024-W43",
    batchNo: "#CNT-2024-W43",
    zone: "Zone C — Masks & Botanicals",
    zoneShort: "Sector C",
    auditor: "S. Muthu (Lead)",
    witness: "Rajan P. (Witness)",
    witnessBadge: "Badge #EMP-104 · Verified",
    completedAt: "In Progress",
    status: "Active Counting",
    items: [
      { sku: "SLK-MSK-250", name: "Silk Keratin Repair Mask 250g", bay: "Bay C-01", packRatio: "1:12", systemQty: 180, systemPk: "15 Master Pks", countedQty: 180 },
      { sku: "BOT-ELX-100", name: "Botanical Elixir Drop 100ml", bay: "Bay C-05", packRatio: "1:24", systemQty: 96, systemPk: "4 Master Pks", countedQty: null },
    ],
    docket: {
      id: "#CNT-2024-W43",
      status: "Active Floor Counting • Open for Entry",
      evidence: "Bay-C01_RackScan_Live.jpg",
      evidenceTime: "Today • Active Shift A",
      attestation:
        'S. Muthu (Lead Auditor): "System quantities snapshotted at 11:00 AM. Walk each rack and enter counted physical bottles before synchronizing for Owner review."',
      scanner: "Zebra TC-52",
    },
  },
  {
    id: "CNT-2024-W41",
    batchNo: "#CNT-2024-W41",
    zone: "Zone D — Bulk Floor Cartons",
    zoneShort: "Sector D",
    auditor: "Rajan P. (Lead)",
    witness: "A. Kumara (Witness)",
    witnessBadge: "Badge #EMP-512 · Verified",
    completedAt: "Oct 17, 04:20 PM",
    status: "Completed",
    items: [
      { sku: "CRM-CRK-490", name: "Salon Prep Cleansing Tonic 500ml", bay: "Bay D-02", packRatio: "1:12", systemQty: 360, systemPk: "30 Master Pks", countedQty: 360 },
      { sku: "KRT-SER-250", name: "Keratin Smooth Serum", bay: "Bay A-06", packRatio: "1:12", systemQty: 1200, systemPk: "100 Master Pks", countedQty: 1196 },
    ],
    docket: {
      id: "#CNT-2024-W41",
      status: "Reconciled & Approved by Main Owner",
      evidence: "Bay-D02_SignedAudit_W41.jpg",
      evidenceTime: "Oct 17, 2024 • 04:15 PM • 1.8 MB",
      attestation:
        'Rajan P. (Senior Stock Manager): "Approved by Main Owner. -4 bottle shortfall written off to damage ledger #ADJ-4381."',
      scanner: "Zebra TC-52",
    },
  },
];

const DISC_STYLES = {
  matched:  { color: "var(--status-green)",  bg: "#064e3b20", label: "Verified ✓" },
  variance: { color: "var(--status-red)",    bg: "#7f1d1d20", label: "Discrepancy" },
  pending:  { color: "var(--status-yellow)", bg: "#71350020", label: "Awaiting Count" },
};

export default function StockCountsPage() {
  const [batches, setBatches] = useState<CountBatch[]>(INITIAL_BATCHES);
  const [activeTab, setActiveTab] = useState(2); // "Submitted for Approval"
  const [selectedBatchId, setSelectedBatchId] = useState<string>(INITIAL_BATCHES[0].id);
  const [notice, setNotice] = useState("");
  const [sortBy, setSortBy] = useState("Discrepancy (High-Low)");

  // Modals
  const [showNewBatchModal, setShowNewBatchModal] = useState(false);
  const [scopeIdx, setScopeIdx] = useState(0);
  const [customZone, setCustomZone] = useState("");
  const [leadAuditor, setLeadAuditor] = useState("Rajan P. (Lead)");
  const [witnessPerson, setWitnessPerson] = useState("Kusal M. (Witness)");
  const [selectedSkus, setSelectedSkus] = useState<string[]>(["ARG-OIL-100", "KRT-SER-250", "SLK-MSK-250"]);

  const [showAddSkuModal, setShowAddSkuModal] = useState(false);
  const [addSkuCode, setAddSkuCode] = useState(WAREHOUSE_CATALOG_SNAPSHOT[0].sku);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [showEvidenceModal, setShowEvidenceModal] = useState(false);

  const activeCountBatches = batches.filter((b) => b.status === "Active Counting");
  const submittedBatches = batches.filter((b) => b.status === "Submitted for Approval");
  const completedBatches = batches.filter((b) => b.status === "Completed");

  const tabFilters = [
    `All Audits (${batches.length})`,
    `Active Counting (${activeCountBatches.length})`,
    `Submitted for Approval (${submittedBatches.length})`,
    `Completed (${completedBatches.length})`,
  ];

  const matchingBatches = batches.filter(
    (b) =>
      activeTab === 0
      || (activeTab === 1 && b.status === "Active Counting")
      || (activeTab === 2 && b.status === "Submitted for Approval")
      || (activeTab === 3 && b.status === "Completed")
  );

  const selectedBatch =
    matchingBatches.find((b) => b.id === selectedBatchId) ?? matchingBatches[0] ?? batches[0];

  const isEditable = selectedBatch.status === "Active Counting";

  const displayItems = [...selectedBatch.items].sort((left, right) => {
    if (sortBy === "Timestamp") return 0;
    const lv = Math.abs(getLineStatus(left).variance ?? 99999);
    const rv = Math.abs(getLineStatus(right).variance ?? 99999);
    return rv - lv;
  });

  // Dynamic batch calculations
  const totalLines = selectedBatch.items.length;
  const matchedLines = selectedBatch.items.filter((i) => getLineStatus(i).status === "matched").length;
  const pendingLines = selectedBatch.items.filter((i) => i.countedQty === null).length;
  const systemTotal = selectedBatch.items.reduce((sum, i) => sum + i.systemQty, 0);
  const countedTotal = selectedBatch.items.reduce((sum, i) => sum + (i.countedQty ?? 0), 0);
  const varianceItems = selectedBatch.items.filter((i) => {
    const v = getLineStatus(i).variance;
    return v !== null && v !== 0;
  });
  const netFloorDelta = selectedBatch.items.reduce((sum, i) => sum + (getLineStatus(i).variance ?? 0), 0);

  const saveDraft = () => {
    try {
      localStorage.setItem("bossone-count-draft", JSON.stringify(selectedBatch));
    } catch {
      // ignore storage errors
    }
    setNotice(`✓ Draft progress saved locally for ${selectedBatch.batchNo}.`);
  };

  const exportSheet = () => {
    const rows = [
      ["SKU", "Product", "Bay", "Pack Ratio", "System Recorded", "Counted Qty", "Variance"],
      ...selectedBatch.items.map((item) => {
        const v = getLineStatus(item).variance;
        return [
          item.sku,
          item.name,
          item.bay,
          item.packRatio,
          `${item.systemQty}`,
          item.countedQty === null ? "Pending" : `${item.countedQty}`,
          v === null ? "Pending" : `${v}`,
        ];
      }),
    ];
    const blob = new Blob(
      [rows.map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(",")).join("\r\n")],
      { type: "text/csv;charset=utf-8" }
    );
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${selectedBatch.id}-count-sheet.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
    setNotice(`✓ Exported count sheet CSV for ${selectedBatch.batchNo}.`);
  };

  const handleScopeChange = (idx: number) => {
    setScopeIdx(idx);
    const preset = SCOPE_PRESETS[idx];
    const matched = WAREHOUSE_CATALOG_SNAPSHOT.filter(
      (s) => preset.filterTag === "ALL" || s.zoneTag === preset.filterTag
    ).map((s) => s.sku);
    setSelectedSkus(matched);
  };

  const toggleSnapshotSku = (sku: string) => {
    setSelectedSkus((prev) =>
      prev.includes(sku) ? prev.filter((item) => item !== sku) : [...prev, sku]
    );
  };

  const handleCreateBatch = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedSkus.length === 0) return;

    const weekNum = 43 + batches.length - INITIAL_BATCHES.length;
    const batchId = `CNT-2024-W${weekNum}`;
    const batchNo = `#${batchId}`;
    const preset = SCOPE_PRESETS[scopeIdx];
    const zoneName = customZone.trim() || preset.label;

    const snapshotItems: CountItem[] = WAREHOUSE_CATALOG_SNAPSHOT.filter((c) =>
      selectedSkus.includes(c.sku)
    ).map((c) => ({
      sku: c.sku,
      name: c.name,
      bay: c.bay,
      packRatio: c.packRatio,
      systemQty: c.systemQty,
      systemPk: formatPacks(c.systemQty, c.packRatio),
      countedQty: null,
    }));

    const newBatch: CountBatch = {
      id: batchId,
      batchNo,
      zone: zoneName,
      zoneShort: customZone.trim() || preset.short,
      auditor: leadAuditor,
      witness: witnessPerson,
      witnessBadge: "Verified Shift A Sign-off",
      completedAt: "Counting Active",
      status: "Active Counting",
      items: snapshotItems,
      docket: {
        id: batchNo,
        status: "Active Floor Counting • Snapshot Locked",
        evidence: `${batchId}_RackSnapshot.jpg`,
        evidenceTime: "Just created • Shift A",
        attestation: `${leadAuditor}: "System quantities snapshotted for ${zoneName}. Enter physical bottle counts in the table to calculate live variance."`,
        scanner: "Zebra TC-52",
      },
    };

    setBatches((prev) => [newBatch, ...prev]);
    setSelectedBatchId(newBatch.id);
    setActiveTab(1); // Switch straight to Active Counting
    setShowNewBatchModal(false);
    setCustomZone("");
    setNotice(`✓ Batch ${batchNo} created with ${snapshotItems.length} snapshotted SKUs under Active Counting.`);
  };

  const handleUpdateCountedQty = (sku: string, raw: string) => {
    const parsed = raw === "" ? null : Math.max(0, Math.floor(Number(raw) || 0));
    setBatches((prev) =>
      prev.map((b) =>
        b.id === selectedBatch.id
          ? {
              ...b,
              items: b.items.map((line) => (line.sku === sku ? { ...line, countedQty: parsed } : line)),
            }
          : b
      )
    );
  };

  const handleAddSkuToBatch = (e: React.FormEvent) => {
    e.preventDefault();
    const cat = WAREHOUSE_CATALOG_SNAPSHOT.find((c) => c.sku === addSkuCode);
    if (!cat) return;
    if (selectedBatch.items.some((i) => i.sku === cat.sku)) {
      setNotice(`${cat.sku} is already included in ${selectedBatch.batchNo}.`);
      setShowAddSkuModal(false);
      return;
    }

    const newLine: CountItem = {
      sku: cat.sku,
      name: cat.name,
      bay: cat.bay,
      packRatio: cat.packRatio,
      systemQty: cat.systemQty,
      systemPk: formatPacks(cat.systemQty, cat.packRatio),
      countedQty: null,
    };

    setBatches((prev) =>
      prev.map((b) => (b.id === selectedBatch.id ? { ...b, items: [...b.items, newLine] } : b))
    );
    setShowAddSkuModal(false);
    setNotice(`✓ Added ${cat.sku} (System Snapshot: ${cat.systemQty} units) to ${selectedBatch.batchNo}.`);
  };

  const handleConfirmSubmission = () => {
    const nowTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    setBatches((prev) =>
      prev.map((b) =>
        b.id === selectedBatch.id
          ? {
              ...b,
              status: "Submitted for Approval",
              completedAt: nowTime,
              items: b.items.map((line) => ({
                ...line,
                countedQty: line.countedQty ?? line.systemQty,
              })),
              docket: {
                ...b.docket,
                status: "Submitted to Main Owner • Awaiting Authorization",
                attestation: `${b.auditor}: "Physical count completed with dual-checker sign-off by ${b.witness}. Submitted for Main Owner discrepancy review."`,
              },
            }
          : b
      )
    );
    setShowSubmitModal(false);
    setActiveTab(2); // Submitted for Approval
    setNotice(`✓ ${selectedBatch.batchNo} submitted for Main Owner approval.`);
  };

  return (
    <div className="sm-page sm-counts-page" style={{ display: "flex", flexDirection: "column", height: "100%", background: "var(--bg-base)" }}>
      {notice && (
        <div
          role="status"
          onClick={() => setNotice("")}
          style={{
            position: "fixed", zIndex: 40, bottom: 20, right: 24, maxWidth: 460,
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
          <span style={{ fontSize: 11, color: "var(--accent-teal)", fontWeight: 600 }}>Cycle Audit Module • SYS-REF: AUD-REC-2024</span>
        </div>

        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
              <span style={{ display: "flex", alignItems: "center", gap: 5, background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 6, padding: "2px 8px" }}>
                <span className="live-dot" style={{ width: 6, height: 6 }} />
                <span style={{ fontSize: 11, fontWeight: 700, color: "var(--accent-teal)" }}>Cycle Audit Module</span>
              </span>
              <span style={{ fontSize: 11, color: "var(--text-muted)" }}>SYS-REF: AUD-REC-2024</span>
            </div>
            <h1 style={{ fontSize: 22, fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.02em", marginBottom: 2 }}>
              Physical Stock Count &amp; Reconciliation
            </h1>
            <p style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
              Verify physical floor inventory against WMS system snapshots and submit discrepancy reconciliations for Main Owner authorization.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-teal"
            onClick={() => setShowNewBatchModal(true)}
            style={{ padding: "8px 14px" }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <circle cx="12" cy="12" r="10"/><path d="M12 8v8m-4-4h8"/>
            </svg>
            + Start New Count Batch
          </button>
        </div>

        {/* ── Stat tiles ───────────────────────────── */}
        <div className="sm-kpi-grid" style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 12, marginTop: 14 }}>
          {[
            {
              label: "Active Floor Counts",
              value: `${activeCountBatches.length + submittedBatches.length}`.padStart(2, "0"),
              sub: "Batches",
              subsub: `• ${activeCountBatches.length} In Counting • ${submittedBatches.length} Submitted`,
              color: "var(--text-primary)",
            },
            {
              label: "Pending Owner Approval",
              value: `${submittedBatches.length}`.padStart(2, "0"),
              sub: submittedBatches.length === 1 ? "Batch" : "Batches",
              subsub: `${submittedBatches[0]?.batchNo ?? "None"} • Discrepancy Review`,
              color: "var(--status-red)",
              alert: submittedBatches.length > 0,
            },
            {
              label: "Reconciled This Month",
              value: `${13 + completedBatches.length}`,
              sub: "Batches",
              subsub: "99.8% Floor-to-System Accuracy",
              color: "var(--accent-teal)",
            },
            {
              label: "Batch Variance (Selected)",
              value: netFloorDelta > 0 ? `+${netFloorDelta}` : `${netFloorDelta}`,
              sub: "Bottles",
              subsub: `Wholesale Impact: LKR ${(Math.abs(netFloorDelta) * 1850).toLocaleString()}.00`,
              color: netFloorDelta === 0 ? "var(--status-green)" : "var(--status-red)",
            },
          ].map((s) => (
            <div key={s.label} className="stat-card" style={{ padding: "14px 16px" }}>
              <div className="stat-card-label">{s.label}</div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 6, marginTop: 4 }}>
                <span style={{ fontSize: 28, fontWeight: 800, color: s.color, lineHeight: 1 }}>{s.value}</span>
                <span style={{ fontSize: 12.5, color: "var(--text-muted)", fontWeight: 500 }}>{s.sub}</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 5, marginTop: 5 }}>
                {s.alert && <span style={{ fontSize: 12, color: "var(--status-red)" }}>⚠</span>}
                <span style={{ fontSize: 10.5, color: s.alert ? "var(--status-red)" : "var(--text-muted)" }}>{s.subsub}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Body ────────────────────────────────────── */}
      <div className="sm-page-split sm-counts-split" style={{ flex: 1, display: "flex", overflow: "hidden" }}>

        {/* ── Left side ─────────────────────────────── */}
        <div className="sm-list-panel" style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden", minWidth: 0 }}>

          {/* Tab bar */}
          <div style={{
            padding: "0 16px", borderBottom: "1px solid var(--border)",
            background: "var(--bg-sidebar)", flexShrink: 0,
            display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, overflowX: "auto",
          }}>
            <div className="tab-bar" style={{ border: "none", flex: 1 }}>
              {tabFilters.map((tab, i) => (
                <button
                  key={tab}
                  className={`tab-item ${activeTab === i ? "tab-active" : ""}`}
                  onClick={() => setActiveTab(i)}
                >
                  {tab}
                </button>
              ))}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
              <span style={{ fontSize: 11, color: "#94a3b8" }}>Sort by:</span>
              <select
                value={sortBy}
                onChange={(event) => setSortBy(event.target.value)}
                style={{
                  fontSize: 11, padding: "3px 8px", borderRadius: 6,
                  background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.16)", color: "#f8fafc",
                }}
              >
                <option style={{ color: "#0f172a" }}>Discrepancy (High-Low)</option>
                <option style={{ color: "#0f172a" }}>Timestamp</option>
              </select>
            </div>
          </div>

          {/* Batch selector pills when multiple batches match tab */}
          {matchingBatches.length > 1 && (
            <div style={{
              padding: "8px 16px 0", background: "var(--bg-sidebar)",
              display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap",
            }}>
              <span style={{ fontSize: 10.5, color: "#94a3b8", fontWeight: 700 }}>Select Batch:</span>
              {matchingBatches.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setSelectedBatchId(b.id)}
                  style={{
                    padding: "3px 9px", borderRadius: 6, fontSize: 11, fontWeight: 700, cursor: "pointer",
                    background: selectedBatch.id === b.id ? "var(--accent-teal)" : "rgba(255,255,255,0.08)",
                    color: "#ffffff",
                    border: `1px solid ${selectedBatch.id === b.id ? "var(--accent-teal)" : "rgba(255,255,255,0.15)"}`,
                  }}
                >
                  {b.batchNo} ({b.status})
                </button>
              ))}
            </div>
          )}

          {/* Batch card */}
          <div style={{ padding: "12px 16px", borderBottom: "1px solid var(--border)", background: "var(--bg-sidebar)", flexShrink: 0 }}>
            <div style={{
              background: "var(--bg-card)", border: "1px solid var(--border-bright)",
              borderRadius: 10, padding: "12px 14px",
              display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap",
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <div style={{
                  width: 36, height: 36, background: "var(--bg-input)",
                  borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
                }}>
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="var(--accent-teal)" strokeWidth="2" strokeLinecap="round">
                    <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 1 4 0H9z"/>
                  </svg>
                </div>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <span style={{ fontSize: 14, fontWeight: 800, color: "var(--text-primary)" }}>Batch {selectedBatch.batchNo}</span>
                    <span style={{
                      background: "#14b8a620", border: "1px solid #14b8a640",
                      color: "var(--accent-teal)", fontSize: 10.5, fontWeight: 700,
                      borderRadius: 6, padding: "2px 7px",
                    }}>{selectedBatch.zone}</span>
                    <span style={{
                      fontSize: 10, fontWeight: 700, padding: "2px 7px", borderRadius: 6,
                      background: isEditable ? "#0d948820" : "#64748b20",
                      color: isEditable ? "var(--accent-teal)" : "var(--text-muted)",
                    }}>
                      {selectedBatch.status}
                    </span>
                  </div>
                  <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 2 }}>
                    Auditor: {selectedBatch.auditor} • {selectedBatch.witness} • {isEditable ? "Shelf Count Entry Open" : `Completed ${selectedBatch.completedAt}`}
                  </div>
                </div>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" className="btn btn-ghost" onClick={exportSheet} style={{ fontSize: 11.5, padding: "5px 10px" }}>
                  ↓ Export Count Sheet
                </button>
                {isEditable && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setShowAddSkuModal(true)}
                    style={{ fontSize: 11.5, padding: "5px 10px" }}
                  >
                    + Add SKU
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Table */}
          <div className="sm-table-scroll" style={{ flex: 1, overflowY: "auto" }}>
            <table className="bossone-table">
              <thead>
                <tr>
                  <th>SKU &amp; Product Details</th>
                  <th>Bay/Bin</th>
                  <th>Pack Ratio</th>
                  <th title="Automatically calculated from GRN receipts, dispatches & returns">System Recorded 🔒</th>
                  <th title="Physical shelf count entered by Stock Manager">Counted Qty</th>
                  <th>Variance (Δ)</th>
                  <th>Discrepancy</th>
                </tr>
              </thead>
              <tbody>
                {displayItems.map((item) => {
                  const lineMeta = getLineStatus(item);
                  const disc = DISC_STYLES[lineMeta.status];
                  const packSize = Number(item.packRatio.split(":").at(-1)) || 1;
                  const countedPk =
                    item.countedQty === null
                      ? "Pending entry"
                      : `${(item.countedQty / packSize).toFixed(item.countedQty % packSize === 0 ? 0 : 1)} Pk`;
                  const varianceText =
                    lineMeta.variance === null
                      ? "—"
                      : lineMeta.variance > 0
                      ? `+${lineMeta.variance}`
                      : `${lineMeta.variance}`;
                  const varianceSub =
                    lineMeta.variance === null
                      ? "Enter shelf count"
                      : lineMeta.variance === 0
                      ? "0 Delta"
                      : `${lineMeta.variance > 0 ? "+" : ""}${lineMeta.variance} Units`;

                  return (
                    <tr key={item.sku}>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
                          <div style={{
                            width: 30, height: 30, borderRadius: 7,
                            background: "var(--bg-input)", border: "1px solid var(--border)",
                            display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
                          }}>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="2" strokeLinecap="round">
                              <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>
                            </svg>
                          </div>
                          <div>
                            <div style={{ fontWeight: 700, fontSize: 12.5, color: "var(--text-primary)" }}>{item.name}</div>
                            <div className="monospace" style={{ color: "var(--text-muted)", marginTop: 1, fontSize: 11 }}>{item.sku}</div>
                          </div>
                        </div>
                      </td>
                      <td style={{ fontWeight: 600, color: "var(--accent-amber)", whiteSpace: "nowrap" }}>{item.bay}</td>
                      <td>
                        <span style={{
                          display: "inline-block", fontSize: 11, fontWeight: 700,
                          padding: "2px 7px", borderRadius: 5, background: "var(--bg-input)", border: "1px solid var(--border)",
                        }}>{item.packRatio}</span>
                      </td>
                      <td>
                        <div style={{ fontWeight: 700, color: "var(--text-primary)" }}>{item.systemQty}</div>
                        <div style={{ fontSize: 10.5, color: "var(--text-muted)" }}>{item.systemPk}</div>
                      </td>
                      <td>
                        {isEditable ? (
                          <input
                            aria-label={`Counted quantity for ${item.sku}`}
                            type="number"
                            min={0}
                            placeholder="Enter qty"
                            value={item.countedQty === null ? "" : item.countedQty}
                            onChange={(event) => handleUpdateCountedQty(item.sku, event.target.value)}
                            style={{
                              width: 92, fontWeight: 700, color: "var(--text-primary)",
                              border: "1px solid var(--accent-teal)", borderRadius: 5,
                              padding: "4px 7px", background: "var(--bg-input)",
                            }}
                          />
                        ) : (
                          <div style={{ fontWeight: 800, fontSize: 13.5, color: "var(--text-primary)" }}>
                            {item.countedQty ?? "—"}
                          </div>
                        )}
                        <div style={{ fontSize: 10.5, color: "var(--text-muted)", marginTop: 2 }}>{countedPk}</div>
                      </td>
                      <td>
                        <div style={{
                          fontWeight: 800,
                          color:
                            lineMeta.variance === null
                              ? "var(--text-muted)"
                              : lineMeta.variance < 0
                              ? "var(--status-red)"
                              : lineMeta.variance > 0
                              ? "var(--status-yellow)"
                              : "var(--status-green)",
                        }}>
                          {varianceText}
                        </div>
                        <div style={{ fontSize: 10.5, color: "var(--text-muted)" }}>{varianceSub}</div>
                      </td>
                      <td>
                        <span style={{
                          display: "inline-block", background: disc.bg, color: disc.color,
                          borderRadius: 6, padding: "3px 8px",
                          fontSize: 11, fontWeight: 700, whiteSpace: "nowrap",
                        }}>{disc.label}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Footer */}
          <div className="sm-count-actions" style={{
            padding: "10px 16px", borderTop: "1px solid var(--border)",
            display: "flex", justifyContent: "space-between", alignItems: "center",
            flexShrink: 0, background: "var(--bg-sidebar)",
          }}>
            <span style={{ fontSize: 11.5, color: "#cbd5e1" }}>
              {totalLines} SKUs • System Snapshot: {systemTotal.toLocaleString()} Units • Counted Total: {countedTotal.toLocaleString()} Units
              {pendingLines > 0 ? ` (${pendingLines} awaiting count)` : ""}
            </span>
            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" className="btn btn-ghost" onClick={saveDraft} style={{ padding: "6px 12px", fontSize: 12 }}>
                Save Draft Progress
              </button>
              {isEditable && (
                <button
                  type="button"
                  className="btn btn-teal"
                  onClick={() => setShowSubmitModal(true)}
                  style={{ padding: "6px 14px", fontSize: 12 }}
                >
                  ⬆ Submit Batch for Approval
                </button>
              )}
            </div>
          </div>
        </div>

        {/* ── Right: Reconciliation Docket ──────────── */}
        <div className="split-panel sm-side-panel" style={{ display: "flex", flexDirection: "column" }}>
          {/* Docket header */}
          <div style={{ padding: "14px 16px", borderBottom: "1px solid var(--border)", flexShrink: 0 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", letterSpacing: "0.1em" }}>RECONCILIATION DOCKET</div>
              <span style={{
                display: "flex", alignItems: "center", gap: 4,
                background: isEditable ? "#0d948820" : "#7f1d1d20",
                border: `1px solid ${isEditable ? "#0d948840" : "#ef444430"}`,
                borderRadius: 6, padding: "2px 8px",
                fontSize: 10, fontWeight: 700,
                color: isEditable ? "var(--accent-teal)" : "var(--status-red)",
              }}>
                {isEditable ? "✎ Active Entry" : "🔒 Locked for Edit"}
              </span>
            </div>
            <div style={{ fontSize: 15, fontWeight: 800, color: "var(--accent-teal)" }}>{selectedBatch.docket.id}</div>
            <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 3 }}>• {selectedBatch.docket.status}</div>
          </div>

          <div style={{ flex: 1, overflowY: "auto", padding: "14px 16px" }}>
            {/* Discrepancy Breakdown */}
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", letterSpacing: "0.1em", marginBottom: 8 }}>DISCREPANCY BREAKDOWN</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <div style={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 7, padding: "8px 10px" }}>
                  <div style={{ fontSize: 10, color: "var(--text-muted)", marginBottom: 3 }}>Matched Line Ratio</div>
                  <div style={{ fontSize: 15, fontWeight: 800, color: "var(--status-green)" }}>
                    {matchedLines} / {totalLines}
                    <span style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 500, marginLeft: 4 }}>
                      ({totalLines > 0 ? Math.round((matchedLines / totalLines) * 100) : 0}%)
                    </span>
                  </div>
                </div>
                <div style={{ background: "var(--bg-card)", border: "1px solid #ef444430", borderRadius: 7, padding: "8px 10px" }}>
                  <div style={{ fontSize: 10, color: "var(--text-muted)", marginBottom: 3 }}>Net Floor Delta</div>
                  <div style={{ fontSize: 15, fontWeight: 800, color: netFloorDelta === 0 ? "var(--status-green)" : "var(--status-red)" }}>
                    {netFloorDelta > 0 ? `+${netFloorDelta}` : netFloorDelta} Btls
                  </div>
                </div>
              </div>
            </div>

            <hr className="divider" style={{ margin: "12px 0" }} />

            {/* Variance Ledger */}
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", letterSpacing: "0.1em", marginBottom: 8 }}>VARIANCE LEDGER</div>
              {varianceItems.length === 0 ? (
                <div style={{
                  background: "var(--bg-card)", border: "1px solid var(--border)",
                  borderRadius: 7, padding: "9px 10px", fontSize: 11.5, color: "var(--text-muted)",
                }}>
                  {pendingLines > 0 ? "Enter physical shelf counts to detect any discrepancies." : "✓ Zero variances detected across all lines."}
                </div>
              ) : (
                varianceItems.map((v) => {
                  const delta = getLineStatus(v).variance ?? 0;
                  const color = delta < 0 ? "var(--status-red)" : "var(--status-yellow)";
                  return (
                    <div key={v.sku} style={{
                      display: "flex", alignItems: "center", justifyContent: "space-between",
                      background: "var(--bg-card)", border: "1px solid var(--border)",
                      borderRadius: 7, padding: "8px 10px", marginBottom: 6,
                    }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                        <div style={{ width: 9, height: 9, borderRadius: "50%", background: color, flexShrink: 0 }} />
                        <span style={{ fontSize: 12, color: "var(--text-primary)", fontWeight: 500 }}>{v.name}</span>
                      </div>
                      <span style={{ fontSize: 12, fontWeight: 700, color }}>
                        {delta > 0 ? `+${delta}` : delta} Btls
                      </span>
                    </div>
                  );
                })
              )}
            </div>

            <hr className="divider" style={{ margin: "12px 0" }} />

            {/* Physical Evidence */}
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", letterSpacing: "0.1em", marginBottom: 8 }}>PHYSICAL EVIDENCE &amp; PROOF</div>
              <div style={{
                background: "var(--bg-card)", border: "1px solid var(--border)",
                borderRadius: 7, padding: "8px 10px",
                display: "flex", alignItems: "center", gap: 9,
              }}>
                <div style={{
                  width: 36, height: 36, background: "var(--bg-input)",
                  borderRadius: 7, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
                }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--accent-teal)" strokeWidth="2" strokeLinecap="round">
                    <rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>
                  </svg>
                </div>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 600, color: "var(--accent-teal)" }}>{selectedBatch.docket.evidence}</div>
                  <div style={{ fontSize: 10.5, color: "var(--text-muted)", marginTop: 1 }}>{selectedBatch.docket.evidenceTime}</div>
                  <button
                    type="button"
                    onClick={() => setShowEvidenceModal(true)}
                    style={{ fontSize: 10.5, color: "var(--status-blue)", marginTop: 2, cursor: "pointer", background: "transparent", border: 0, padding: 0 }}
                  >
                    ⊕ View Evidence Details
                  </button>
                </div>
              </div>
            </div>

            <hr className="divider" style={{ margin: "12px 0" }} />

            {/* Attestation */}
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", letterSpacing: "0.1em", marginBottom: 8 }}>MANAGER ATTESTATION NOTE</div>
              <div style={{
                background: "var(--bg-card)", border: "1px solid var(--border)",
                borderRadius: 7, padding: "10px 12px",
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 6 }}>
                  <span style={{ fontSize: 11, color: "var(--accent-amber)" }}>✎</span>
                  <span style={{ fontSize: 11, fontWeight: 700, color: "var(--text-secondary)" }}>{selectedBatch.auditor}</span>
                </div>
                <p style={{ fontSize: 11.5, color: "var(--text-secondary)", lineHeight: 1.6, fontStyle: "italic" }}>
                  {selectedBatch.docket.attestation}
                </p>
              </div>
            </div>

            {/* Dual witness & zone */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
              {[
                { label: "Floor Scanner Link", value: selectedBatch.docket.scanner, sub: "Terminal Active #03", icon: "M3 3l3 3-3 3M9 6h12M3 15l3 3-3 3M9 18h12" },
                { label: "Physical Zone", value: selectedBatch.zoneShort, sub: "WH01 Colombo DC", icon: "M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z" },
                { label: "Dual Witness", value: selectedBatch.witness.replace(" (Witness)", ""), sub: selectedBatch.witnessBadge, icon: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z" },
              ].map((item) => (
                <div key={item.label} style={{
                  background: "var(--bg-card)", border: "1px solid var(--border)",
                  borderRadius: 7, padding: "8px 10px", textAlign: "center",
                }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--accent-teal)" strokeWidth="2" strokeLinecap="round" style={{ margin: "0 auto 5px" }}>
                    <path d={item.icon}/>
                  </svg>
                  <div style={{ fontSize: 9.5, color: "var(--text-muted)", fontWeight: 700, marginBottom: 3 }}>{item.label}</div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-primary)" }}>{item.value}</div>
                  <div style={{ fontSize: 10, color: "var(--text-muted)" }}>{item.sub}</div>
                </div>
              ))}
            </div>

            {/* Protocol badge */}
            <div style={{
              marginTop: 14, background: "#1e3a5f20", border: "1px solid #60a5fa30",
              borderRadius: 7, padding: "8px 12px",
              display: "flex", alignItems: "center", gap: 7,
            }}>
              <span style={{ fontSize: 13 }}>⚡</span>
              <div>
                <div style={{ fontSize: 10.5, fontWeight: 700, color: "var(--status-blue)" }}>Strict Protocol Rule</div>
                <div style={{ fontSize: 10, color: "var(--text-muted)" }}>System balance stays locked until Main Owner reviews discrepancies</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── Start New Count Batch Modal ─────────────── */}
      {showNewBatchModal && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: "fixed", inset: 0, zIndex: 50,
            background: "rgba(9, 13, 20, 0.72)",
            display: "flex", alignItems: "center", justifyContent: "center", padding: 16,
          }}
          onClick={() => setShowNewBatchModal(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateBatch}
            style={{
              width: "100%", maxWidth: 540, maxHeight: "90vh", overflowY: "auto",
              background: "var(--bg-card)", border: "1px solid var(--border)",
              borderRadius: 12, padding: 20, boxShadow: "var(--shadow-panel)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <h2 style={{ fontSize: 16, fontWeight: 800, color: "var(--text-primary)" }}>Start New Physical Count Batch</h2>
              <button type="button" onClick={() => setShowNewBatchModal(false)} className="btn btn-ghost" style={{ padding: "3px 8px" }}>✕</button>
            </div>
            <p style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 14 }}>
              Choose the warehouse zone, assign a Lead Auditor &amp; Witness, and snapshot current WMS system quantities before counting shelves.
            </p>

            <div style={{ marginBottom: 10 }}>
              <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: "var(--text-muted)", marginBottom: 4 }}>1. Select Count Scope (Zone / Rack)</label>
              <select
                value={scopeIdx}
                onChange={(e) => handleScopeChange(Number(e.target.value))}
                className="input-base"
                style={{ width: "100%", padding: "7px 10px", fontSize: 12.5 }}
              >
                {SCOPE_PRESETS.map((p, idx) => (
                  <option key={p.label} value={idx}>{p.label}</option>
                ))}
              </select>
            </div>

            <div style={{ marginBottom: 10 }}>
              <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: "var(--text-muted)", marginBottom: 4 }}>Custom Rack / Bay Label (Optional)</label>
              <input
                value={customZone}
                onChange={(e) => setCustomZone(e.target.value)}
                className="input-base"
                style={{ width: "100%", padding: "7px 10px", fontSize: 12 }}
                placeholder="e.g., Rack A-04 to A-08 High-Value Shelf"
              />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 12 }}>
              <div>
                <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: "var(--text-muted)", marginBottom: 4 }}>2. Lead Auditor (Counting)</label>
                <select
                  value={leadAuditor}
                  onChange={(e) => setLeadAuditor(e.target.value)}
                  className="input-base"
                  style={{ width: "100%", padding: "7px 10px", fontSize: 12 }}
                >
                  <option>Rajan P. (Lead)</option>
                  <option>S. Muthu (Lead)</option>
                  <option>Dilshan T. (Auditor)</option>
                </select>
              </div>
              <div>
                <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: "var(--text-muted)", marginBottom: 4 }}>Dual-Checker Witness</label>
                <select
                  value={witnessPerson}
                  onChange={(e) => setWitnessPerson(e.target.value)}
                  className="input-base"
                  style={{ width: "100%", padding: "7px 10px", fontSize: 12 }}
                >
                  <option>Kusal M. (Witness)</option>
                  <option>A. Kumara (Witness)</option>
                  <option>Rajan P. (Witness)</option>
                </select>
              </div>
            </div>

            <div style={{ marginBottom: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <label style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)" }}>
                  3. SKUs to Snapshot ({selectedSkus.length} selected — System Qty auto-locked)
                </label>
              </div>
              <div style={{
                border: "1px solid var(--border)", borderRadius: 8, maxHeight: 180, overflowY: "auto",
                background: "var(--bg-input)", padding: 6,
              }}>
                {WAREHOUSE_CATALOG_SNAPSHOT.map((skuItem) => {
                  const checked = selectedSkus.includes(skuItem.sku);
                  return (
                    <label
                      key={skuItem.sku}
                      style={{
                        display: "flex", alignItems: "center", justifyContent: "space-between",
                        padding: "6px 8px", borderRadius: 6, cursor: "pointer",
                        background: checked ? "rgba(13, 148, 136, 0.1)" : "transparent",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSnapshotSku(skuItem.sku)}
                        />
                        <div>
                          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-primary)" }}>{skuItem.name}</div>
                          <div style={{ fontSize: 10.5, color: "var(--text-muted)" }}>
                            <span className="monospace">{skuItem.sku}</span> • {skuItem.bay}
                          </div>
                        </div>
                      </div>
                      <span style={{ fontSize: 11.5, fontWeight: 800, color: "var(--accent-teal)" }}>
                        Sys: {skuItem.systemQty}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button type="button" onClick={() => setShowNewBatchModal(false)} className="btn btn-ghost" style={{ padding: "7px 14px" }}>
                Cancel
              </button>
              <button
                type="submit"
                disabled={selectedSkus.length === 0}
                className="btn btn-teal"
                style={{ padding: "7px 14px", opacity: selectedSkus.length === 0 ? 0.5 : 1 }}
              >
                Create Batch &amp; Snapshot System Qty →
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ── Add SKU Modal ───────────────────────────── */}
      {showAddSkuModal && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: "fixed", inset: 0, zIndex: 50,
            background: "rgba(9, 13, 20, 0.72)",
            display: "flex", alignItems: "center", justifyContent: "center", padding: 16,
          }}
          onClick={() => setShowAddSkuModal(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleAddSkuToBatch}
            style={{
              width: "100%", maxWidth: 420,
              background: "var(--bg-card)", border: "1px solid var(--border)",
              borderRadius: 12, padding: 18, boxShadow: "var(--shadow-panel)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <h2 style={{ fontSize: 15, fontWeight: 800, color: "var(--text-primary)" }}>Add SKU to {selectedBatch.batchNo}</h2>
              <button type="button" onClick={() => setShowAddSkuModal(false)} className="btn btn-ghost" style={{ padding: "2px 8px" }}>✕</button>
            </div>
            <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: "var(--text-muted)", marginBottom: 6 }}>
              Select Warehouse SKU (System qty snapshotted automatically)
            </label>
            <select
              value={addSkuCode}
              onChange={(e) => setAddSkuCode(e.target.value)}
              className="input-base"
              style={{ width: "100%", padding: "8px 10px", fontSize: 12, marginBottom: 14 }}
            >
              {WAREHOUSE_CATALOG_SNAPSHOT.map((c) => (
                <option key={c.sku} value={c.sku}>
                  {c.sku} — {c.name} (Sys: {c.systemQty})
                </option>
              ))}
            </select>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button type="button" onClick={() => setShowAddSkuModal(false)} className="btn btn-ghost" style={{ padding: "6px 12px" }}>Cancel</button>
              <button type="submit" className="btn btn-teal" style={{ padding: "6px 12px" }}>+ Add &amp; Snapshot</button>
            </div>
          </form>
        </div>
      )}

      {/* ── Submit Batch Modal ──────────────────────── */}
      {showSubmitModal && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: "fixed", inset: 0, zIndex: 50,
            background: "rgba(9, 13, 20, 0.72)",
            display: "flex", alignItems: "center", justifyContent: "center", padding: 16,
          }}
          onClick={() => setShowSubmitModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%", maxWidth: 420,
              background: "var(--bg-card)", border: "1px solid var(--border)",
              borderRadius: 12, padding: 18, boxShadow: "var(--shadow-panel)",
            }}
          >
            <h2 style={{ fontSize: 15, fontWeight: 800, color: "var(--text-primary)", marginBottom: 8 }}>
              Submit {selectedBatch.batchNo} for Owner Approval?
            </h2>
            <p style={{ fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.5, marginBottom: 14 }}>
              This locks physical count entries ({matchedLines}/{totalLines} matched, net delta {netFloorDelta} units) and moves the batch to{" "}
              <strong>Submitted for Approval</strong> for Main Owner review.
            </p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button type="button" onClick={() => setShowSubmitModal(false)} className="btn btn-ghost" style={{ padding: "6px 12px" }}>Cancel</button>
              <button type="button" onClick={handleConfirmSubmission} className="btn btn-teal" style={{ padding: "6px 14px" }}>
                Confirm &amp; Submit Batch →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Evidence Detail Modal ───────────────────── */}
      {showEvidenceModal && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: "fixed", inset: 0, zIndex: 50,
            background: "rgba(9, 13, 20, 0.72)",
            display: "flex", alignItems: "center", justifyContent: "center", padding: 16,
          }}
          onClick={() => setShowEvidenceModal(false)}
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
              <span style={{ fontSize: 14, fontWeight: 800, color: "var(--text-primary)" }}>📷 {selectedBatch.docket.evidence}</span>
              <button type="button" onClick={() => setShowEvidenceModal(false)} className="btn btn-ghost" style={{ padding: "2px 8px" }}>✕</button>
            </div>
            <div style={{
              height: 150, borderRadius: 8, background: "var(--bg-input)", border: "1px dashed var(--accent-teal)",
              display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 5, marginBottom: 10,
            }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: "var(--accent-teal)" }}>DOCK AUDIT PHOTOGRAPH • {selectedBatch.batchNo}</span>
              <span style={{ fontSize: 11, color: "var(--text-muted)" }}>{selectedBatch.docket.evidenceTime}</span>
            </div>
            <p style={{ fontSize: 11.5, color: "var(--text-secondary)", lineHeight: 1.5 }}>{selectedBatch.docket.attestation}</p>
          </div>
        </div>
      )}
    </div>
  );
}
