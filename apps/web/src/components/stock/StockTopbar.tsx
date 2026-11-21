"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTheme } from "@/context/ThemeContext";

interface StockTopbarProps {
  title?: string;
}

interface SearchResult {
  title: string;
  category: string;
  skuOrCode: string;
  href: string;
  badge: string;
}

const SEARCH_DATABASE: SearchResult[] = [
  { title: "Argan Moisture Hair Oil 100ml", category: "Warehouse SKU", skuOrCode: "ARG-OIL-100", href: "/workspace/stock/inventory", badge: "Low Stock" },
  { title: "Keratin Smooth Restorative Serum 250ml", category: "Warehouse SKU", skuOrCode: "KRT-SER-250", href: "/workspace/stock/inventory", badge: "In Stock" },
  { title: "Dilmah Premium Ceylon Tea 500g", category: "Warehouse SKU", skuOrCode: "TEA-DLM-500", href: "/workspace/stock/inventory", badge: "In Stock" },
  { title: "Order #ORD-2024-8842 (Salon Glow)", category: "Customer Order", skuOrCode: "ORD-2024-8842", href: "/workspace/stock/reservations", badge: "Partial Shortage" },
  { title: "Order #ORD-2024-8841 (Nirvana Wellness)", category: "Customer Order", skuOrCode: "ORD-2024-8841", href: "/workspace/stock/reservations", badge: "Collected" },
  { title: "GRN-2024-0891 (Dilmah PO Inbound)", category: "Inbound Consignment", skuOrCode: "GRN-2024-0891", href: "/workspace/stock/inbound", badge: "12 Deficit" },
  { title: "Batch #CNT-2024-W42 (Zone A Cycle Count)", category: "Stock Count Audit", skuOrCode: "CNT-2024-W42", href: "/workspace/stock/counts", badge: "Pending Approval" },
  { title: "Exception #EXP-2024-0089 (Bay A Shortage)", category: "Warehouse Exception", skuOrCode: "EXP-2024-0089", href: "/workspace/stock/exceptions", badge: "Critical" },
  { title: "RMA-2024-0142 (Salon Elegance Return)", category: "Quarantine & Return", skuOrCode: "RMA-2024-0142", href: "/workspace/stock/returns", badge: "Awaiting Action" },
];

interface NotificationItem {
  id: string;
  time: string;
  title: string;
  desc: string;
  unread: boolean;
  type: "critical" | "warning" | "success";
  href: string;
}

const NOTIFICATIONS: NotificationItem[] = [
  {
    id: "n1",
    time: "5m ago",
    title: "Critical Warehouse Shortage",
    desc: "Order #ORD-2024-8842 picked 36/48 bottles for ARG-OIL-100. Owner review requested.",
    unread: true,
    type: "critical",
    href: "/workspace/stock/exceptions",
  },
  {
    id: "n2",
    time: "25m ago",
    title: "Cycle Count Submitted for Approval",
    desc: "Physical audit #CNT-2024-W42 signed by Rajan P. and witness Kusal M.",
    unread: true,
    type: "warning",
    href: "/workspace/stock/counts",
  },
  {
    id: "n3",
    time: "1h ago",
    title: "Inbound GRN Verified",
    desc: "Harischandra Mills consignment of 1,440 bottles received at Bay 03.",
    unread: true,
    type: "success",
    href: "/workspace/stock/inbound",
  },
];

