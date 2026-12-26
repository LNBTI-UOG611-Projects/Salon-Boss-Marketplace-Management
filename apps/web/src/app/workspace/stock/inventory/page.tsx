"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { packsOf, type WarehouseInventoryDto, type WarehouseRowDto } from "@bossone/shared";
import { warehouseApi } from "@/lib/warehouse-api";

type StockFilter = "ALL" | "AVAILABLE" | "LOW" | "OUT" | "HIDDEN";

export default function WarehouseInventoryPage() {
  const searchParams = useSearchParams();
  const tierParam = (searchParams.get("tier") as "ALL" | "retail" | "bulk" | null) ?? "ALL";

  const [data, setData] = useState<WarehouseInventoryDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState(() => searchParams.get("q") ?? "");
  const [filter, setFilter] = useState<StockFilter>("ALL");
  const [page, setPage] = useState(1);
  const [showMetrics, setShowMetrics] = useState(true);

  useEffect(() => {
    const urlQ = searchParams.get("q");
    if (urlQ !== null) {
      setQ(urlQ);
      setPage(1);
    }
  }, [searchParams]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await warehouseApi.inventory({
        q: q.trim() || undefined,
        filter,
        tier: tierParam === "retail" || tierParam === "bulk" ? tierParam : "ALL",
        page,
        pageSize: 25,
      });
      setData(res);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [q, filter, tierParam, page]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 150);
    return () => clearTimeout(t);
  }, [load]);

  const exportCsv = () => {
    if (!data?.rows.length) return;
    const header = ["SKU", "Product", "Variant", "Brand", "Location", "Physical", "Reserved", "Damaged", "Quarantined", "Available", "State"];
    const lines = data.rows.map((r) => [
      r.sku,
      `"${r.productName.replaceAll('"', '""')}"`,
      `"${r.variantName.replaceAll('"', '""')}"`,
      `"${(r.brandName ?? "").replaceAll('"', '""')}"`,
      r.location?.code ?? "UNASSIGNED",
      r.figures.physical,
      r.figures.reserved,
      r.figures.damaged,
      r.figures.quarantined,
      r.available,
      r.state,
    ]);
    const csv = [header.join(","), ...lines.map((l) => l.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `bossone-inventory-page-${page}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const sum = data?.summary;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  const badgeForState = (state: WarehouseRowDto["state"]) => {
    if (state === "OUT") return { label: "Out of Stock", bg: "#ef44441a", color: "var(--status-red)" };
    if (state === "LOW") return { label: "Low Stock", bg: "#f59e0b1a", color: "var(--accent-amber)" };
    return { label: "Available", bg: "#10b9811a", color: "var(--status-green)" };
  };

  return (
    <div className="sm-page" style={{ height: "100%", overflowY: "auto", padding: 20, background: "var(--bg-base)" }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 12, marginBottom: 16, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: "var(--accent-teal)", letterSpacing: "0.06em", textTransform: "uppercase" }}>
            WAREHOUSE INVENTORY CATALOG • COLOMBO CENTRAL DC
          </div>
          <h1 style={{ fontSize: 24, fontWeight: 800, color: "var(--text-primary)", marginTop: 2 }}>
            Stock Inventory
          </h1>
          <p style={{ fontSize: 12.5, color: "var(--text-muted)", marginTop: 2 }}>
            Available = Physical − Reserved − Damaged − Quarantined. Wholesale price & MOQ are Owner-controlled (read-only).
          </p>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="btn btn-ghost" onClick={() => setShowMetrics((s) => !s)}>
            {showMetrics ? "Hide Summary ▴" : "Show Summary ▾"}
          </button>
          <button type="button" className="btn btn-ghost" onClick={exportCsv} disabled={!data?.rows.length}>
            ↓ Export CSV
          </button>
          <Link href="/workspace/stock/inbound" className="btn btn-teal" style={{ textDecoration: "none" }}>
            + Receive Inbound GRN
          </Link>
        </div>
      </div>

      {error && (
        <div style={{ padding: "10px 14px", marginBottom: 14, borderRadius: 8, background: "#ef444418", border: "1px solid #ef444440", color: "var(--status-red)", fontSize: 12.5 }}>
          {error}
        </div>
      )}

      {/* Collapsible Summary Strip */}
      {showMetrics && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10, marginBottom: 16 }}>
          <div className="stat-card">
            <div className="stat-card-label">Tracked SKUs</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: "var(--text-primary)" }}>{sum ? sum.tracked.toLocaleString() : "—"}</div>
            <div style={{ fontSize: 10.5, color: "var(--text-muted)" }}>{sum ? `${sum.packs.toLocaleString()} master packs` : ""}</div>
          </div>
          <div className="stat-card">
            <div className="stat-card-label">Physical Units</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: "var(--text-primary)" }}>{sum ? sum.physical.toLocaleString() : "—"}</div>
            <div style={{ fontSize: 10.5, color: "var(--text-muted)" }}>On warehouse shelves</div>
          </div>
          <div className="stat-card">
            <div className="stat-card-label">Sellable Available</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: "var(--status-green)" }}>{sum ? sum.available.toLocaleString() : "—"}</div>
            <div style={{ fontSize: 10.5, color: "var(--text-muted)" }}>Ready for salon orders</div>
          </div>
          <div className="stat-card">
            <div className="stat-card-label">Reserved</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: "var(--accent-amber)" }}>{sum ? sum.reserved.toLocaleString() : "—"}</div>
            <div style={{ fontSize: 10.5, color: "var(--text-muted)" }}>Locked in open orders</div>
          </div>
          <div className="stat-card">
            <div className="stat-card-label">Damaged / Quarantine</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: "var(--status-red)" }}>
              {sum ? `${sum.damaged} / ${sum.quarantined}` : "—"}
            </div>
            <div style={{ fontSize: 10.5, color: "var(--text-muted)" }}>Held off sellable pool</div>
          </div>
          <div className="stat-card">
            <div className="stat-card-label">Low / Out Alerts</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: "var(--status-orange)" }}>
              {sum ? `${sum.lowStock} / ${sum.outOfStock}` : "—"}
            </div>
            <div style={{ fontSize: 10.5, color: "var(--text-muted)" }}>Needs replenishment</div>
          </div>
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="sm-inventory-toolbar" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 14, flexWrap: "wrap" }}>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {(
            [
              { id: "ALL", label: `All (${sum?.tracked ?? 0})` },
              { id: "AVAILABLE", label: "Available" },
              { id: "LOW", label: `Low Stock (${sum?.lowStock ?? 0})` },
              { id: "OUT", label: `Out of Stock (${sum?.outOfStock ?? 0})` },
              { id: "HIDDEN", label: `Hidden (${sum?.hidden ?? 0})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setFilter(t.id);
                setPage(1);
              }}
              className={filter === t.id ? "btn btn-teal" : "btn btn-ghost"}
              style={{ fontSize: 12, padding: "6px 12px" }}
            >
              {t.label}
            </button>
          ))}
        </div>

        <input
          type="text"
          className="input-base"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          placeholder="Search SKU, product, variant, brand..."
          style={{ width: 280, fontSize: 12.5 }}
        />
      </div>

      {/* Inventory Table */}
      <div className="sm-table-scroll" style={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 10, overflowX: "auto" }}>
        <table className="bossone-table" style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr>
              <th>SKU & Product</th>
              <th>Location</th>
              <th>Pack / MOQ</th>
              <th style={{ textAlign: "right" }}>Physical</th>
              <th style={{ textAlign: "right" }}>Reserved</th>
              <th style={{ textAlign: "right" }}>Dmg / Qrn</th>
              <th style={{ textAlign: "right" }}>Available</th>
              <th>Status</th>
              <th style={{ textAlign: "right" }}>Action</th>
            </tr>
          </thead>
          <tbody>
            {loading && !data ? (
              <tr>
                <td colSpan={9} style={{ textAlign: "center", padding: 28, color: "var(--text-muted)" }}>
                  Loading live warehouse inventory...
                </td>
              </tr>
            ) : !data?.rows.length ? (
              <tr>
                <td colSpan={9} style={{ textAlign: "center", padding: 28, color: "var(--text-muted)" }}>
                  No products match this filter.
                </td>
              </tr>
            ) : (
              data.rows.map((r) => {
                const badge = badgeForState(r.state);
                const pks = packsOf(r.figures.physical, r.unitsPerPack);
                return (
                  <tr key={r.variantId}>
                    <td>
                      <div style={{ fontWeight: 700, color: "var(--text-primary)", fontSize: 13 }}>{r.productName}</div>
                      <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                        <span className="monospace" style={{ color: "var(--accent-teal)", fontWeight: 700 }}>{r.sku}</span>
                        {" · "}
                        {r.variantName}
                        {r.brandName ? ` · ${r.brandName}` : ""}
                      </div>
                    </td>
                    <td>
                      <span className="monospace" style={{ fontSize: 11.5, color: "var(--text-secondary)" }}>
                        {r.location?.code ?? "UNASSIGNED"}
                      </span>
                    </td>
                    <td style={{ fontSize: 11.5, color: "var(--text-secondary)" }}>
                      {r.unitsPerPack ? `1:${r.unitsPerPack}` : "Unit"} · MOQ {r.moq}
                      {pks !== null && <div style={{ fontSize: 10.5, color: "var(--text-muted)" }}>{pks} packs</div>}
                    </td>
                    <td style={{ textAlign: "right", fontWeight: 700 }}>{r.figures.physical}</td>
                    <td style={{ textAlign: "right", color: r.figures.reserved > 0 ? "var(--accent-amber)" : "var(--text-muted)" }}>
                      {r.figures.reserved}
                    </td>
                    <td style={{ textAlign: "right", fontSize: 12 }}>
                      <span style={{ color: r.figures.damaged > 0 ? "var(--status-red)" : "var(--text-muted)" }}>{r.figures.damaged}</span>
                      {" / "}
                      <span style={{ color: r.figures.quarantined > 0 ? "var(--status-yellow)" : "var(--text-muted)" }}>{r.figures.quarantined}</span>
                    </td>
                    <td style={{ textAlign: "right", fontWeight: 800, color: r.available > 0 ? "var(--status-green)" : "var(--status-red)" }}>
                      {r.available}
                    </td>
                    <td>
                      <span style={{ padding: "3px 8px", borderRadius: 6, fontSize: 11, fontWeight: 700, background: badge.bg, color: badge.color }}>
                        {badge.label}
                      </span>
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <Link
                        href={`/workspace/stock/lots?sku=${encodeURIComponent(r.sku)}`}
                        className="btn btn-navy"
                        style={{ padding: "5px 10px", fontSize: 11.5, textDecoration: "none" }}
                      >
                        Manage Lots →
                      </Link>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 14, fontSize: 12, color: "var(--text-muted)" }}>
        <span>
          Showing {data?.rows.length ?? 0} of {data?.total ?? 0} SKUs (Page {page} of {totalPages})
        </span>
        <div style={{ display: "flex", gap: 6 }}>
          <button type="button" className="btn btn-ghost" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
            ← Previous
          </button>
          <button type="button" className="btn btn-ghost" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
            Next →
          </button>
        </div>
      </div>
    </div>
  );
}
