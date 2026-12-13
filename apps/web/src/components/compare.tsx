'use client';
/* eslint-disable @next/next/no-img-element */
import { MAX_COMPARE } from '@bossone/shared';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { useT } from '@/i18n/provider';
import { compareStore, useCompare, type CompareItem } from '@/lib/compare';
import { useShop } from './shop-context';
import { Icon } from './ui';

/** "Compare" toggle on product cards and the product page (H16). */
export function CompareButton({ item, variant = 'icon', className = '' }: { item: CompareItem; variant?: 'icon' | 'pill'; className?: string }) {
  const { t } = useT();
  const { toast } = useShop();
  const list = useCompare();
  const on = list.some((x) => x.id === item.id);
  const toggle = () => {
    if (on) return compareStore.remove(item.id);
    if (!compareStore.add(item)) toast(t('compare.full', { max: MAX_COMPARE }), 'info');
  };
  if (variant === 'pill') {
    return (
      <button
        type="button"
        onClick={toggle}
        aria-pressed={on}
        className={`ghost-btn btn-press inline-flex h-11 items-center gap-2 rounded-xl px-4 text-label-lg ${on ? '!border-brand-blue !text-brand-blue' : ''} ${className}`}
      >
        <Icon name={on ? 'check' : 'compare_arrows'} className="!text-[19px]" /> {on ? t('compare.added') : t('compare.add')}
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={on}
      aria-label={`${on ? t('compare.remove') : t('compare.add')}: ${item.name}`}
      title={on ? t('compare.remove') : t('compare.add')}
        className={`btn-press flex h-8 w-8 items-center justify-center rounded-full transition-[transform,color,background-color] duration-150 hover:scale-105 active:scale-95 ${on ? 'bg-brand-blue text-white' : 'text-on-surface'} ${className}`}
    >
      <Icon name={on ? 'check' : 'compare_arrows'} className="!text-[18px]" />
    </button>
  );
}

const HIDDEN_ON = ['/compare', '/checkout', '/login', '/register'];

/** Floating tray showing the products picked for comparison, on every shopping page. */
export function CompareTray() {
  const { t } = useT();
  const pathname = usePathname();
  const list = useCompare();
  const visible = list.length > 0 && !HIDDEN_ON.some((p) => pathname.startsWith(p));

  // Lift the toasts above the tray while it is shown.
  useEffect(() => {
    document.body.classList.toggle('has-compare', visible);
    return () => document.body.classList.remove('has-compare');
  }, [visible]);

  if (!visible) return null;
  return (
    <div className="compare-tray tray-in fixed inset-x-3 bottom-3 z-[60] mx-auto flex max-w-[860px] items-center gap-2 rounded-2xl p-2 sm:bottom-4" role="region" aria-label={t('compare.trayLabel')}>
      <span className="hidden shrink-0 items-center gap-1.5 rounded-xl bg-brand-blue px-3 py-2 text-[13px] font-bold text-white sm:inline-flex">
        <Icon name="compare_arrows" className="!text-[17px]" /> {t('compare.count', { count: list.length, max: MAX_COMPARE })}
      </span>
      <ul className="no-scrollbar flex min-w-0 flex-1 gap-2 overflow-x-auto" aria-live="polite" aria-relevant="additions removals">
        {list.map((x) => (
          <li key={x.id} className="chip-in flex shrink-0 items-center gap-2 rounded-xl bg-surface-container-lowest py-1 pl-1 pr-1.5 shadow-sm">
            <span className="thumb h-8 w-8 items-center justify-center overflow-hidden rounded-lg bg-white">
              {x.image ? <img src={x.image} alt="" className="h-full w-full object-contain" /> : <Icon name="inventory_2" className="!text-[16px] text-outline" />}
            </span>
            <span className="max-w-[140px] truncate text-[13px] font-semibold text-on-surface">{x.name}</span>
            <button type="button" onClick={() => compareStore.remove(x.id)} aria-label={`${t('compare.remove')}: ${x.name}`} className="flex h-7 w-7 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container hover:text-error">
              <Icon name="close" className="!text-[16px]" />
            </button>
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => compareStore.clear()} className="hidden shrink-0 px-2 text-[13px] font-semibold text-on-surface-variant hover:text-error md:block">
        {t('compare.clearAll')}
      </button>
      <Link
        href="/compare"
        className="btn-press inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-navy px-4 text-[13.5px] font-semibold text-white dark:bg-[#2f78db]"
      >
        <Icon name="visibility" className="!text-[18px]" /> {list.length < 2 ? t('compare.open') : t('compare.now')}
      </Link>
    </div>
  );
}
