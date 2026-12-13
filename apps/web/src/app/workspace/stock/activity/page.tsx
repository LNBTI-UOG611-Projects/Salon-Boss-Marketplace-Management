"use client";

import { useState } from "react";

/* ─── Mock data ───────────────────────────────────────── */
type ActivityType =
  | "Stock Decreased"
  | "Stock Increased"
  | "Collection Shortage"
  | "Return Classified"
  | "Products Collected"
  | "Prep Completed";

interface ActivityEntry {
  id: string;
  timestamp: string;
  date: string;
  staffCode: string;
  staffName: string;
  staffInitials: string;
  activityType: ActivityType;
  productName: string;
  sku: string;
  orderRef: string;
  delta: string;
  deltaSign: "pos" | "neg";
  category: string;
  bay: string;
  priorBalance: number;
  postBalance: number;
}

const MOCK_ENTRIES: ActivityEntry[] = [
  {
    id: "ACT-2024-9412",
    timestamp: "11:20 AM", date: "24 Oct 2024", staffCode: "BOS-104",
    staffName: "Rajan P.", staffInitials: "RP",
    activityType: "Stock Decreased",
    productName: "Argan Moisture Hair Oil", sku: "ARG-OIL-100",
    orderRef: "#ORD-2024-8842", delta: "-38 Bot", deltaSign: "neg",
    category: "DISPATCH", bay: "Dock 02 · Station P-03 (WH01)",
    priorBalance: 276, postBalance: 240,
  },
  {
    id: "ACT-2024-9411",
    timestamp: "10:45 AM", date: "24 Oct 2024", staffCode: "BOS-112",
    staffName: "Kusal M.", staffInitials: "KM",
    activityType: "Stock Increased",
    productName: "Keratin Smooth Serum", sku: "KRT-SER-250",
    orderRef: "#GRN-2024-0842", delta: "+1,440 Bot", deltaSign: "pos",
    category: "RECEIPT", bay: "Bay A-06 · Rack 2",
    priorBalance: 0, postBalance: 1440,
  },
  {
    id: "ACT-2024-9410",
    timestamp: "10:15 AM", date: "24 Oct 2024", staffCode: "BOS-104",
    staffName: "Rajan P.", staffInitials: "RP",
    activityType: "Collection Shortage",
    productName: "Argan Moisture Hair Oil", sku: "ARG-OIL-100",
    orderRef: "#Slip-RS-402", delta: "-12 Bot", deltaSign: "neg",
    category: "EXCEPTION", bay: "Bay A-04 · Primary Pick Face",
    priorBalance: 288, postBalance: 276,
  },
  {
    id: "ACT-2024-9409",
    timestamp: "09:30 AM", date: "24 Oct 2024", staffCode: "BOS-108",
    staffName: "Dilshan T.", staffInitials: "DT",
    activityType: "Return Classified",
    productName: "Intensive Scalp Treatment", sku: "TRT-AMP-50",
    orderRef: "#RMA-2024-119", delta: "+24 Bot", deltaSign: "pos",
    category: "RETURN", bay: "Bay B-02 · Returns Dock",
    priorBalance: 96, postBalance: 120,
  },
  {
    id: "ACT-2024-9408",
    timestamp: "09:10 AM", date: "24 Oct 2024", staffCode: "BOS-104",
    staffName: "Rajan P.", staffInitials: "RP",
    activityType: "Products Collected",
    productName: "Nirvana Wellness Bulk", sku: "NRV-BULK-01",
    orderRef: "#ORD-2024-8841", delta: "+320 Bot", deltaSign: "pos",
    category: "COLLECTION", bay: "Bay C-01 · Supplier Gate",
    priorBalance: 0, postBalance: 320,
  },
  {
    id: "ACT-2024-9407",
    timestamp: "08:45 AM", date: "24 Oct 2024", staffCode: "BOS-108",
    staffName: "Dilshan T.", staffInitials: "DT",
    activityType: "Prep Completed",
    productName: "Crown Salon Chain", sku: "CRN-SAL-100",
    orderRef: "#ORD-2024-8840", delta: "216 Bot", deltaSign: "pos",
    category: "DISPATCH", bay: "Dock 01 · Wave 4 (Evening Route)",
    priorBalance: 216, postBalance: 0,
  },
];

