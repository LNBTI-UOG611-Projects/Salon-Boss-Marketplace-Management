"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useT } from "@/i18n/provider";

const STOCK_SI_MAP: Record<string, string> = {
  // Navigation & Topbar
  "Operations": "මෙහෙයුම්",
  "Reports & Audits": "වාර්තා සහ විගණන",
  "Goals & Performance": "ඉලක්ක සහ කාර්ය සාධනය",
  "Dashboard": "පාලන පුවරුව",
  "Stock Inventory": "තොග නාමාවලිය",
  "Warehouse Lots": "ගබඩා කාණ්ඩ (Lots)",
  "Inbound & Receiving": "භාණ්ඩ ලැබීම් (GRN)",
  "Reservations & Orders": "ඇණවුම් වෙන්කිරීම්",
  "Order Preparation": "ඇණවුම් ඇසුරුම් කිරීම",
  "Quarantine & Returns": "නිරෝධායන සහ ආපසු එවීම්",
  "Stock Counting": "භෞතික තොග ගණන් කිරීම",
  "Reports & Analytics": "වාර්තා සහ විශ්ලේෂණ",
  "Stock Activity History": "තොග ක්‍රියාකාරකම් ඉතිහාසය",
  "Stock Exceptions": "තොග ගැටලු සහ දැනුම්දීම්",
  "My Assigned Goals": "මගේ පවරන ලද ඉලක්ක",
  "My Profile": "මගේ ගිණුම",
  "View Store": "වෙළඳසැල බලන්න",
  "Customer Storefront": "පාරිභෝගික වෙළඳසැල",
  "Sign out": "ඉවත් වන්න",
  "All Master Packs": "සියලුම තොග ඇසුරුම්",
  "Retail Units (12u/pk)": "සිල්ලර ඇසුරුම් (12u/pk)",
  "Bulk Cartons (24u/pk)": "තොග පෙට්ටි (24u/pk)",
  "Mark all read": "සියල්ල කියවූ ලෙස ලකුණු කරන්න",
  "All read": "සියල්ල කියවා ඇත",

  // Dashboard & Page Titles
  "Stock Manager Dashboard": "ගබඩා කළමනාකරු පාලන පුවරුව",
  "Real-time overview of warehouse operations, inventory health, and outstanding actions.": "ගබඩා මෙහෙයුම්, තොග තත්ත්වය සහ ඉදිරි කාර්යයන් පිළිබඳ සජීවී දළ විශ්ලේෂණය.",
  "↻ Refresh": "↻ යාවත්කාලීන කරන්න",
  "Refresh": "යාවත්කාලීන කරන්න",
  "📦 Open Inventory Catalog": "📦 තොග නාමාවලිය විවෘත කරන්න",
  "+ Receive Inbound Stock": "+ නව තොග ලබාගන්න (GRN)",
  "+ Receive Inbound GRN": "+ නව තොග ලබාගන්න (GRN)",
  "↓ Export CSV": "↓ CSV බාගන්න",
  "Hide Summary ▴": "සාරාංශය සඟවන්න ▴",
  "Show Summary ▾": "සාරාංශය පෙන්වන්න ▾",
  "Total SKUs": "මුළු භාණ්ඩ (SKUs)",
  "Pick Tasks Today": "අද තෝරාගැනීමේ කාර්යයන්",
  "Stock Reservations": "වෙන්කළ තොග",
  "Restock Alerts": "නැවත ඇණවුම් අනතුරු ඇඟවීම්",
  "GRN Received Today": "අද ලැබුණු GRN",
  "Quarantine Lots": "නිරෝධායන කාණ්ඩ",
  "Units locked for open orders": "විවෘත ඇණවුම් සඳහා වෙන්කළ ඒකක",
  "Below safety threshold": "ආරක්ෂිත මට්ටමට වඩා අඩුයි",
  "Physical Stock Count": "භෞතික තොග ගණන් කිරීම",
  "Customer Returns": "පාරිභෝගික ආපසු එවීම්",
  "Tracked SKUs": "ලුහුබැඳි SKUs",
  "Physical Units": "භෞතික ඒකක",
  "Sellable Available": "විකිණිය හැකි තොග",
  "Reserved": "වෙන්කළ තොග",
  "Damaged / Quarantine": "හානි වූ / නිරෝධායන",
  "Low / Out Alerts": "අඩු / අවසන් වූ තොග",
  "Available": "පවතී",
  "Out of Stock": "තොග අවසන්",
  "Low Stock": "තොග අඩුයි",
  "Order Stock Collection": "ඇණවුම් තොග එකතු කිරීම",
  "Order Preparation & Packing": "ඇණවුම් සකස් කිරීම සහ ඇසුරුම් කිරීම",
  "Inbound Shipments & GRN": "භාණ්ඩ ලැබීම් සහ GRN සටහන්",
  "Customer Return Classification": "පාරිභෝගික ආපසු එවීම් වර්ගීකරණය",
  "Active Goals": "සක්‍රිය ඉලක්ක",
  "Goal History": "ඉලක්ක ඉතිහාසය",
};

const PLACEHOLDER_SI_MAP: Record<string, string> = {
  "Search SKU, barcode, order #...": "SKU, තීරු කේතය, ඇණවුම් අංකය සොයන්න...",
  "Search SKU, product, variant, brand...": "SKU, භාණ්ඩය හෝ වෙළඳ නාමය සොයන්න...",
};

const originalTextMap = new WeakMap<Text, string>();
const originalPlaceholderMap = new WeakMap<HTMLInputElement | HTMLTextAreaElement, string>();

function applyDomTranslation(root: HTMLElement, isSi: boolean) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode() as Text | null;
  while (node) {
    const raw = originalTextMap.get(node) ?? node.data;
    const trimmed = raw.trim();
    if (trimmed) {
      if (isSi) {
        const translated = STOCK_SI_MAP[trimmed];
        if (translated) {
          if (!originalTextMap.has(node)) originalTextMap.set(node, raw);
          const nextVal = raw.replace(trimmed, translated);
          if (node.data !== nextVal) node.data = nextVal;
        }
      } else if (originalTextMap.has(node)) {
        const orig = originalTextMap.get(node)!;
        if (node.data !== orig) node.data = orig;
      }
    }
    node = walker.nextNode() as Text | null;
  }

  const inputs = root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input[placeholder], textarea[placeholder]");
  inputs.forEach((el) => {
    const orig = originalPlaceholderMap.get(el) ?? el.placeholder;
    if (isSi) {
      const tr = PLACEHOLDER_SI_MAP[orig];
      if (tr) {
        if (!originalPlaceholderMap.has(el)) originalPlaceholderMap.set(el, orig);
        if (el.placeholder !== tr) el.placeholder = tr;
      }
    } else if (originalPlaceholderMap.has(el)) {
      const saved = originalPlaceholderMap.get(el)!;
      if (el.placeholder !== saved) el.placeholder = saved;
    }
  });
}

export function StockI18nBridge({ rootId = "stock-workspace-root" }: { rootId?: string }) {
  const { locale } = useT();
  const pathname = usePathname();
  const isSi = locale === "si";

  useEffect(() => {
    const root = document.getElementById(rootId);
    if (!root) return;

    applyDomTranslation(root, isSi);

    const observer = new MutationObserver(() => {
      applyDomTranslation(root, isSi);
    });
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [isSi, pathname, rootId]);

  return null;
}
