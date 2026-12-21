'use client';

import type { ProductVariantDto } from '@bossone/shared';
import { useState } from 'react';
import { useT } from '@/i18n/provider';
import { qtyRules, canOrderNow, minimumOrderLabel } from '@/lib/wholesale';
import { useShop } from '../shop-context';
import { Icon } from '../ui';

/** Gold "Add" button that adds the minimum order quantity (home page cards). */
export function AddMoqButton({ variant, name }: { variant: ProductVariantDto; name: string }) {
  const { addToCart } = useShop();
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy || !canOrderNow(variant)}
      onClick={async () => {
        setBusy(true);
        await addToCart(variant.id, qtyRules(variant).min, name);
        setBusy(false);
      }}
      className="btn-press flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-center bg-gold text-label-lg text-on-gold hover:brightness-95 disabled:opacity-60"
      title={minimumOrderLabel(t, variant)}
    >
      <Icon name={busy ? 'progress_activity' : 'add_shopping_cart'} className={`!text-[18px] ${busy ? 'animate-spin' : ''}`} /> {t('product.addMoq', { count: qtyRules(variant).min })}
    </button>
  );
}