const PILL_STYLES: Record<ActivityType, { bg: string; color: string; border: string; dot: string }> = {
  "Stock Decreased":    { bg: "#7f1d1d20", color: "#f87171", border: "#f8717130", dot: "#ef4444" },
  "Stock Increased":    { bg: "#064e3b20", color: "#34d399", border: "#34d39930", dot: "#10b981" },
  "Collection Shortage":{ bg: "#7c2d1220", color: "#fb923c", border: "#fb923c30", dot: "#f97316" },
  "Return Classified":  { bg: "#1e3a5f20", color: "#60a5fa", border: "#60a5fa30", dot: "#3b82f6" },
  "Products Collected": { bg: "#3b076420", color: "#c084fc", border: "#c084fc30", dot: "#a855f7" },
  "Prep Completed":     { bg: "#14532d20", color: "#4ade80", border: "#4ade8030", dot: "#22c55e" },
};

const STAFF_COLORS = ["#2563eb", "#7c3aed", "#db2777", "#0891b2", "#059669", "#d97706"];
const getStaffColor = (code: string) => STAFF_COLORS[parseInt(code.replace(/\D/g, "")) % STAFF_COLORS.length];

function ActivityPill({ type }: { type: ActivityType }) {
  const s = PILL_STYLES[type];
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", gap: 5,
      background: s.bg, color: s.color, border: `1px solid ${s.border}`,
      borderRadius: 999, padding: "3px 9px",
      fontSize: 11, fontWeight: 600, whiteSpace: "nowrap",
    }}>
      <span style={{ width: 6, height: 6, borderRadius: "50%", background: s.dot, flexShrink: 0 }} />
      {type}
    </span>
  );
}

