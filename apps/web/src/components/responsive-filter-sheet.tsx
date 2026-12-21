'use client';

import { useRef, useState } from 'react';
import { useT } from '@/i18n/provider';
import { Icon } from './ui';
import { Portal, useOverlay } from './overlay';

/** Keeps the full filter controls available on wide layouts and moves advanced filters into a phone sheet. */
export function ResponsiveFilterSheet({
  children,
  activeCount,
  title,
  reset,
}: {
  children: React.ReactNode;
  activeCount: number;
  title: string;
  reset: () => void;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLElement | null>(null);
  const close = () => setOpen(false);
  useOverlay(open, close, { focus: panel, isolate: true });

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="hdr-btn relative inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-3 text-[13px] font-semibold text-on-surface md:hidden"
      >
        <Icon name="tune" className="!text-[18px]" /> {t('shopAll.filters')}
        {activeCount > 0 && <span className="inline-flex min-h-5 min-w-5 items-center justify-center rounded-full bg-brand-blue px-1 text-[11px] font-bold text-white">{activeCount}</span>}
      </button>
      <div className="hidden min-w-0 flex-wrap items-center gap-2 md:flex">{children}</div>
      {open && (
        <Portal>
          <div className="fixed inset-0 z-[90] md:hidden" role="presentation">
            <button type="button" className="overlay-in scrim absolute inset-0" onClick={close} aria-label={t('common.close')} />
            <section ref={panel} role="dialog" aria-modal="true" aria-labelledby="responsive-filter-title" className="sheet-in absolute inset-x-0 bottom-0 max-h-[min(78dvh,680px)] overflow-y-auto rounded-t-3xl border border-border bg-surface-container-lowest p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl">
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-outline/50" aria-hidden="true" />
              <header className="mb-4 flex items-center justify-between gap-3">
                <h2 id="responsive-filter-title" className="text-title-md font-bold text-on-surface">{title}</h2>
                <div className="flex items-center gap-2">
                  {activeCount > 0 && <button type="button" onClick={reset} className="min-h-10 px-2 text-label-md font-semibold text-brand-blue">{t('catalog.reset')}</button>}
                  <button type="button" onClick={close} aria-label={t('common.close')} className="hdr-btn flex h-10 w-10 items-center justify-center rounded-xl"><Icon name="close" /></button>
                </div>
              </header>
              <div className="grid gap-3">{children}</div>
              <button type="button" onClick={close} className="btn-press mt-4 flex h-11 w-full items-center justify-center rounded-xl bg-brand-blue text-label-lg font-semibold text-on-brand-blue">{t('shopAll.done')}</button>
            </section>
          </div>
        </Portal>
      )}
    </>
  );
}
