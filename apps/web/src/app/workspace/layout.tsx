import { StockI18nBridge } from "@/components/stock/StockI18n";
import { StockSidebar } from "@/components/stock/StockSidebar";
import { StockTopbar } from "@/components/stock/StockTopbar";
import { ThemeProvider } from "@/context/ThemeContext";

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <div
        id="stock-workspace-root"
        className="owner-shell reference-operations-type"
        style={{ height: "100vh", overflow: "hidden", fontFamily: "var(--font-sans)" }}
      >
        <div className="owner-backdrop" aria-hidden>
          <span />
          <span />
          <span />
          <i />
        </div>

        <StockI18nBridge rootId="stock-workspace-root" />

        {/* Shared BOSSONE glassmorphic icon-rail sidebar */}
        <StockSidebar />

        {/* Main operational workspace column */}
        <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden" }}>
          <StockTopbar />
          <main style={{ flex: 1, overflow: "hidden" }}>
            {children}
          </main>
        </div>
      </div>
    </ThemeProvider>
  );
}