export default function StockActivityPage() {
  const [search, setSearch] = useState("");
  const [selectedEntry, setSelectedEntry] = useState<ActivityEntry>(MOCK_ENTRIES[0]);
  const [staffFilter, setStaffFilter] = useState("All Operators");
  const [activityFilter, setActivityFilter] = useState("All Types");

  const filtered = MOCK_ENTRIES.filter(
    (e) =>
      !search ||
      e.productName.toLowerCase().includes(search.toLowerCase()) ||
      e.sku.toLowerCase().includes(search.toLowerCase()) ||
      e.orderRef.toLowerCase().includes(search.toLowerCase())
  ).filter((entry) => (staffFilter === "All Operators" || entry.staffName === staffFilter)
    && (activityFilter === "All Types" || entry.activityType === activityFilter)
  );

  const exportAuditCsv = () => {
    const rows = [["Date", "Time", "Staff", "Activity", "SKU", "Reference", "Delta", "Location"], ...filtered.map((entry) => [entry.date, entry.timestamp, entry.staffName, entry.activityType, entry.sku, entry.orderRef, entry.delta, entry.bay])];
    const csv = rows.map((row) => row.map((value) => `"${value.replaceAll('"', '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); const anchor = document.createElement("a"); anchor.href = url; anchor.download = "stock-activity-audit.csv"; anchor.click(); URL.revokeObjectURL(url);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", background: "var(--bg-base)" }}>

      {/* ── Page Header ─────────────────────────────── */}
      <div style={{
        padding: "14px 20px 12px",
        borderBottom: "1px solid var(--border)",
        background: "var(--bg-surface)",
        flexShrink: 0,
      }}>
        {/* Breadcrumb */}
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
          <span style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 600, letterSpacing: "0.05em" }}>LEDGER OPERATIONS</span>
          <span style={{ color: "var(--border-bright)" }}>›</span>
          <span style={{ display: "flex", alignItems: "center", gap: 5 }}>
            <span className="live-dot" />
            <span style={{ fontSize: 11, color: "var(--accent-teal)", fontWeight: 600 }}>Live Event Stream · Today, 11:45 AM</span>
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.02em", marginBottom: 2 }}>
              Stock Activity History
            </h1>
            <p style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
              Review immutable transactional telemetry and chain-of-custody logs across warehouse bays.
            </p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{
              display: "flex", alignItems: "center", gap: 7,
              background: "var(--bg-card)", border: "1px solid var(--border-bright)",
              borderRadius: 8, padding: "6px 12px",
            }}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--accent-teal)" strokeWidth="2.5" strokeLinecap="round">
                <path d="M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zm0-6V8m-4 4h8"/>
              </svg>
              <span style={{ fontSize: 11.5, fontWeight: 600, color: "var(--text-secondary)" }}>Immutable Audit Ledger</span>
              <span style={{ fontSize: 10, color: "var(--accent-teal)", background: "#14b8a615", padding: "1px 6px", borderRadius: 4, fontWeight: 700 }}>
                ISO 9001:2015 WMS Verified
              </span>
            </div>
            <button className="btn btn-teal" onClick={exportAuditCsv}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>
              </svg>
              Export CSV Audit
            </button>
          </div>
        </div>

        {/* ── Stat tiles ───────────────────────────── */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 12, marginTop: 14 }}>
          {[
            { label: "Total Logged Telemetry", value: `${MOCK_ENTRIES.length}`, sub: "Demo activities", subsub: "● Sample audit entries for interface demonstration", color: "var(--text-primary)" },
            { label: "Stock Reconciliation", value: "18", sub: "Adjustments", subsub: "⇄ Inbound GRN, Quarantine transfers, QC …", color: "var(--accent-amber)" },
            { label: "Fulfillment Events", value: "124", sub: "Order Tasks", subsub: "⬡ Picking runs, shortage slips (#RS-402), …", color: "var(--accent-teal)" },
          ].map((s) => (
            <div key={s.label} className="stat-card" style={{ padding: "14px 16px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <div>
                  <div className="stat-card-label">{s.label}</div>
                  <div style={{ display: "flex", alignItems: "baseline", gap: 6, marginTop: 4 }}>
                    <span style={{ fontSize: 32, fontWeight: 800, color: s.color, lineHeight: 1 }}>{s.value}</span>
                    <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text-muted)" }}>{s.sub}</span>
                  </div>
                </div>
                <div style={{ width: 36, height: 36, background: "var(--bg-input)", borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={s.color} strokeWidth="2" strokeLinecap="round">
                    <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 1 4 0H9zM9 12h6M9 16h4"/>
                  </svg>
                </div>
              </div>
              <div style={{ fontSize: 10.5, color: "var(--text-muted)", marginTop: 6 }}>{s.subsub}</div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Body (table + panel) ─────────────────────── */}
      <div style={{ flex: 1, display: "flex", overflow: "hidden" }}>

        {/* ── Left: Table area ──────────────────────── */}
        <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden", minWidth: 0 }}>

          {/* Filter bar */}
          <div style={{
            display: "flex", alignItems: "center", gap: 8,
            padding: "10px 16px",
            borderBottom: "1px solid var(--border)",
            background: "var(--bg-sidebar)",
            flexShrink: 0,
          }}>
            <div style={{
              display: "flex", alignItems: "center", gap: 7,
              background: "var(--bg-input)", border: "1px solid var(--border-bright)",
              borderRadius: 7, padding: "0 10px", flex: "0 0 190px",
            }}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="2.5" strokeLinecap="round">
                <circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/>
              </svg>
              <input
                value={search} onChange={(e) => setSearch(e.target.value)}
                placeholder="ARG-OIL-100"
                style={{ background: "transparent", border: "none", outline: "none", fontSize: 12.5, color: "var(--text-primary)", flex: 1, padding: "5px 0" }}
              />
              <span style={{ fontSize: 9.5, fontWeight: 700, color: "var(--text-muted)", background: "var(--border)", borderRadius: 3, padding: "1px 4px" }}>
                ESC TO CLEAR
              </span>
            </div>

            {[
              { label: "Date: Today (Shift A)", icon: "M3 4h18M3 8h18M3 12h12" },
              { label: "Staff: All Operators (3 Active)", icon: "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 7a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm14 2v6m-3-3h6" },
              { label: "Activity: All Types (6)", icon: "M4 6h16M4 12h16M4 18h16" },
            ].map((f) => (
              <button key={f.label} className="btn btn-ghost" onClick={() => {
                if (f.label.startsWith("Staff:")) { const value = window.prompt(`Staff filter: ${["All Operators", ...Array.from(new Set(MOCK_ENTRIES.map((entry) => entry.staffName)))].join(", ")}`, staffFilter); if (value && (["All Operators", ...MOCK_ENTRIES.map((entry) => entry.staffName)].includes(value))) setStaffFilter(value); }
                else if (f.label.startsWith("Activity:")) { const value = window.prompt(`Activity filter: ${["All Types", ...Object.keys(PILL_STYLES)].join(", ")}`, activityFilter); if (value && (["All Types", ...Object.keys(PILL_STYLES)].includes(value))) setActivityFilter(value); }
                else window.alert("The current mock audit entries are all dated Oct 24, 2024, Shift A.");
              }} style={{ fontSize: 11.5, padding: "5px 10px" }}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                  <path d={f.icon}/>
                </svg>
                {f.label}
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M6 9l6 6 6-6"/>
                </svg>
              </button>
            ))}

            <button className="btn btn-ghost" onClick={() => { setSearch(""); setStaffFilter("All Operators"); setActivityFilter("All Types"); }} style={{ fontSize: 11.5, padding: "5px 10px", marginLeft: "auto" }}>
              ↺ Reset
            </button>
          </div>

          {/* Table header */}
          <div style={{
            padding: "8px 16px 4px",
            borderBottom: "1px solid var(--border)",
            display: "flex", justifyContent: "space-between", alignItems: "center",
            background: "var(--bg-sidebar)", flexShrink: 0,
          }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>
              Warehouse Transaction Ledger{" "}
              <span style={{ color: "var(--text-muted)", fontWeight: 500, fontSize: 12 }}>{filtered.length} Sample Entries</span>
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span className="live-dot" style={{ background: "var(--accent-teal)" }} />
              <span style={{ fontSize: 11, color: "var(--accent-teal)" }}>Real-Time Sync: Port WH01-DB</span>
            </div>
          </div>

          {/* Table */}
          <div style={{ flex: 1, overflowY: "auto" }}>
            <table className="bossone-table">
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Staff Operator</th>
                  <th>Activity Classification</th>
                  <th>Product SKU / Ref ID</th>
                  <th style={{ textAlign: "right" }}>Delta Balance</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((entry) => (
                  <tr
                    key={entry.id}
                    className={selectedEntry?.id === entry.id ? "row-active" : ""}
                    onClick={() => setSelectedEntry(entry)}
                  >
                    <td>
                      <div style={{ fontWeight: 700, color: "var(--text-primary)", fontSize: 13 }}>{entry.timestamp}</div>
                      <div style={{ fontSize: 10.5, color: "var(--text-muted)" }}>{entry.date}</div>
                    </td>
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                        <div style={{
                          width: 26, height: 26, borderRadius: 99,
                          background: getStaffColor(entry.staffCode),
                          display: "flex", alignItems: "center", justifyContent: "center",
                          fontSize: 10, fontWeight: 800, color: "#fff", flexShrink: 0,
                        }}>{entry.staffInitials}</div>
                        <div>
                          <div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-primary)" }}>{entry.staffName}</div>
                          <div style={{ fontSize: 10.5, color: "var(--text-muted)" }}>{entry.staffCode}</div>
                        </div>
                      </div>
                    </td>
                    <td><ActivityPill type={entry.activityType} /></td>
                    <td>
                      <div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-primary)" }}>{entry.productName}</div>
                      <div style={{ display: "flex", gap: 6, marginTop: 2 }}>
                        <span className="monospace" style={{ color: "var(--text-muted)", fontSize: 11 }}>{entry.sku}</span>
                        <span style={{ color: "var(--border-bright)" }}>·</span>
                        <span style={{ fontSize: 11, color: "var(--status-blue)" }}>{entry.orderRef}</span>
                      </div>
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <span style={{
                        fontSize: 13, fontWeight: 800,
                        color: entry.deltaSign === "neg" ? "var(--status-red)" : "var(--status-green)",
                      }}>{entry.delta}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div style={{
            padding: "8px 16px", borderTop: "1px solid var(--border)",
            display: "flex", justifyContent: "space-between", alignItems: "center",
            flexShrink: 0, background: "var(--bg-sidebar)",
          }}>
            <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>Showing {filtered.length} of {MOCK_ENTRIES.length} demo activity records</span>
            <span style={{ fontSize: 10.5, color: "var(--text-muted)" }}>Verified Barcode Gateway: 8f92a4c28…c014</span>
          </div>
        </div>

        {/* ── Right: Inspection Panel ────────────────── */}
        {selectedEntry && (
          <div className="split-panel" style={{ display: "flex", flexDirection: "column" }}>
            {/* Panel header */}
            <div style={{ padding: "14px 16px", borderBottom: "1px solid var(--border)", flexShrink: 0 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
                <div>
                  <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", letterSpacing: "0.1em", marginBottom: 3 }}>LEDGER INSPECTION</div>
                  <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                    <span style={{
                      background: "var(--accent-teal)", color: "#fff",
                      fontSize: 12, fontWeight: 800, padding: "3px 9px", borderRadius: 6,
                    }}>#{selectedEntry.id.split("-").slice(-1)[0]}</span>
                    <span style={{
                      display: "flex", alignItems: "center", gap: 4,
                      background: "#064e3b30", border: "1px solid #10b98130",
                      borderRadius: 6, padding: "3px 8px",
                      fontSize: 10, fontWeight: 700, color: "var(--status-green)",
                    }}>
                      🔒 Verified &amp; Locked
                    </span>
                  </div>
                </div>
              </div>
              <div style={{ fontSize: 10, color: "var(--text-muted)" }}>Read-Only Immutable Audit Trail</div>
            </div>

            <div style={{ flex: 1, overflowY: "auto", padding: "14px 16px" }}>
              {/* Activity type */}
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
                <div style={{ fontSize: 15, fontWeight: 800, color: "var(--text-primary)" }}>{selectedEntry.activityType}</div>
                <span style={{
                  background: "var(--status-blue-bg)", color: "var(--status-blue)",
                  border: "1px solid #60a5fa30", borderRadius: 6, padding: "2px 8px",
                  fontSize: 10, fontWeight: 700,
                }}>{selectedEntry.category}</span>
              </div>

              {/* Info rows */}
              {[
                { label: "Responsible Staff", value: `${selectedEntry.staffName} (EMP#${selectedEntry.staffCode})` },
                { label: "Staff Role", value: "Senior Stock Manager" },
                { label: "Precise Timestamp", value: `${selectedEntry.date} · ${selectedEntry.timestamp}` },
                { label: "Workstation", value: selectedEntry.bay },
              ].map((row) => (
                <div key={row.label} style={{ marginBottom: 10 }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", letterSpacing: "0.07em", marginBottom: 2 }}>{row.label}</div>
                  <div style={{ fontSize: 12.5, color: "var(--text-primary)", fontWeight: 500 }}>{row.value}</div>
                </div>
              ))}

              <hr className="divider" style={{ margin: "14px 0" }} />

              {/* Related Order Entities */}
              <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", letterSpacing: "0.1em", marginBottom: 10 }}>RELATED ORDER ENTITIES</div>
              <div style={{
                display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 14,
              }}>
                {[
                  { label: "Associated SKU", value: selectedEntry.sku },
                  { label: "Order Reference", value: selectedEntry.orderRef },
                  { label: "Collection Bill", value: "WH-BILL-9042" },
                  { label: "Dispatch Wave", value: "Wave 4 (Evening Route)" },
                ].map((item) => (
                  <div key={item.label} style={{ background: "var(--bg-card)", borderRadius: 7, padding: "8px 10px", border: "1px solid var(--border)" }}>
                    <div style={{ fontSize: 9.5, color: "var(--text-muted)", fontWeight: 700, letterSpacing: "0.07em", marginBottom: 3 }}>{item.label}</div>
                    <div style={{ fontSize: 12, color: "var(--accent-teal)", fontWeight: 700 }}>{item.value}</div>
                  </div>
                ))}
              </div>

              <hr className="divider" style={{ margin: "14px 0" }} />

              {/* Inventory Delta Ledger */}
              <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", letterSpacing: "0.1em", marginBottom: 10 }}>
                INVENTORY DELTA LEDGER <span style={{ color: "var(--text-disabled)" }}>· Rule 5 Wholesale Ratio</span>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6 }}>
                {[
                  { label: "Prior Balance", value: selectedEntry.priorBalance, sub: "11.5 Master Pk", color: "var(--text-secondary)" },
                  { label: "Net Deduction", value: `-${Math.abs(selectedEntry.priorBalance - selectedEntry.postBalance)}`, sub: "-1.5 Master Pk", color: "var(--status-red)" },
                  { label: "Post Balance", value: selectedEntry.postBalance, sub: "10.0 Master Pk", color: "var(--status-green)" },
                ].map((item) => (
                  <div key={item.label} style={{
                    background: "var(--bg-card)", border: `1px solid ${item.color}30`,
                    borderRadius: 7, padding: "8px 10px", textAlign: "center",
                  }}>
                    <div style={{ fontSize: 9.5, color: "var(--text-muted)", fontWeight: 700, marginBottom: 4 }}>{item.label}</div>
                    <div style={{ fontSize: 20, fontWeight: 800, color: item.color, lineHeight: 1 }}>{item.value}</div>
                    <div style={{ fontSize: 9.5, color: "var(--text-muted)", marginTop: 3 }}>{item.sub}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

