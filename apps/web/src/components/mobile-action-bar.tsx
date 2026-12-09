'use client';

/**
 * Phone-only bar fixed to the bottom of the screen with the total and the page's main action,
 * so a long cart or checkout never hides the next step. Desktop keeps the normal summary card.
 */
export function MobileActionBar({
  label,
  amount,
  note,
  children,
}: {
  label: string;
  amount: string;
  note?: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <div className="mobile-action-bar md:hidden" role="region" aria-label={label}>
        <div className="mx-auto flex max-w-xl items-center gap-3">
          <div className="min-w-0 shrink-0">
            <p className="text-[11.5px] font-semibold uppercase tracking-[0.05em] text-on-surface-variant">
              {label}
            </p>
            <p className="font-display text-[19px] font-bold leading-tight text-brand-blue tabular">
              {amount}
            </p>
            {note && <p className="truncate text-[11px] text-on-surface-variant">{note}</p>}
          </div>
          <div className="min-w-0 flex-1">{children}</div>
        </div>
      </div>
      {/* Keeps the end of the page clear of the bar. */}
      <div className="h-24 md:hidden" aria-hidden="true" />
    </>
  );
}
