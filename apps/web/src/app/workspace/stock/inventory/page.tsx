"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

interface ProductItem {
  id: string;
  name: string;
  sku: string;
  ratio: string;
  category: string;
  bay: string;
  physical: number;
  physicalPk: string;
  reserved: number;
  reservedPk: string;
  damaged: number;
  damagedPk: string;
  quarantined: number;
  quarantinedPk: string;
  available: number;
  availablePk: string;
  storefrontHidden: boolean;
  status: "Available" | "Low Stock" | "Out of Stock";
  statusColor: string;
}

const MOCK_PRODUCTS: ProductItem[] = [
  {
    id: "1",
    name: "Keratin Smooth Restorative Serum 250ml",
    sku: "KRT-SER-250",
    ratio: "12u/pk",
    category: "Hair Treatment",
    bay: "Bay A, Rack A-06",
    physical: 1440, physicalPk: "120 Pks",
    reserved: 144, reservedPk: "12 Pks",
    damaged: 12, damagedPk: "1 Pk",
    quarantined: 0, quarantinedPk: "0 Pk",
    available: 1284, availablePk: "107 Pks", storefrontHidden: false,
    status: "Available", statusColor: "#16a34a",
  },
  {
    id: "2",
    name: "Argan Moisture Hair Oil 100ml",
    sku: "ARG-OIL-100",
    ratio: "24u/pk",
    category: "Luxury Hair Care",
    bay: "Sector A, Rack A-12, Bin 04",
    physical: 240, physicalPk: "10 Pks",
    reserved: 120, reservedPk: "5 Pks",
    damaged: 24, damagedPk: "1 Pk",
    quarantined: 24, quarantinedPk: "1 Pk",
    available: 72, availablePk: "3 Pks", storefrontHidden: false,
    status: "Low Stock", statusColor: "#d97706",
  },
  {
    id: "3",
    name: "Dilmah Premium Ceylon Tea 500g",
    sku: "TEA-DLM-500",
    ratio: "12u/pk",
    category: "Beverage Raw Stock",
    bay: "Bay C, Rack C-02",
    physical: 3600, physicalPk: "300 Pks",
    reserved: 480, reservedPk: "40 Pks",
    damaged: 0, damagedPk: "0 Pk",
    quarantined: 0, quarantinedPk: "0 Pk",
    available: 3120, availablePk: "260 Pks", storefrontHidden: false,
    status: "Available", statusColor: "#16a34a",
  },
  {
    id: "4",
    name: "Ceylon Cinnamon Essence 250ml",
    sku: "CIN-CEY-025",
    ratio: "24u/pk",
    category: "Essential Oils",
    bay: "Bay B, Rack B-07",
    physical: 180, physicalPk: "7.5 Pks",
    reserved: 36, reservedPk: "1.5 Pks",
    damaged: 24, damagedPk: "1 Pk",
    quarantined: 0, quarantinedPk: "0 Pk",
    available: 120, availablePk: "5 Pks", storefrontHidden: true,
    status: "Available", statusColor: "#16a34a",
  },
  {
    id: "5",
    name: "Munchee Super Cream Cracker 490g",
    sku: "BIS-MUN-490",
    ratio: "48u/pk",
    category: "Food Service Supplies",
    bay: "Bay D, Rack D-01",
    physical: 96, physicalPk: "2 Pks",
    reserved: 96, reservedPk: "2 Pks",
    damaged: 0, damagedPk: "0 Pk",
    quarantined: 0, quarantinedPk: "0 Pk",
    available: 0, availablePk: "0 Pks", storefrontHidden: true,
    status: "Out of Stock", statusColor: "#dc2626",
  },
];

