'use client';

import { useEffect, useState } from 'react';
import { useT } from '@/i18n/provider';
import { Icon } from './ui';

/** [1, 2, 3, null, 18] style page list. */
export function pageList(current: number, total: number): (number | null)[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const set = new Set([1, 2, current - 1, current, current + 1, total - 1, total].filter((n) => n >= 1 && n <= total));
  const sorted = [...set].sort((a, b) => a - b);
  const out: (number | null)[] = [];
  sorted.forEach((n, i) => {
    if (i > 0 && n - sorted[i - 1] > 1) out.push(null);
    out.push(n);
  });
  return out;
}

/** Previous / page numbers / next. Hidden when everything fits on one page. */
export function Pager({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
  const { t } = useT();
  if (pages <= 1) return null;
  const btn = 'flex h-10 min-w-10 items-center justify-center rounded-xl px-3 text-[14px] font-semibold transition disabled:pointer-events-none disabled:opacity-35';
  return (
    <nav className="flex flex-wrap items-center gap-1.5" aria-label={t('catalog.pages')}>
      <button className={`${btn} pager-btn`} disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label={t('catalog.prevPage')}>
        <Icon name="chevron_left" className="!text-[18px]" />
      </button>
      {pageList(page, pages).map((n, i) =>
        n === null ? (
          <span key={`gap${i}`} className="px-1 text-on-surface-variant">
            …
          </span>
        ) : (
          <button
            key={n}
            className={`${btn} ${n === page ? 'pager-on' : 'pager-btn'}`}
            aria-current={n === page ? 'page' : undefined}
            aria-label={t('catalog.pageN', { n })}
            onClick={() => onPage(n)}
          >
            {n}
          </button>
        ),
      )}
      <button className={`${btn} pager-btn`} disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label={t('catalog.nextPage')}>
        <Icon name="chevron_right" className="!text-[18px]" />
      </button>
    </nav>
  );
}

/** The value, updated only after the user stops typing for `ms`. */
export function useDebounced<T>(value: T, ms = 350): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = window.setTimeout(() => setV(value), ms);
    return () => window.clearTimeout(id);
  }, [value, ms]);
  return v;
}
