'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';

/** Cards that get the lift and cursor light (styles in globals.css, "Motion"). */
const CARD = 'main article, main a.group';

/**
 * Adds the page motion with no changes to each page:
 * - header turns to glass and shows a gold progress line while scrolling
 * - the gold edge-light on cards follows the cursor
 * Card entrance animations are pure CSS (globals.css), so nothing can be left hidden.
 */
export function MotionLayer() {
  const pathname = usePathname();

  // Header state + reading progress.
  useEffect(() => {
    const root = document.documentElement;
    let frame = 0;
    const update = () => {
      frame = 0;
      const y = window.scrollY;
      const max = root.scrollHeight - window.innerHeight;
      root.toggleAttribute('data-scrolled', y > 8);
      root.style.setProperty('--scroll-progress', max > 0 ? Math.min(1, y / max).toFixed(4) : '0');
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      cancelAnimationFrame(frame);
    };
  }, [pathname]);

  // Cursor light on cards.
  useEffect(() => {
    if (!window.matchMedia('(hover: hover)').matches) return;
    const onMove = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest?.<HTMLElement>(CARD);
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${e.clientX - r.left}px`);
      el.style.setProperty('--my', `${e.clientY - r.top}px`);
    };
    document.addEventListener('pointermove', onMove, { passive: true });
    return () => document.removeEventListener('pointermove', onMove);
  }, []);

  return null;
}