export function StockTopbar({ title }: StockTopbarProps) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [selectedPackFilter, setSelectedPackFilter] = useState("All Master Packs");
  const [showShiftDropdown, setShowShiftDropdown] = useState(false);
  const [currentShift, setCurrentShift] = useState("Shift A (07:00 - 15:30)");
  const [showNotifications, setShowNotifications] = useState(false);
  const [notificationsList, setNotificationsList] = useState(NOTIFICATIONS);
  const [showUserMenu, setShowUserMenu] = useState(false);

  const { theme, toggleTheme } = useTheme();

  const searchRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const userRef = useRef<HTMLDivElement>(null);
  const shiftRef = useRef<HTMLDivElement>(null);

  // Close popups on click outside
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setIsSearchFocused(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setShowNotifications(false);
      }
      if (userRef.current && !userRef.current.contains(e.target as Node)) {
        setShowUserMenu(false);
      }
      if (shiftRef.current && !shiftRef.current.contains(e.target as Node)) {
        setShowShiftDropdown(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const filteredSearch = SEARCH_DATABASE.filter((item) => {
    const q = search.trim().toLowerCase();
    if (!q) return false;
    return (
      item.title.toLowerCase().includes(q) ||
      item.skuOrCode.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q)
    );
  });

  const unreadCount = notificationsList.filter((n) => n.unread).length;

  const markAllRead = () => {
    setNotificationsList((prev) => prev.map((n) => ({ ...n, unread: false })));
  };

  return (
    <header
      style={{
        height: "var(--topbar-height)",
        background: "var(--bg-topbar)",
        borderBottom: "1px solid var(--border)",
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "0 18px",
        flexShrink: 0,
        zIndex: 50,
        boxShadow: "var(--shadow-card)",
        position: "relative",
      }}
    >
      {/* ------ Working Scanner Search with Live Autocomplete ------ */}
      <div ref={searchRef} style={{ position: "relative", width: "320px" }}>
        <div
          style={{
            display: "flex", alignItems: "center", gap: 8,
            background: "var(--bg-input)", border: "1px solid var(--border)",
            borderRadius: 8, padding: "0 12px",
            borderColor: isSearchFocused ? "var(--accent-teal)" : "var(--border)",
            boxShadow: isSearchFocused ? "0 0 0 2px rgba(13, 148, 136, 0.2)" : "none",
            transition: "all 0.15s ease",
          }}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="2" strokeLinecap="round">
            <path d="M3 5v14M7 5v14M11 5v14M15 5v7M19 5v7M15 16v3M19 16v3"/>
          </svg>
          <input
            className="input-base"
            value={search}
            onFocus={() => setIsSearchFocused(true)}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search SKU, barcode, order #..."
            style={{
              background: "transparent", border: "none", padding: "7px 0",
              fontSize: 12.5, flex: 1, outline: "none", boxShadow: "none",
            }}
          />
          {search && (
            <button
              onClick={() => setSearch("")}
              style={{
                fontSize: 10, fontWeight: 700, color: "var(--text-muted)",
                background: "var(--border)", borderRadius: 3,
                padding: "2px 5px", border: "none", cursor: "pointer", flexShrink: 0,
              }}
            >
              ESC
            </button>
          )}
        </div>

        {/* Live Search Results Dropdown */}
        {isSearchFocused && search.trim() && (
          <div
            style={{
              position: "absolute", top: "calc(100% + 6px)", left: 0, right: 0,
              background: "var(--bg-card)", border: "1px solid var(--border)",
              borderRadius: 8, boxShadow: "var(--shadow-panel)",
              maxHeight: "360px", overflowY: "auto", zIndex: 100,
              padding: "6px 0",
            }}
          >
            <div style={{ padding: "6px 12px", fontSize: 10, fontWeight: 800, color: "var(--text-muted)", letterSpacing: "0.08em" }}>
              MATCHED REPOSITORY RECORDS ({filteredSearch.length})
            </div>
            {filteredSearch.length > 0 ? (
              filteredSearch.map((res, i) => (
                <div
                  key={i}
                  onClick={() => {
                    router.push(res.href);
                    setIsSearchFocused(false);
                    setSearch("");
                  }}
                  style={{
                    padding: "8px 12px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    cursor: "pointer",
                    borderBottom: i < filteredSearch.length - 1 ? "1px solid var(--border-subtle)" : "none",
                    transition: "background 0.1s",
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = "var(--bg-card-hover)")}
                  onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                >
                  <div>
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: "var(--text-primary)" }}>{res.title}</div>
                    <div style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 2 }}>
                      <span className="monospace" style={{ fontSize: 10.5, color: "var(--accent-teal)", fontWeight: 700 }}>
                        {res.skuOrCode}
                      </span>
                      <span style={{ fontSize: 10.5, color: "var(--text-muted)" }}>• {res.category}</span>
                    </div>
                  </div>
                  <span style={{
                    fontSize: 10, fontWeight: 700,
                    background: "var(--bg-input)", color: "var(--text-secondary)",
                    padding: "2px 6px", borderRadius: 4, border: "1px solid var(--border)",
                  }}>
                    {res.badge}
                  </span>
                </div>
              ))
            ) : (
              <div style={{ padding: "14px 12px", textAlign: "center", fontSize: 12, color: "var(--text-muted)" }}>
                No SKU, order, or GRN matches &ldquo;{search}&rdquo;
              </div>
            )}
          </div>
        )}
      </div>

      {/* ------ Quick Filter Dropdown --------------------------------------------------------- */}
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <select
          value={selectedPackFilter}
          onChange={(e) => {
            const val = e.target.value;
            setSelectedPackFilter(val);
            if (val.includes("Retail")) {
              router.push("/workspace/stock/inventory?tier=retail");
            } else if (val.includes("Bulk")) {
              router.push("/workspace/stock/inventory?tier=bulk");
            } else {
              router.push("/workspace/stock/inventory");
            }
          }}
          className="input-base"
          style={{ fontSize: 12, padding: "6px 10px", cursor: "pointer" }}
        >
          <option value="All Master Packs">All Master Packs</option>
          <option value="Retail Units (12u/pk)">Retail Units (12u/pk)</option>
          <option value="Bulk Cartons (24u/pk)">Bulk Cartons (24u/pk)</option>
        </select>
      </div>

      {/* ------ Spacer --------------------------------------------------------------------------------------------------- */}
      <div style={{ flex: 1 }} />

      {/* ------ Date / Shift Selector Popover --------------------------------- */}
      <div ref={shiftRef} style={{ position: "relative" }}>
        <div
          onClick={() => setShowShiftDropdown(!showShiftDropdown)}
          style={{
            display: "flex", alignItems: "center", gap: 8,
            background: "var(--bg-card)", border: "1px solid var(--border)",
            borderRadius: 8, padding: "6px 14px", cursor: "pointer",
            transition: "all 0.15s ease",
          }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--accent-amber)" strokeWidth="2" strokeLinecap="round">
            <rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
          </svg>
          <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-primary)" }}>Oct 24, 2024</span>
          <span style={{ fontSize: 11, color: "var(--text-muted)" }}>•</span>
          <span style={{ fontSize: 12.5, fontWeight: 700, color: "var(--accent-amber)" }}>
            {currentShift.startsWith("Shift A") ? "Shift A" : "Shift B"}
          </span>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="2.5">
            <path d="M6 9l6 6 6-6"/>
          </svg>
        </div>

        {showShiftDropdown && (
          <div
            style={{
              position: "absolute", top: "calc(100% + 6px)", right: 0,
              width: "220px", background: "var(--bg-card)", border: "1px solid var(--border)",
              borderRadius: 8, boxShadow: "var(--shadow-panel)", zIndex: 100,
              padding: "6px 0",
            }}
          >
            <div style={{ padding: "6px 12px", fontSize: 10, fontWeight: 800, color: "var(--text-muted)" }}>
              SELECT OPERATIONAL SHIFT
            </div>
            {[
              { label: "Shift A (07:00 - 15:30)", active: true, lead: "Rajan P. (Current)" },
              { label: "Shift B (15:00 - 23:00)", active: false, lead: "Kusal M." },
              { label: "Night Audit (23:00 - 07:00)", active: false, lead: "Automated WMS" },
            ].map((s, idx) => (
              <div
                key={idx}
                onClick={() => {
                  setCurrentShift(s.label);
                  setShowShiftDropdown(false);
                }}
                style={{
                  padding: "8px 12px", cursor: "pointer",
                  background: currentShift === s.label ? "rgba(13, 148, 136, 0.12)" : "transparent",
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-primary)" }}>{s.label}</div>
                <div style={{ fontSize: 10.5, color: "var(--text-muted)" }}>Supervisor: {s.lead}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ------ Dark / Light Mode Toggle Button ------------------------ */}
      <button
        onClick={toggleTheme}
        title={`Switch to ${theme === "dark" ? "Light" : "Dark"} mode`}
        style={{
          display: "flex", alignItems: "center", gap: 6,
          background: "var(--bg-card)", border: "1px solid var(--border)",
          borderRadius: 8, padding: "6px 12px", cursor: "pointer",
          fontSize: 12, fontWeight: 600, color: "var(--text-secondary)",
          transition: "all 0.15s ease",
        }}
      >
        {theme === "dark" ? (
          <>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#eab308" strokeWidth="2" strokeLinecap="round">
              <circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>
            </svg>
            <span>Light</span>
          </>
        ) : (
          <>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#6366f1" strokeWidth="2" strokeLinecap="round">
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>
            </svg>
            <span>Dark</span>
          </>
        )}
      </button>

      {/* ------ Notifications Popover (Interactive with Live Items) ------ */}
      <div ref={notifRef} style={{ position: "relative" }}>
        <button
          onClick={() => setShowNotifications(!showNotifications)}
          style={{
            position: "relative", background: "var(--bg-card)",
            border: "1px solid var(--border)", borderRadius: 8,
            padding: "8px 10px", cursor: "pointer", display: "flex", alignItems: "center",
          }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--text-secondary)" strokeWidth="2" strokeLinecap="round">
            <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0"/>
          </svg>
          {unreadCount > 0 && (
            <span
              style={{
                position: "absolute", top: 4, right: 4,
                width: 15, height: 15, borderRadius: 99,
                background: "#dc2626", color: "#fff",
                fontSize: 9.5, fontWeight: 800,
                display: "flex", alignItems: "center", justifyContent: "center",
              }}
            >
              {unreadCount}
            </span>
          )}
        </button>

        {showNotifications && (
          <div
            style={{
              position: "absolute", top: "calc(100% + 6px)", right: 0,
              width: "340px", background: "var(--bg-card)", border: "1px solid var(--border)",
              borderRadius: 10, boxShadow: "var(--shadow-panel)", zIndex: 100,
              overflow: "hidden",
            }}
          >
            <div style={{
              padding: "12px 14px", borderBottom: "1px solid var(--border)",
              display: "flex", justifyContent: "space-between", alignItems: "center",
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ fontSize: 13, fontWeight: 800, color: "var(--text-primary)" }}>
                  Warehouse Notifications
                </span>
                <span style={{ fontSize: 10, fontWeight: 800, background: "#fee2e2", color: "#991b1b", padding: "1px 6px", borderRadius: 4 }}>
                  {unreadCount} New
                </span>
              </div>
              <button
                onClick={markAllRead}
                style={{ background: "transparent", border: "none", fontSize: 11, color: "var(--accent-teal)", fontWeight: 700, cursor: "pointer" }}
              >
                Mark all read
              </button>
            </div>

            <div style={{ maxHeight: "320px", overflowY: "auto" }}>
              {notificationsList.map((notif) => (
                <div
                  key={notif.id}
                  onClick={() => {
                    router.push(notif.href);
                    setShowNotifications(false);
                  }}
                  style={{
                    padding: "10px 14px",
                    borderBottom: "1px solid var(--border-subtle)",
                    cursor: "pointer",
                    background: notif.unread ? "rgba(13, 148, 136, 0.05)" : "transparent",
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = "var(--bg-card-hover)")}
                  onMouseLeave={(e) => (e.currentTarget.style.background = notif.unread ? "rgba(13, 148, 136, 0.05)" : "transparent")}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 2 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <span style={{
                        width: 6, height: 6, borderRadius: "50%",
                        background: notif.type === "critical" ? "#dc2626" : notif.type === "warning" ? "#d97706" : "#16a34a",
                      }} />
                      <span style={{ fontSize: 12, fontWeight: 700, color: "var(--text-primary)" }}>{notif.title}</span>
                    </div>
                    <span style={{ fontSize: 10, color: "var(--text-muted)" }}>{notif.time}</span>
                  </div>
                  <p style={{ fontSize: 11.5, color: "var(--text-secondary)", lineHeight: 1.4, margin: "2px 0 0 12px" }}>
                    {notif.desc}
                  </p>
                </div>
              ))}
            </div>

            <div style={{ padding: "8px 14px", background: "var(--bg-input)", textAlign: "center", borderTop: "1px solid var(--border)" }}>
              <Link
                href="/workspace/stock/exceptions"
                onClick={() => setShowNotifications(false)}
                style={{ fontSize: 11.5, fontWeight: 700, color: "var(--accent-teal)", textDecoration: "none" }}
              >
                View All Warehouse Telemetry Alerts →
              </Link>
            </div>
          </div>
        )}
      </div>

      {/* ------ User Profile Popover (Working Logout & Info) ------ */}
      <div ref={userRef} style={{ position: "relative" }}>
        <div
          onClick={() => setShowUserMenu(!showUserMenu)}
          style={{
            display: "flex", alignItems: "center", gap: 10,
            background: "var(--bg-card)", border: "1px solid var(--border)",
            borderRadius: 8, padding: "5px 12px 5px 8px", cursor: "pointer",
          }}
        >
          <div
            style={{
              width: 32, height: 32, borderRadius: 99,
              background: "linear-gradient(135deg,#2563eb,#0d9488)",
              display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 12, fontWeight: 800, color: "#fff", flexShrink: 0,
            }}
          >RP</div>
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)", lineHeight: 1.2 }}>Rajan P.</div>
            <div style={{ fontSize: 11, color: "var(--text-muted)", lineHeight: 1.2 }}>Senior Stock Manager</div>
          </div>
        </div>

        {showUserMenu && (
          <div
            style={{
              position: "absolute", top: "calc(100% + 6px)", right: 0,
              width: "220px", background: "var(--bg-card)", border: "1px solid var(--border)",
              borderRadius: 8, boxShadow: "var(--shadow-panel)", zIndex: 100,
              padding: "8px 0",
            }}
          >
            <div style={{ padding: "8px 14px", borderBottom: "1px solid var(--border-subtle)" }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-primary)" }}>Rajan Perera</div>
              <div style={{ fontSize: 11, color: "var(--text-muted)" }}>EMP#BOS-104</div>
              <div style={{ fontSize: 10.5, color: "var(--accent-teal)", marginTop: 2 }}>Role: STOCK_MANAGER</div>
            </div>

            <Link
              href="/workspace/stock/performance"
              onClick={() => setShowUserMenu(false)}
              style={{
                display: "block", padding: "8px 14px", fontSize: 12,
                color: "var(--text-secondary)", textDecoration: "none",
              }}
            >
              🎯 My Assigned Goals
            </Link>

            <Link
              href="/workspace/stock/reports"
              onClick={() => setShowUserMenu(false)}
              style={{
                display: "block", padding: "8px 14px", fontSize: 12,
                color: "var(--text-secondary)", textDecoration: "none",
              }}
            >
              📊 Warehouse Reports
            </Link>

            <div style={{ borderTop: "1px solid var(--border-subtle)", margin: "4px 0" }} />

            <button
              onClick={() => {
                router.push("/login");
              }}
              style={{
                width: "100%", textAlign: "left", padding: "8px 14px",
                background: "transparent", border: "none",
                fontSize: 12, fontWeight: 700, color: "#dc2626", cursor: "pointer",
              }}
            >
              Sign Out Terminal →
            </button>
          </div>
        )}
      </div>
    </header>
  );
}


