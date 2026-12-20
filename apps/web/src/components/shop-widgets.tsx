'use client';

import { quantityProblem, type ProductVariantDto } from '@bossone/shared';
import { qtyRules } from '@/lib/wholesale';
import { useState } from 'react';
import { useT } from '@/i18n/provider';
import { useShop } from './shop-context';
import { Icon } from './ui';

/**
 * "-  3  +" stepper from the designs. Never goes below the MOQ or above the stock.
 * Typing is kept as a draft and applied on Enter or when leaving the box, so a half-typed number
 * ("1" on the way to "12") never reaches the cart.
 */
export function QtyStepper({
  value,
  onChange,
  min,
  max,
  step = 1,
  size = 'md',
  disabled = false,
  fullOnPhone = false,
}: {
  value: number;
  onChange: (n: number) => void;
  min: number;
  max: number;
  /** Stretch to the full width below the sm breakpoint (small product cards). */
  fullOnPhone?: boolean;
  /** Order increment: quantities go min, min + step, min + 2 x step ... */
  step?: number;
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
}) {
  const { t } = useT();
  const [draft, setDraft] = useState<string | null>(null);
  const h = size === 'sm' ? 'h-9' : size === 'md' ? 'h-10' : 'h-12';
  const w = size === 'lg' ? 'w-11' : 'w-9';
  const s = Math.max(1, step);
  // Highest allowed quantity on the min + step ladder.
  const top = max >= min ? min + Math.floor((max - min) / s) * s : min;
  const clamp = (n: number) => Math.min(Math.max(min + Math.ceil(Math.max(0, n - min) / s) * s, min), top);
  const commit = () => {
    if (draft === null) return;
    const n = Number(draft);
    setDraft(null);
    if (draft !== '' && Number.isFinite(n) && clamp(n) !== value) onChange(clamp(n));
  };
  return (
    <div className={`neu-group flex ${h} shrink-0 items-center rounded-xl p-1 text-on-surface ${fullOnPhone ? 'w-full justify-between sm:w-auto' : ''} ${disabled ? 'opacity-60' : ''}`}>
      <button type="button" aria-label={t('product.decrease')} disabled={disabled || value <= min} onClick={() => onChange(Math.max(min, clamp(value) === value ? value - s : clamp(value) - s))} className={`neu-pressed btn-press flex h-full ${w} items-center justify-center rounded-lg text-title-md disabled:opacity-40`}>
        −
      </button>
      <input
        aria-label={t('product.quantity')}
        inputMode="numeric"
        disabled={disabled}
        value={draft ?? String(value)}
        onChange={(e) => setDraft(e.target.value.replace(/\D/g, '').slice(0, 5))}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            commit();
          }
          if (e.key === 'Escape') setDraft(null);
        }}
        className={`${size === 'lg' ? 'w-14 text-title-md' : 'w-10 text-label-lg'} ${fullOnPhone ? 'min-w-0 flex-1 sm:flex-none' : ''} bg-transparent text-center tabular focus:outline-none`}
      />
      <button type="button" aria-label={t('product.increase')} disabled={disabled || value >= top} onClick={() => onChange(clamp(value + s))} className={`neu-pressed btn-press flex h-full ${w} items-center justify-center rounded-lg text-title-md disabled:opacity-40`}>
        +
      </button>
    </div>
  );
}

/** Quantity stepper + gold "Add to Cart" button, respecting MOQ and available stock. */
export function AddToCart({ variant, productName, label, compact = false }: { variant: ProductVariantDto; productName: string; label?: string; compact?: boolean }) {
  const { addToCart } = useShop();
  const { t } = useT();
  const rules = qtyRules(variant);
  const [qty, setQty] = useState(rules.min);
  const [busy, setBusy] = useState(false);
  const problem = quantityProblem(qty, variant.moq, variant.available, variant.orderIncrement);

  return (
    <div className="flex items-center gap-2">
      <QtyStepper value={qty} onChange={setQty} {...rules} size={compact ? 'sm' : 'md'} />
      <button
        type="button"
        disabled={busy || !!problem}
        title={problem ?? undefined}
        onClick={async () => {
          setBusy(true);
          const ok = await addToCart(variant.id, qty, productName);
          setBusy(false);
          if (ok) setQty(rules.min);
        }}
        className={`btn-press flex ${compact ? 'h-9' : 'h-10'} flex-1 items-center justify-center gap-1.5 rounded-xl bg-gold text-label-lg text-on-gold hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60`}
      >
        <Icon name={busy ? 'progress_activity' : 'add_shopping_cart'} className={`!text-[18px] ${busy ? 'animate-spin' : ''}`} />
        {label ?? t('product.addToCart')}
      </button>
    </div>
  );
}

/** Heart button that saves a product to the wishlist. */
export function WishlistButton({ productId, productName, className = '' }: { productId: string; productName: string; className?: string }) {
  const { wishlistIds, toggleWishlist } = useShop();
  const { t } = useT();
  const saved = wishlistIds.has(productId);
  return (
    <button
      type="button"
      onClick={() => toggleWishlist(productId, productName)}
      aria-pressed={saved}
      aria-label={`${saved ? t('product.saved') : t('product.save')}: ${productName}`}
      className={`btn-press flex h-8 w-8 items-center justify-center rounded-full transition-[color,transform,background-color] duration-150 ${saved ? 'scale-105 text-error' : 'text-on-surface hover:scale-105'} ${className}`}
    >
      <Icon name="favorite" filled={saved} className="!text-[19px]" />
    </button>
  );
}

/** Out-of-stock action: saves the product so the customer can find it when it is back. */
export function NotifyButton({ productId, productName, label }: { productId: string; productName: string; label?: string }) {
  const { wishlistIds, toggleWishlist } = useShop();
  const { t } = useT();
  const saved = wishlistIds.has(productId);
  return (
    <button
      type="button"
      onClick={() => !saved && toggleWishlist(productId, productName)}
      className="btn-press flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-surface-container text-label-lg text-on-surface hover:bg-surface-container-high"
    >
      <Icon name={saved ? 'check' : 'notifications'} className="!text-[18px]" />
      {saved ? t('product.saved') : (label ?? t('product.notifyMe'))}
    </button>
  );
}
