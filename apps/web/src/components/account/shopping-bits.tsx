'use client';
/* eslint-disable @next/next/no-img-element */
import { LOW_STOCK_QTY, orderVariant, type ProductDto, type ProductVariantDto } from '@bossone/shared';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useT } from '@/i18n/provider';
import type { TKey } from '@/i18n/translate';
import { Icon } from '../ui';

/* ---------- Tabs shared by My Preferences, My Regular Products and Buy Again ---------- */

const SHOPPING_TABS: { href: string; key: TKey; icon: string }[] = [
  { href: '/account/preferences', key: 'prefs.tabPreferences', icon: 'tune' },
  { href: '/account/regular-products', key: 'accountNav.regular', icon: 'inventory_2' },
  { href: '/account/buy-again', key: 'accountNav.buyAgain', icon: 'replay' },
];

export function ShoppingTabs({ className = '' }: { className?: string }) {
  const { t } = useT();
  const pathname = usePathname();
  return (
    // Hidden on phones: the account tab bar above already links to these pages.
    <nav aria-label={t('accountNav.label')} className={`seg-track no-scrollbar hidden gap-1 overflow-x-auto rounded-2xl p-1 md:flex ${className}`}>
      {SHOPPING_TABS.map((tab) => {
        const on = pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={on ? 'page' : undefined}
            className={`seg-btn flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-[13.5px] font-semibold ${on ? 'seg-on' : ''}`}
          >
            <Icon name={tab.icon} className="!text-[17px]" /> {t(tab.key)}
          </Link>
        );
      })}
    </nav>
  );
}

export function Breadcrumbs({ current }: { current: string }) {
  const { t } = useT();
  return (
    <nav aria-label={t('accountNav.breadcrumb')} className="flex flex-wrap items-center gap-1 text-[13px] text-on-surface-variant">
      <Link href="/" className="hover:text-brand-blue">{t('accountNav.home')}</Link>
      <Icon name="chevron_right" className="!text-[15px]" />
      <Link href="/account" className="hover:text-brand-blue">{t('accountNav.myAccount')}</Link>
      <Icon name="chevron_right" className="!text-[15px]" />
      <span aria-current="page" className="font-semibold text-on-surface">{current}</span>
    </nav>
  );
}

/* ---------- Products ---------- */

export function ProductThumb({ product, size = 64 }: { product: ProductDto; size?: number }) {
  const src = product.imageUrls[0];
  return (
    <Link
      href={`/products/${product.id}`}
      className="thumb shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white"
      style={{ width: size, height: size }}
      tabIndex={-1}
      aria-hidden="true"
    >
      {src ? <img src={src} alt="" loading="lazy" className="h-full w-full object-contain p-1" /> : <Icon name="inventory_2" className="text-outline" />}
    </Link>
  );
}

/** Units the quantity counts: packs when the variant is sold by the pack. */
export function unitKey(v: Pick<ProductVariantDto, 'unitsPerPack'> | null): TKey {
  return v?.unitsPerPack ? 'regular.packs' : 'regular.units';
}

export function StockPill({ product, available }: { product: ProductDto; available: boolean }) {
  const { t } = useT();
  const v = orderVariant(product);
  if (!available) {
    const note = v?.restockNote;
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-error-container px-2 py-0.5 text-[11.5px] font-semibold text-on-error-container">
        <span className="h-1.5 w-1.5 rounded-full bg-error" /> {note ? t('regular.restockOn', { note }) : t('regular.unavailable')}
      </span>
    );
  }
  if (v && v.available <= LOW_STOCK_QTY) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-gold/25 px-2 py-0.5 text-[11.5px] font-semibold text-[#7a5200] dark:text-gold">
        <span className="h-1.5 w-1.5 rounded-full bg-gold" /> {t('regular.lowStock', { count: v.available })}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-success-container px-2 py-0.5 text-[11.5px] font-semibold text-success">
      <span className="h-1.5 w-1.5 rounded-full bg-success-dot" /> {t('regular.available')}
    </span>
  );
}

/**
 * − / number / + stepper. Typing is allowed; the value is checked against the minimum and the stock
 * when the field loses focus, so customers can clear the box and type a new number.
 */
export function QtyStepper({
  value,
  min,
  max,
  onChange,
  label,
  disabled,
  step = 1,
}: {
  value: number;
  min: number;
  max?: number;
  onChange: (n: number) => void;
  label: string;
  disabled?: boolean;
  /** Order increment: quantities go min, min + step, min + 2 x step ... */
  step?: number;
}) {
  const { t } = useT();
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const s = Math.max(1, step);
  const top = max !== undefined && max >= min ? min + Math.floor((max - min) / s) * s : undefined;
  const clamp = (n: number) => {
    const up = min + Math.ceil(Math.max(0, n - min) / s) * s;
    return top !== undefined ? Math.min(top, up) : up;
  };
  const commit = (raw: string) => {
    const n = Number.parseInt(raw, 10);
    const next = Number.isFinite(n) ? clamp(n) : value;
    setText(String(next));
    if (next !== value) onChange(next);
  };
  const atMax = top !== undefined && value >= top;
  return (
    <div className={`qty-step inline-flex h-10 items-center rounded-xl ${disabled ? 'opacity-50' : ''}`}>
      <button
        type="button"
        disabled={disabled || value <= min}
        onClick={() => onChange(Math.max(min, (clamp(value) === value ? value : clamp(value)) - s))}
        className="flex h-10 w-9 items-center justify-center rounded-l-xl text-on-surface hover:text-brand-blue disabled:opacity-35"
        aria-label={t('regular.decrease')}
      >
        <Icon name="remove" className="!text-[18px]" />
      </button>
      <input
        value={text}
        disabled={disabled}
        inputMode="numeric"
        aria-label={label}
        onChange={(e) => setText(e.target.value.replace(/\D/g, '').slice(0, 5))}
        onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && commit((e.target as HTMLInputElement).value)}
        className="h-full w-11 bg-transparent text-center text-[15px] font-bold text-on-surface outline-none tabular"
      />
      <button
        type="button"
        disabled={disabled || atMax}
        onClick={() => onChange(clamp(value + s))}
        className="flex h-10 w-9 items-center justify-center rounded-r-xl text-on-surface hover:text-brand-blue disabled:opacity-35"
        aria-label={t('regular.increase')}
      >
        <Icon name="add" className="!text-[18px]" />
      </button>
    </div>
  );
}

/** The "Min. order" cell text. */
export function minOrderLines(t: ReturnType<typeof useT>['t'], v: ProductVariantDto | null): [string, string] {
  if (!v) return ['—', ''];
  const first = v.moq <= 0 ? t('product.noMinimum') : v.unitsPerPack ? t('regular.minPacks', { count: v.moq }) : t('regular.minUnits', { count: v.moq });
  const second = v.unitsPerPack ? t('regular.packsOf', { count: v.unitsPerPack }) : v.packLabel ?? t('regular.singleUnits');
  const step = (v.orderIncrement ?? 1) > 1 ? (v.unitsPerPack ? t('product.stepPacks', { count: v.orderIncrement }) : t('product.stepUnits', { count: v.orderIncrement })) : null;
  return [first, step ? `${second} · ${step}` : second];
}
