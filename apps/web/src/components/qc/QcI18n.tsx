'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useT } from '@/i18n/provider';

const QC_SI_MAP: Record<string, string> = {
  // Navigation & Topbar
  'Shift Bay Operations': 'තත්ත්ව පරීක්ෂණ මෙහෙයුම්',
  'Compliance & Audits': 'අනුකූලතාව සහ විගණන',
  'Goals & Performance': 'ඉලක්ක සහ කාර්ය සාධනය',
  'Dashboard': 'පාලන පුවරුව',
  'Order Inspections': 'ඇණවුම් පරීක්ෂණ',
  'Reinspections': 'නැවත පරීක්ෂණ',
  'Passed & Handover': 'සමත් වූ සහ භාරදීම්',
  'Return Inspections': 'ආපසු එවීම් පරීක්ෂණ',
  'Quarantine Lots': 'නිරෝධායන කාණ්ඩ',
  'QC Reports': 'QC වාර්තා',
  'Activity History': 'ක්‍රියාකාරකම් ඉතිහාසය',
  'My Assigned Goals': 'මගේ පවරන ලද ඉලක්ක',
  'My Profile': 'මගේ ගිණුම',
  'View Store': 'වෙළඳසැල බලන්න',
  'Customer Storefront': 'පාරිභෝගික වෙළඳසැල',
  'Sign out': 'ඉවත් වන්න',
  'Queue': 'පෝලිම',
  'Inspection Online': 'පරීක්ෂණ සක්‍රියයි',
  'Station Online': 'මධ්‍යස්ථානය සක්‍රියයි',
  'QC Bay Active': 'QC අංශය සක්‍රියයි',
  'Mark all read': 'සියල්ල කියවූ ලෙස ලකුණු කරන්න',
  'All read': 'සියල්ල කියවා ඇත',

  // Dashboard & Screens
  'Quality Control Dashboard': 'තත්ත්ව පාලන පුවරුව (QC)',
  'Inspect packed customer orders, verify customer returns, and clear or reject quarantined warehouse stock.': 'ඇසුරුම් කළ පාරිභෝගික ඇණවුම් පරීක්ෂා කිරීම, ආපසු එවූ භාණ්ඩ තහවුරු කිරීම සහ නිරෝධායන තොග පරීක්ෂා කිරීම.',
  '↻ Refresh': '↻ යාවත්කාලීන කරන්න',
  'Awaiting inspection': 'පරීක්ෂාව බලාපොරොත්තුවෙන්',
  'Quarantine lots': 'නිරෝධායන කාණ්ඩ',
  'Reinspection queue': 'නැවත පරීක්ෂණ පෝලිම',
  'Passed & handover': 'සමත් වූ සහ භාරදීම්',
  'Packed orders ready for QC': 'QC සඳහා සූදානම් කළ ඇණවුම්',
  'Failed checks / rework loop': 'අසමත් වූ / නැවත සැකසීමේ පෝලිම',
  'Customer Order Inspection Queue': 'පාරිභෝගික ඇණවුම් පරීක්ෂණ පෝලිම',
  'Returns & Quarantine Queue': 'ආපසු එවීම් සහ නිරෝධායන පෝලිම',
  'View all inspections →': 'සියලුම පරීක්ෂණ බලන්න →',
  'Open Quarantine Lots →': 'නිරෝධායන කාණ්ඩ විවෘත කරන්න →',
  'Pending Order Inspections': 'පොරොත්තු ඇණවුම් පරීක්ෂණ',
  'Passed Orders & Handover': 'සමත් වූ ඇණවුම් සහ බෙදාහැරීමට භාරදීම',
  'Customer Return Inspections': 'පාරිභෝගික ආපසු එවීම් පරීක්ෂණ',
  'Warehouse Quarantine Lots': 'ගබඩා නිරෝධායන කාණ්ඩ',
  'Inspect →': 'පරීක්ෂා කරන්න →',
  'Open Inspection →': 'පරීක්ෂණය විවෘත කරන්න →',
  'Inspect Lot →': 'කාණ්ඩය පරීක්ෂා කරන්න →',
  'Active Goals': 'සක්‍රිය ඉලක්ක',
  'Goal History': 'ඉලක්ක ඉතිහාසය',
};

const QC_PLACEHOLDER_SI: Record<string, string> = {
  'Search order BO-#, return RMA-#...': 'ඇණවුම් BO-#, ආපසු එවීම් RMA-# සොයන්න...',
  'Search order #, salon, seal ID...': 'ඇණවුම් අංකය, සැලෝන් හෝ මුද්‍රා අංකය සොයන්න...',
};

const origText = new WeakMap<Text, string>();
const origPlaceholder = new WeakMap<HTMLInputElement | HTMLTextAreaElement, string>();

function translateDom(root: HTMLElement, isSi: boolean) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode() as Text | null;
  while (node) {
    const raw = origText.get(node) ?? node.data;
    const trimmed = raw.trim();
    if (trimmed) {
      if (isSi) {
        const tr = QC_SI_MAP[trimmed];
        if (tr) {
          if (!origText.has(node)) origText.set(node, raw);
          const next = raw.replace(trimmed, tr);
          if (node.data !== next) node.data = next;
        }
      } else if (origText.has(node)) {
        const saved = origText.get(node)!;
        if (node.data !== saved) node.data = saved;
      }
    }
    node = walker.nextNode() as Text | null;
  }

  root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input[placeholder], textarea[placeholder]').forEach((el) => {
    const orig = origPlaceholder.get(el) ?? el.placeholder;
    if (isSi) {
      const tr = QC_PLACEHOLDER_SI[orig];
      if (tr) {
        if (!origPlaceholder.has(el)) origPlaceholder.set(el, orig);
        if (el.placeholder !== tr) el.placeholder = tr;
      }
    } else if (origPlaceholder.has(el)) {
      const saved = origPlaceholder.get(el)!;
      if (el.placeholder !== saved) el.placeholder = saved;
    }
  });
}

export function QcI18nBridge({ rootId = 'qc-workspace-root' }: { rootId?: string }) {
  const { locale } = useT();
  const pathname = usePathname();
  const isSi = locale === 'si';

  useEffect(() => {
    const root = document.getElementById(rootId);
    if (!root) return;
    translateDom(root, isSi);
    const observer = new MutationObserver(() => translateDom(root, isSi));
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [isSi, pathname, rootId]);

  return null;
}
