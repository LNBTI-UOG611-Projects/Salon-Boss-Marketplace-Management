import type { BrandSummaryDto } from '@bossone/shared';
import { Icon } from '../ui';

const TILE: Record<BrandSummaryDto['tileStyle'], string> = {
  DARK: 'bg-navy-deep text-secondary-container',
  NAVY: 'bg-navy text-secondary-container',
  LIGHT: 'bg-surface-container-highest text-primary',
};

/** Square monogram tile ("TP", "VM", ...). */
export function BrandTile({ brand, size = 48, caption }: { brand: BrandSummaryDto; size?: number; caption?: string }) {
  return (
    <span
      className={`flex shrink-0 flex-col items-center justify-center rounded-sm ${TILE[brand.tileStyle]}`}
      style={{ width: size, height: size }}
      aria-hidden
    >
      <span className="font-bold leading-none [font-family:var(--font-display)]" style={{ fontSize: Math.round(size * 0.42) }}>
        {brand.monogram}
      </span>
      {caption && <span className="mt-1.5 text-[11px] font-medium uppercase tracking-[0.08em] text-on-navy">{caption}</span>}
    </span>
  );
}