export default function StockInventoryPage() {
  const searchParams = useSearchParams();
  const packTier = searchParams.get("tier");
  const [selectedProduct, setSelectedProduct] = useState<ProductItem>(MOCK_PRODUCTS[1]); // ARG-OIL-100 like UI mockup
  const [activeFilter, setActiveFilter] = useState("All Availability (1,248)");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All categories");
  const [showFilters, setShowFilters] = useState(false);
  const [showCategoryOptions, setShowCategoryOptions] = useState(false);
  const [page, setPage] = useState(1);

  const filterTabs = [
    { label: "All Availability (1,248)", count: "1,248" },
    { label: "Available (1,228)", count: "1,228" },
    { label: "Low Stock (14)", count: "14" },
    { label: "Out of Stock (6)", count: "6" },
    { label: "Storefront Hidden (9)", count: "9" },
  ];

  const filteredProducts = MOCK_PRODUCTS.filter((product) => {
    const query = search.trim().toLowerCase();
    const matchesSearch = !query || [product.name, product.sku, product.category, product.bay]
      .some((value) => value.toLowerCase().includes(query));
    const matchesCategory = categoryFilter === "All categories" || product.category === categoryFilter;
    const matchesPackTier = packTier === "retail"
      ? product.ratio.startsWith("12")
      : packTier === "bulk"
      ? product.ratio.startsWith("24")
        : true;
    const matchesStatus = activeFilter.startsWith("Low Stock")
      ? product.status === "Low Stock"
      : activeFilter.startsWith("Out of Stock")
        ? product.status === "Out of Stock"
        : activeFilter.startsWith("Storefront Hidden")
          ? product.storefrontHidden
          : activeFilter.startsWith("Available")
            ? product.status === "Available"
            : true;
    return matchesSearch && matchesCategory && matchesStatus && matchesPackTier;
  });
  const pageSize = 3;
  const pageCount = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const pageProducts = filteredProducts.slice((safePage - 1) * pageSize, safePage * pageSize);
  const activeProduct = filteredProducts.find((product) => product.id === selectedProduct.id) ?? filteredProducts[0] ?? selectedProduct;

  function exportInventoryCsv() {
    const rows = [
      ["Product", "SKU", "Category", "Location", "Physical", "Reserved", "Damaged", "Quarantined", "Available", "Status", "Storefront hidden"],
      ...filteredProducts.map((product) => [
        product.name, product.sku, product.category, product.bay, String(product.physical),
        String(product.reserved), String(product.damaged), String(product.quarantined),
        String(product.available), product.status, product.storefrontHidden ? "Yes" : "No",
      ]),
    ];
    const csv = rows.map((row) => row.map((value) => `"${value.replaceAll('"', '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "stock-inventory.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="sm-page sm-inventory-page" style={{ display: "flex", flexDirection: "column", height: "100%", background: "var(--bg-base)" }}>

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
            <span>STOCK INVENTORY</span>
            <span>›</span>
            <span style={{ color: "var(--accent-teal)" }}>WAREHOUSE INVENTORY</span>
            <span style={{
              background: "#14b8a61a", color: "var(--accent-teal)",
              padding: "2px 8px", borderRadius: 4, fontSize: 10, fontWeight: 700,
            }}>BAY-SEC-A/B</span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--text-muted)" }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>
              <span>Colombo Main Warehouse · Bay Sector A &amp; B</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11, color: "var(--status-green)", fontWeight: 700 }}>
              <span className="live-dot" />
              <span>Live Sync: Active 0.4s ago</span>
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
          <div>
            <h1 style={{ fontSize: 24, fontWeight: 800, color: "var(--text-primary)", letterSpacing: "-0.02em" }}>
              Warehouse Inventory
            </h1>
            <p style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 2 }}>
              View product quantities and availability across configured multi-pack tiers.
            </p>
          </div>

          <div style={{ display: "flex", gap: 8 }}>
            <Link href={`/workspace/stock/lots?sku=${encodeURIComponent(activeProduct.sku)}`} className="btn btn-navy" style={{ padding: "8px 14px", textDecoration: "none" }}>
              <span>⚙ Open Stock Ledger</span>
            </Link>
          </div>
        </div>

        {/* ── KPI Summary Tiles ────────────────────── */}
        <div className="sm-kpi-grid" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 14, marginTop: 14 }}>
          <div className="stat-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <div className="stat-card-label">TOTAL CATALOGED</div>
                <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 4 }}>
                  <span style={{ fontSize: 30, fontWeight: 800, color: "var(--text-primary)", lineHeight: 1 }}>1,248</span>
                  <span style={{ fontSize: 13, color: "var(--text-muted)", fontWeight: 600 }}>SKUs</span>
                </div>
                <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 6 }}>
                  94,620 Physical Units · 7,885 Master Packs
                </div>
              </div>
              <div style={{ padding: 8, borderRadius: 8, background: "var(--bg-input)", border: "1px solid var(--border)" }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>
              </div>
            </div>
          </div>

          <div className="stat-card" style={{ borderLeft: "4px solid var(--accent-amber)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <div className="stat-card-label">LOW STOCK REORDER</div>
                <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 4 }}>
                  <span style={{ fontSize: 30, fontWeight: 800, color: "var(--accent-amber)", lineHeight: 1 }}>14</span>
                  <span style={{ fontSize: 13, color: "var(--text-muted)", fontWeight: 600 }}>SKUs</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 6 }}>
                  <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>Below configured reorder limit</span>
                  <span style={{ fontSize: 10.5, fontWeight: 800, background: "#fef3c7", color: "#b45309", padding: "1px 6px", borderRadius: 4 }}>3 Critical</span>
                </div>
              </div>
              <div style={{ padding: 8, borderRadius: 8, background: "#fef3c720" }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--accent-amber)" strokeWidth="2"><path d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
              </div>
            </div>
          </div>

          <div className="stat-card" style={{ borderLeft: "4px solid var(--status-red)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <div className="stat-card-label">OUT OF STOCK</div>
                <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 4 }}>
                  <span style={{ fontSize: 30, fontWeight: 800, color: "var(--status-red)", lineHeight: 1 }}>6</span>
                  <span style={{ fontSize: 13, color: "var(--text-muted)", fontWeight: 600 }}>SKUs</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 6 }}>
                  <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>0 sellable units</span>
                  <span style={{ fontSize: 10.5, fontWeight: 800, background: "#fee2e2", color: "#991b1b", padding: "1px 6px", borderRadius: 4 }}>Auto-hidden on Storefront</span>
                </div>
              </div>
              <div style={{ padding: 8, borderRadius: 8, background: "#fee2e220" }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--status-red)" strokeWidth="2"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── Main Body Split ─────────────────────────── */}
      <div className="sm-page-split sm-inventory-split" style={{ flex: 1, display: "flex", overflow: "hidden" }}>

        {/* ── Left Table Area ───────────────────────── */}
        <div className="sm-list-panel" style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden", minWidth: 0 }}>

          {/* Filter and Search Bar */}
          <div className="sm-inventory-toolbar" style={{
            padding: "12px 18px", borderBottom: "1px solid var(--border)",
            background: "var(--bg-surface)", display: "flex", flexDirection: "column", alignItems: "stretch", gap: 10,
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flex: 1 }}>
              <div style={{
                display: "flex", alignItems: "center", gap: 6,
                background: "var(--bg-input)", border: "1px solid var(--border)",
                borderRadius: 7, padding: "0 10px", width: "240px",
              }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                <input
                  className="input-base"
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                  placeholder="Search SKU..."
                  style={{ background: "transparent", border: "none", padding: "6px 0", fontSize: 12, flex: 1, outline: "none" }}
                />
                <span style={{ fontSize: 9.5, fontWeight: 700, color: "var(--text-muted)", background: "var(--border)", padding: "1px 4px", borderRadius: 3 }}>ESC</span>
              </div>

              <div style={{ display: "flex", gap: 4 }}>
                {filterTabs.map((f) => (
                  <button
                    key={f.label}
                    onClick={() => { setActiveFilter(f.label); setPage(1); }}
                    style={{
                      background: activeFilter === f.label ? "var(--accent-teal)" : "var(--bg-input)",
                      color: activeFilter === f.label ? "#ffffff" : "var(--text-secondary)",
                      border: `1px solid ${activeFilter === f.label ? "var(--accent-teal)" : "var(--border)"}`,
                      padding: "6px 12px", borderRadius: 7, fontSize: 12, fontWeight: 600, cursor: "pointer",
                      transition: "all 0.15s",
                    }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", flexWrap: "wrap", gap: 8 }}>
              {showFilters && (
                <div style={{ position: "relative" }}>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    aria-label="Choose inventory category"
                    aria-haspopup="listbox"
                    aria-expanded={showCategoryOptions}
                    aria-controls="inventory-category-options"
                    onClick={() => setShowCategoryOptions((open) => !open)}
                    style={{ minWidth: 185, padding: "6px 10px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, fontFamily: "inherit", fontSize: 12 }}
                  >
                    <span>{categoryFilter}</span>
                    <span aria-hidden="true" style={{ color: "var(--text-muted)" }}>{showCategoryOptions ? "▴" : "▾"}</span>
                  </button>
                  {showCategoryOptions && (
                    <div
                      id="inventory-category-options"
                      role="listbox"
                      aria-label="Inventory categories"
                      style={{ position: "absolute", top: "calc(100% + 4px)", left: 0, minWidth: "100%", zIndex: 50, padding: 4, background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 8, boxShadow: "var(--shadow-panel)" }}
                    >
                      {["All categories", ...new Set(MOCK_PRODUCTS.map((product) => product.category))].map((category) => (
                        <button
                          key={category}
                          type="button"
                          role="option"
                          aria-selected={categoryFilter === category}
                          onClick={() => { setCategoryFilter(category); setPage(1); setShowCategoryOptions(false); }}
                          style={{ width: "100%", display: "block", textAlign: "left", border: 0, borderRadius: 5, padding: "7px 9px", background: categoryFilter === category ? "var(--bg-card-hover)" : "transparent", color: categoryFilter === category ? "var(--accent-teal)" : "var(--text-secondary)", fontFamily: "inherit", fontSize: 12, lineHeight: 1.35, fontWeight: categoryFilter === category ? 700 : 500, cursor: "pointer" }}
                        >
                          {category}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              <button className="btn btn-ghost" style={{ padding: "6px 12px" }} onClick={() => { setShowFilters((visible) => !visible); setShowCategoryOptions(false); }} aria-expanded={showFilters} aria-controls="inventory-category-options">
                <span>{showFilters ? "Close Filter" : "Filter by Category"}</span>
              </button>
              <button className="btn btn-ghost" style={{ padding: "6px 12px" }} onClick={exportInventoryCsv}>
                <span>↓ Export CSV</span>
              </button>
            </div>
          </div>

          {/* Table */}
          <div className="sm-table-scroll" style={{ flex: 1, overflowY: "auto" }}>
            <table className="bossone-table">
              <thead>
                <tr>
                  <th>Product &amp; Wholesale SKU</th>
                  <th>Physical</th>
                  <th>Reserved</th>
                  <th>Damaged</th>
                  <th>Quarantine</th>
                  <th>Available</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {pageProducts.map((prod) => {
                  const isSelected = activeProduct.id === prod.id;
                  return (
                    <tr
                      key={prod.id}
                      className={isSelected ? "row-active" : ""}
                      onClick={() => setSelectedProduct(prod)}
                      style={{ cursor: "pointer" }}
                    >
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <div style={{
                            width: 36, height: 36, borderRadius: 8,
                            background: "var(--bg-input)", border: "1px solid var(--border)",
                            display: "flex", alignItems: "center", justifyContent: "center",
                            fontSize: 16, flexShrink: 0,
                          }}>
                            📦
                          </div>
                          <div>
                            <div style={{ fontWeight: 700, fontSize: 13, color: "var(--text-primary)" }}>
                              {prod.name}
                            </div>
                            <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 2 }}>
                              <span className="monospace" style={{ fontSize: 11, color: "var(--accent-teal)", fontWeight: 700 }}>
                                {prod.sku}
                              </span>
                              <span style={{ fontSize: 11, color: "var(--text-muted)" }}>{prod.ratio}</span>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 800, color: "var(--text-primary)" }}>{prod.physical}</div>
                        <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{prod.physicalPk}</div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 700, color: "var(--text-primary)" }}>{prod.reserved}</div>
                        <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{prod.reservedPk}</div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 700, color: prod.damaged > 0 ? "var(--status-red)" : "var(--text-muted)" }}>
                          {prod.damaged}
                        </div>
                        <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{prod.damagedPk}</div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 700, color: prod.quarantined > 0 ? "var(--accent-amber)" : "var(--text-muted)" }}>
                          {prod.quarantined}
                        </div>
                        <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{prod.quarantinedPk}</div>
                      </td>
                      <td>
                        <div style={{ fontSize: 14, fontWeight: 900, color: prod.available === 0 ? "var(--status-red)" : prod.available < 100 ? "var(--accent-amber)" : "var(--accent-teal)" }}>
                          {prod.available}
                        </div>
                        <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{prod.availablePk}</div>
                      </td>
                      <td>
                        <Link
                          href={`/workspace/stock/lots?sku=${encodeURIComponent(prod.sku)}`}
                          className="btn btn-ghost"
                          style={{ padding: "4px 10px", fontSize: 11.5, textDecoration: "none" }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          Manage
                        </Link>
                      </td>
                    </tr>
                  );
                })}
                {pageProducts.length === 0 && (
                  <tr><td colSpan={7} style={{ padding: 28, textAlign: "center", color: "var(--text-muted)" }}>No sample products match these search and filter options.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Table Footer */}
          <div style={{
            padding: "10px 18px", borderTop: "1px solid var(--border)",
            background: "var(--bg-surface)", display: "flex", justifyContent: "space-between", alignItems: "center",
          }}>
            <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
              Showing {filteredProducts.length === 0 ? 0 : (safePage - 1) * pageSize + 1} to {Math.min(safePage * pageSize, filteredProducts.length)} of {filteredProducts.length} sample SKUs · 1,248 cataloged
            </span>
            <div style={{ display: "flex", gap: 4 }}>
              <button className="btn btn-ghost" style={{ padding: "4px 8px", fontSize: 11 }} disabled={safePage <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))} aria-label="Previous page">‹</button>
              {Array.from({ length: pageCount }, (_, index) => index + 1).map((pageNumber) => (
                <button key={pageNumber} className={safePage === pageNumber ? "btn btn-teal" : "btn btn-ghost"} style={{ padding: "4px 10px", fontSize: 11 }} onClick={() => setPage(pageNumber)} aria-current={safePage === pageNumber ? "page" : undefined}>{pageNumber}</button>
              ))}
              <button className="btn btn-ghost" style={{ padding: "4px 8px", fontSize: 11 }} disabled={safePage >= pageCount} onClick={() => setPage((current) => Math.min(pageCount, current + 1))} aria-label="Next page">›</button>
            </div>
          </div>
        </div>

        {/* ── Right Panel: Product Details & Telemetry ── */}
        <div className="split-panel sm-side-panel">
          <div style={{ padding: "16px 18px", borderBottom: "1px solid var(--border)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <span style={{ fontSize: 11, fontWeight: 800, color: "var(--text-muted)", letterSpacing: "0.08em", textTransform: "uppercase" }}>
                ACTIVE SELECTION
              </span>
              <span style={{
                background: "#0b1e36", color: "#38bdf8",
                fontSize: 10, fontWeight: 800, padding: "2px 8px", borderRadius: 4,
              }}>
                BAY-A-R-12
              </span>
            </div>
            <div style={{ fontSize: 16, fontWeight: 800, color: "var(--text-primary)" }}>
              Product Details &amp; Telemetry
            </div>
          </div>

          <div style={{ flex: 1, overflowY: "auto", padding: "16px 18px" }}>
            {/* Product Card */}
            <div style={{
              background: "var(--bg-input)", border: "1px solid var(--border)",
              borderRadius: 10, padding: "14px", display: "flex", gap: 12, alignItems: "center",
              marginBottom: 16,
            }}>
              <div style={{
                width: 44, height: 44, borderRadius: 8, background: "#f8fafc",
                border: "1px solid var(--border)", display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: 22, flexShrink: 0,
              }}>
                🧴
              </div>
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 800, color: "var(--text-primary)" }}>{activeProduct.name}</div>
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 3 }}>
                  <span className="monospace" style={{ fontSize: 11, color: "var(--accent-teal)", fontWeight: 700 }}>{activeProduct.sku}</span>
                  <span style={{ fontSize: 11, color: "var(--text-muted)" }}>· {activeProduct.category}</span>
                </div>
                <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>📍 Location: {activeProduct.bay}</div>
              </div>
            </div>

            {/* Deduction Flow Breakdown */}
            <div style={{ fontSize: 11, fontWeight: 800, color: "var(--text-muted)", letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 10 }}>
              STOCK QUANTITY BREAKDOWN
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 10 }}>
              <div style={{ background: "var(--bg-input)", border: "1px solid var(--border)", borderRadius: 8, padding: "10px 12px" }}>
                <div style={{ fontSize: 10.5, color: "var(--text-muted)", fontWeight: 700 }}>PHYSICAL STOCK</div>
                <div style={{ fontSize: 16, fontWeight: 800, color: "var(--text-primary)", marginTop: 2 }}>{activeProduct.physical} Units</div>
                <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{activeProduct.physicalPk}</div>
              </div>
              <div style={{ background: "var(--bg-input)", border: "1px solid var(--border)", borderRadius: 8, padding: "10px 12px" }}>
                <div style={{ fontSize: 10.5, color: "var(--text-muted)", fontWeight: 700 }}>(−) RESERVED 🔒</div>
                <div style={{ fontSize: 16, fontWeight: 800, color: "var(--text-primary)", marginTop: 2 }}>{activeProduct.reserved} Units</div>
                <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{activeProduct.reservedPk}</div>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 14 }}>
              <div style={{ background: "var(--bg-input)", border: "1px solid #dc262630", borderRadius: 8, padding: "10px 12px" }}>
                <div style={{ fontSize: 10.5, color: "var(--status-red)", fontWeight: 700 }}>(−) DAMAGED</div>
                <div style={{ fontSize: 16, fontWeight: 800, color: "var(--status-red)", marginTop: 2 }}>{activeProduct.damaged} Units</div>
                <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{activeProduct.damagedPk}</div>
              </div>
              <div style={{ background: "var(--bg-input)", border: "1px solid #d9770630", borderRadius: 8, padding: "10px 12px" }}>
                <div style={{ fontSize: 10.5, color: "var(--accent-amber)", fontWeight: 700 }}>(−) QUARANTINED</div>
                <div style={{ fontSize: 16, fontWeight: 800, color: "var(--accent-amber)", marginTop: 2 }}>{activeProduct.quarantined} Units</div>
                <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{activeProduct.quarantinedPk}</div>
              </div>
            </div>

            {/* Available stock summary */}
            <div style={{
              background: "#fef3c720", border: "1px solid #fef3c7",
              borderRadius: 10, padding: "14px", marginBottom: 16,
            }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <div style={{ fontSize: 10.5, fontWeight: 800, color: "var(--accent-amber)", textTransform: "uppercase" }}>AVAILABLE STOCK</div>
                  <div style={{ fontSize: 26, fontWeight: 900, color: "var(--accent-amber)", marginTop: 4 }}>
                    {activeProduct.available} <span style={{ fontSize: 14, fontWeight: 700 }}>Units Available</span>
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <span style={{ fontSize: 10.5, fontWeight: 800, background: "#fef3c7", color: "#b45309", padding: "2px 8px", borderRadius: 4 }}>
                    Low Stock (&lt; 96 Min)
                  </span>
                  <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>{activeProduct.availablePk} Capped</div>
                </div>
              </div>
            </div>

            {/* Storefront Sync Indicator */}
            <div style={{
              background: "var(--bg-input)", border: "1px solid var(--border)",
              borderRadius: 8, padding: "12px", marginBottom: 16,
            }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                <span style={{ fontSize: 11, fontWeight: 800, color: "var(--text-muted)" }}>STOREFRONT SYNC</span>
                <span style={{ fontSize: 11, fontWeight: 700, color: "var(--status-green)" }}>● Live Published</span>
              </div>
              <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                Live Visible Customer Limit: <strong>{activeProduct.available} Units Max</strong>
              </div>
              <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>
                Guardrail: Storefront checkout will strictly block quantities exceeding {activeProduct.available} units.
              </div>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
}
