"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { StockReportDto } from "@bossone/shared";
import { warehouseApi } from "@/lib/warehouse-api";

export default function StockReportsPage() {
  const [days, setDays] = useState(30);
  const [report, setReport] = useState<StockReportDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setReport(await warehouseApi.reports(days));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div style={{ height: "100%", overflowY: "auto", padding: 20, background: "var(--bg-base)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 12, marginBottom: 16, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: "var(--accent-teal)", letterSpacing: "0.06em" }}>
            WAREHOUSE ANALYTICS & KPI REPORTS • COLOMBO CENTRAL DC
          </div>
          <h1 style={{ fontSize: 24, fontWeight: 800, color: "var(--text-primary)", marginTop: 2 }}>
            Reports & Analytics
          </h1>
        </div>

        <div style={{ display: "flex", gap: 6 }}>
          {[7, 30, 90].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDays(d)}
              className={days === d ? "btn btn-teal" : "btn btn-ghost"}
              style={{ fontSize: 12, padding: "6px 12px" }}
            >
              Last {d} Days
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div style={{ padding: "10px 14px", marginBottom: 14, borderRadius: 8, background: "#ef444418", color: "var(--status-red)", fontSize: 12.5 }}>
          {error}
        </div>
      )}

      {loading && !report ? (
        <div style={{ padding: 28, textAlign: "center", color: "var(--text-muted)" }}>Computing live warehouse analytics...</div>
      ) : report ? (
        <>
          {/* Live Inventory & Throughput KPIs */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))", gap: 12, marginBottom: 18 }}>
            <div className="stat-card">
              <div className="stat-card-label">Physical Stock</div>
              <div style={{ fontSize: 24, fontWeight: 800 }}>{report.stock.physical.toLocaleString()}</div>
              <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{report.stock.skus} SKUs · {report.stock.packs} packs</div>
            </div>
            <div className="stat-card">
              <div className="stat-card-label">Sellable Availability</div>
              <div style={{ fontSize: 24, fontWeight: 800, color: "var(--status-green)" }}>
                {report.stock.availablePercent !== null ? `${report.stock.availablePercent}%` : "—"}
              </div>
              <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{report.stock.available.toLocaleString()} units available</div>
            </div>
            <div className="stat-card">
              <div className="stat-card-label">GRNs Confirmed ({report.period.label})</div>
              <div style={{ fontSize: 24, fontWeight: 800, color: "var(--accent-teal)" }}>{report.work.receiptsConfirmed}</div>
              <div style={{ fontSize: 11, color: "var(--text-muted)" }}>+{report.work.unitsReceived.toLocaleString()} units received</div>
            </div>
            <div className="stat-card">
              <div className="stat-card-label">Collections & Packing</div>
              <div style={{ fontSize: 24, fontWeight: 800 }}>{report.work.collectionsConfirmed} / {report.work.packingsConfirmed}</div>
              <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{report.work.unitsPicked.toLocaleString()} units picked</div>
            </div>
            <div className="stat-card">
              <div className="stat-card-label">Shortage Rate</div>
              <div style={{ fontSize: 24, fontWeight: 800, color: (report.work.shortagePercent ?? 0) > 2 ? "var(--status-red)" : "var(--status-green)" }}>
                {report.work.shortagePercent ?? 0}%
              </div>
              <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{report.work.shortageUnits} short units</div>
            </div>
          </div>

          <div className="sm-page-split" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
            {/* Movement Breakdown */}
            <div style={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 10, padding: 16 }}>
              <div style={{ fontSize: 13.5, fontWeight: 800, marginBottom: 10 }}>
                Movement Breakdown ({report.period.label})
              </div>
              <table className="bossone-table" style={{ width: "100%" }}>
                <thead>
                  <tr>
                    <th>Movement Kind</th>
                    <th style={{ textAlign: "right" }}>Events</th>
                    <th style={{ textAlign: "right" }}>Total Units</th>
                  </tr>
                </thead>
                <tbody>
                  {report.movement.byKind.map((k) => (
                    <tr key={k.kind}>
                      <td style={{ fontWeight: 600 }}>{k.kind.replaceAll("_", " ")}</td>
                      <td style={{ textAlign: "right" }}>{k.movements}</td>
                      <td style={{ textAlign: "right", fontWeight: 700 }}>{k.units.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Reorder Attention List */}
            <div style={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 10, padding: 16 }}>
              <div style={{ fontSize: 13.5, fontWeight: 800, marginBottom: 10 }}>
                Low / Out-of-Stock Reorder Attention ({report.attention.length})
              </div>
              <table className="bossone-table" style={{ width: "100%" }}>
                <thead>
                  <tr>
                    <th>SKU & Product</th>
                    <th style={{ textAlign: "right" }}>Available</th>
                    <th style={{ textAlign: "right" }}>Threshold</th>
                  </tr>
                </thead>
                <tbody>
                  {report.attention.map((a) => (
                    <tr key={a.variantId}>
                      <td>
                        <Link href={`/workspace/stock/lots?sku=${encodeURIComponent(a.sku)}`} style={{ textDecoration: "none", color: "var(--text-primary)", fontWeight: 700 }}>
                          {a.productName}
                        </Link>
                        <div className="monospace" style={{ fontSize: 11, color: "var(--accent-teal)" }}>{a.sku}</div>
                      </td>
                      <td style={{ textAlign: "right", fontWeight: 800, color: a.available === 0 ? "var(--status-red)" : "var(--accent-amber)" }}>
                        {a.available}
                      </td>
                      <td style={{ textAlign: "right", color: "var(--text-muted)" }}>{a.lowStockAt ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
