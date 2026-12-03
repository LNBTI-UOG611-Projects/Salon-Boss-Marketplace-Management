'use client';

import type { DecisionItemDto, Permission } from '@bossone/shared';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { OwnerBoundary } from './boundary';
import { Icon } from '../icons';
import { Logo } from '../logo';
import { Portal, useOverlay } from '../overlay';
import { useShop } from '../shop-context';
import { ThemeToggle } from '../theme';
import { useOwnerQuery } from './data';
import { useOwnerT } from './i18n';
import { activeItem, OWNER_NAV, type NavGroup } from './nav';
import type { OwnerKey } from './i18n';

/**
 * What makes one staff workspace different from another: where its home is, what it may show, and
 * what the bell points at. Everything else — the glass rail, the animated backdrop, the top bar,
 * Ctrl+K and the mobile menu — is shared, so every workspace behaves the same way.
 */
export interface WorkspaceConfig {
  home: string;
  nav: NavGroup[];
  permission: Permission;
  /** Short role name under the person's name and in the breadcrumb. */
  roleLabel: OwnerKey;
  /** Chip beside the logo in the open sidebar. */
  chip: OwnerKey;
  /** Where the bell goes, and the label it announces. */
  alertHref: string;
  alertLabel: OwnerKey;
  /** Remembers the pinned sidebar separately per workspace. */
  storageKey: string;
}

export const OWNER_WORKSPACE: WorkspaceConfig = {
  home: '/owner',
  nav: OWNER_NAV,
  permission: 'owner.oversight',
  roleLabel: 'nav.mainOwner',
  chip: 'brand.hub',
  alertHref: '/owner/decisions',
  alertLabel: 'nav.decisions',
  storageKey: 'owner.sidebar.pinned',
};

/**
 * Frame of a staff workspace: glass sidebar, top bar and the page area.
 * It only shows the workspace to accounts that hold its permission; the API checks every request
 * again, so hiding the menu is a convenience, never the security.
 */
export function WorkspaceShell({ cfg, waiting = 0, children }: { cfg: WorkspaceConfig; waiting?: number; children: React.ReactNode }) {
  const { me } = useShop();
  const { t } = useOwnerT();
  const pathname = usePathname();

  if (me === null) return <GateScreen icon="progress_activity" spin text={t('gate.checking')} />;
  if (me === false)
    return (
      <GateScreen icon="lock" text={t('gate.signIn')}>
        <Link href={`/login?next=${encodeURIComponent(pathname)}`} className="owner-btn-primary btn-press inline-flex h-11 items-center gap-2 rounded-xl px-5 font-semibold">
          <Icon name="login" className="!text-[18px]" /> {t('gate.signInCta')}
        </Link>
      </GateScreen>
    );
  if (!me.permissions.includes(cfg.permission))
    return (
      <GateScreen icon="shield_person" text={t('gate.notOwner')}>
        <Link href="/workspace" className="owner-btn-primary btn-press inline-flex h-11 items-center gap-2 rounded-xl px-5 font-semibold">
          <Icon name="dashboard" className="!text-[18px]" /> {t('gate.toWorkspace')}
        </Link>
      </GateScreen>
    );
  return (
    <Frame cfg={cfg} waiting={waiting} name={me.fullName ?? me.email ?? ''}>
      {children}
    </Frame>
  );
}

/** The Owner workspace: the shell above with the Owner's own menu and decision count. */
export function OwnerShell({ children }: { children: React.ReactNode }) {
  const decisions = useOwnerQuery<DecisionItemDto[]>('/owner/decisions', { refreshMs: 60_000 });
  return (
    <WorkspaceShell cfg={OWNER_WORKSPACE} waiting={decisions.data?.length ?? 0}>
      {children}
    </WorkspaceShell>
  );
}

function Frame({ cfg, name, waiting, children }: { cfg: WorkspaceConfig; name: string; waiting: number; children: React.ReactNode }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [pinned, setPinned] = usePinnedSidebar(cfg.storageKey);

  useEffect(() => setMenuOpen(false), [pathname]);

  return (
    <div className="owner-shell">
      <div className="owner-backdrop" aria-hidden="true">
        <span />
        <span />
        <span />
        <i />
      </div>
      {/* Desktop: a slim icon rail that opens over the page when the pointer (or keyboard focus)
          reaches it. Pinning keeps it open and moves the page over. */}
      <div className={`owner-rail hidden lg:block ${pinned ? 'is-pinned' : ''}`}>
        <aside className="owner-side owner-side-rail" data-pinned={pinned ? 'true' : 'false'} aria-label="Staff workspace">
          <SideContent cfg={cfg} name={name} waiting={waiting} pinned={pinned} onPin={() => setPinned(!pinned)} />
        </aside>
      </div>
      <MobileMenu open={menuOpen} onClose={() => setMenuOpen(false)}>
        <SideContent cfg={cfg} name={name} waiting={waiting} />
      </MobileMenu>
      <div className="min-w-0 flex-1">
        <TopBar cfg={cfg} name={name} waiting={waiting} onMenu={() => setMenuOpen(true)} />
        <main id="owner-main" className="owner-main">
          <OwnerBoundary key={pathname}>{children}</OwnerBoundary>
        </main>
      </div>
    </div>
  );
}

/** Remembers whether the person pinned the sidebar open (this browser only). */
function usePinnedSidebar(key: string): [boolean, (v: boolean) => void] {
  const [pinned, setPinnedState] = useState(false);
  useEffect(() => {
    try {
      setPinnedState(window.localStorage.getItem(key) === '1');
    } catch {
      // storage unavailable: keep the default
    }
  }, [key]);
  const setPinned = (v: boolean) => {
    setPinnedState(v);
    try {
      window.localStorage.setItem(key, v ? '1' : '0');
    } catch {
      // ignore
    }
  };
  return [pinned, setPinned];
}

function SideContent({ cfg, name, waiting, pinned, onPin }: { cfg: WorkspaceConfig; name: string; waiting: number; pinned?: boolean; onPin?: () => void }) {
  const { t } = useOwnerT();
  const { signOut } = useShop();
  const pathname = usePathname();
  const current = activeItem(pathname, cfg.nav);
  return (
    <div className="flex h-full w-full flex-col">
      <div className="owner-side-head">
        <Link href={cfg.home} className="owner-brand" aria-label={t('nav.dashboard')}>
          <span className="owner-brand-mark">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/logo-mark.png" alt="" width={128} height={128} className="h-full w-full object-contain dark:hidden" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/logo-mark-dark.png" alt="" width={128} height={128} className="hidden h-full w-full object-contain dark:block" />
          </span>
          <span className="owner-brand-full">
            <Logo className="h-11 w-auto" />
            <span className="owner-chip">{t(cfg.chip)}</span>
          </span>
        </Link>
        {onPin && (
          <button type="button" onClick={onPin} className="owner-pin hdr-btn" aria-pressed={pinned} title={pinned ? t('brand.unpin') : t('brand.pin')} aria-label={pinned ? t('brand.unpin') : t('brand.pin')}>
            <Icon name="push_pin" filled={pinned} className="!text-[17px]" />
          </button>
        )}
      </div>
      <nav className="owner-scroll flex-1 overflow-y-auto overflow-x-hidden px-3 pb-4">
        {cfg.nav.map((group) => (
          <div key={group.label} className="mt-3 first:mt-1">
            <p className="owner-nav-group">
              <span>{t(group.label)}</span>
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const on = current?.href === item.href;
                return (
                  <li key={item.href}>
                    <Link href={item.href} aria-current={on ? 'page' : undefined} className={`owner-nav-item ${on ? 'is-on' : ''}`} title={t(item.label)}>
                      <span className="owner-nav-ic">
                        <Icon name={item.icon} filled={on} className="!text-[19px]" />
                        {item.href === cfg.alertHref && waiting > 0 && <span className="owner-nav-dot" aria-hidden />}
                      </span>
                      <span className="owner-nav-label">{t(item.label)}</span>
                      {item.href === cfg.alertHref && waiting > 0 && <span className="owner-count owner-nav-label">{waiting}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <div className="owner-user-card m-3 rounded-2xl p-2.5">
        <div className="flex items-center gap-3">
          <span className="owner-avatar">{(name || 'O').slice(0, 1).toUpperCase()}</span>
          <div className="owner-nav-label min-w-0 flex-1">
            <p className="truncate text-[13.5px] font-bold text-on-surface">{name}</p>
            <p className="flex items-center gap-1.5 text-[11.5px] text-on-surface-variant">
              <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-success-dot" /> {t(cfg.roleLabel)}
            </p>
          </div>
          <button type="button" onClick={() => void signOut()} title={t('brand.signOut')} aria-label={t('brand.signOut')} className="owner-nav-label hdr-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-on-surface-variant">
            <Icon name="logout" className="!text-[18px]" />
          </button>
        </div>
      </div>
    </div>
  );
}

function TopBar({ cfg, name, waiting, onMenu }: { cfg: WorkspaceConfig; name: string; waiting: number; onMenu: () => void }) {
  const { t, locale, setLocale } = useOwnerT();
  const pathname = usePathname();
  const current = activeItem(pathname, cfg.nav);
  const group = cfg.nav.find((g) => g.items.some((i) => i.href === current?.href));
  const [searching, setSearching] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearching(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <div className="owner-top">
      <button type="button" onClick={onMenu} aria-label={t('brand.menu')} className="hdr-btn flex h-10 w-10 items-center justify-center rounded-xl lg:hidden">
        <Icon name="menu" />
      </button>
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-[13px] font-semibold">
        <Link href={cfg.home} className="hidden text-on-surface-variant hover:text-brand-blue sm:inline">
          {t(cfg.roleLabel)}
        </Link>
        <Icon name="chevron_right" className="hidden !text-[16px] text-on-surface-variant sm:inline" />
        {group && current?.href !== cfg.home && (
          <>
            <span className="hidden text-on-surface-variant xl:inline">{t(group.label)}</span>
            <Icon name="chevron_right" className="hidden !text-[16px] text-on-surface-variant xl:inline" />
          </>
        )}
        <span className="truncate text-on-surface">{current ? t(current.label) : t('nav.dashboard')}</span>
      </nav>
      <button type="button" onClick={() => setSearching(true)} className="owner-search ml-auto hidden md:flex" aria-label={t('brand.search')}>
        <Icon name="search" className="!text-[17px]" />
        <span className="truncate">{t('brand.searchHint')}</span>
        <kbd>Ctrl K</kbd>
      </button>
      <div className="ml-auto flex items-center gap-1.5 md:ml-0">
        <button type="button" onClick={() => setSearching(true)} className="hdr-btn flex h-10 w-10 items-center justify-center rounded-xl md:hidden" aria-label={t('brand.search')}>
          <Icon name="search" className="!text-[19px]" />
        </button>
        <Link href="/" className="owner-top-link hidden md:inline-flex">
          <Icon name="storefront" className="!text-[17px]" /> {t('brand.viewStore')}
        </Link>
        <button type="button" onClick={() => void setLocale(locale === 'si' ? 'en' : 'si', { save: false })} className="hdr-btn flex h-10 min-w-10 items-center justify-center rounded-xl px-2.5 text-[13px] font-bold" aria-label={t('brand.language')}>
          {t('brand.language')}
        </button>
        <ThemeToggle variant="icon" />
        <Link href={cfg.alertHref} aria-label={t(cfg.alertLabel)} className="hdr-btn relative flex h-10 w-10 items-center justify-center rounded-xl">
          <Icon name={waiting > 0 ? 'notifications_active' : 'notifications'} className={`!text-[19px] ${waiting > 0 ? 'bell-ring' : ''}`} />
          {waiting > 0 && <span className="hdr-badge badge-pop">{waiting > 99 ? '99+' : waiting}</span>}
        </Link>
        <span className="owner-top-user hidden xl:flex">
          <span className="min-w-0 text-right leading-tight">
            <span className="block truncate text-[13px] font-bold text-on-surface">{name}</span>
            <span className="block text-[11px] font-semibold uppercase tracking-[0.05em] text-brand-blue dark:text-[#9cc2ff]">{t(cfg.roleLabel)}</span>
          </span>
          <span className="owner-avatar">{(name || 'O').slice(0, 1).toUpperCase()}</span>
        </span>
      </div>
      {searching && <QuickFind cfg={cfg} onClose={() => setSearching(false)} />}
    </div>
  );
}

/** Ctrl+K quick find: jump to any page in this workspace by name (English or Sinhala). */
function QuickFind({ cfg, onClose }: { cfg: WorkspaceConfig; onClose: () => void }) {
  const { t } = useOwnerT();
  const router = useRouter();
  const [q, setQ] = useState('');
  const [index, setIndex] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  useOverlay(true, onClose);
  const all = useMemo(() => cfg.nav.flatMap((g) => g.items.map((i) => ({ ...i, group: t(g.label), title: t(i.label) }))), [cfg.nav, t]);
  const term = q.trim().toLowerCase();
  const hits = term ? all.filter((i) => i.title.toLowerCase().includes(term) || i.group.toLowerCase().includes(term) || i.href.includes(term)) : all;
  useEffect(() => input.current?.focus(), []);
  useEffect(() => setIndex(0), [q]);
  const go = (href: string) => {
    onClose();
    router.push(href);
  };
  return (
    <Portal>
      <div className="fixed inset-0 z-[95] flex items-start justify-center px-3 pt-[12vh]">
        <button type="button" tabIndex={-1} aria-hidden className="overlay-in scrim absolute inset-0 cursor-default" onClick={onClose} />
        <div role="dialog" aria-modal="true" aria-label={t('brand.search')} className="modal-in owner-find relative w-full max-w-lg overflow-hidden rounded-3xl">
          <div className="flex items-center gap-3 border-b border-border/70 px-4">
            <Icon name="search" className="!text-[20px] text-brand-blue" />
            <input
              ref={input}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') (e.preventDefault(), setIndex((i) => Math.min(hits.length - 1, i + 1)));
                if (e.key === 'ArrowUp') (e.preventDefault(), setIndex((i) => Math.max(0, i - 1)));
                if (e.key === 'Enter' && hits[index]) go(hits[index].href);
              }}
              placeholder={t('brand.searchHint')}
              className="h-14 w-full bg-transparent text-[15px] text-on-surface placeholder:text-on-surface-variant focus:outline-none"
            />
            <kbd className="rounded-md bg-surface-container px-1.5 py-0.5 text-[11px] font-semibold text-on-surface-variant">Esc</kbd>
          </div>
          <ul className="owner-scroll max-h-[50vh] overflow-y-auto p-2" role="listbox">
            {hits.length === 0 && <li className="px-4 py-8 text-center text-[13.5px] text-on-surface-variant">{t('brand.searchNone')}</li>}
            {hits.map((h, i) => (
              <li key={h.href} role="option" aria-selected={i === index}>
                <button type="button" onMouseEnter={() => setIndex(i)} onClick={() => go(h.href)} className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition ${i === index ? 'bg-brand-blue/8 dark:bg-white/[0.06]' : ''}`}>
                  <span className="owner-icon-tile h-9 w-9 shrink-0">
                    <Icon name={h.icon} className="!text-[17px]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-on-surface">{h.title}</span>
                    <span className="block text-[12px] text-on-surface-variant">{h.group}</span>
                  </span>
                  {i === index && <Icon name="arrow_forward" className="!text-[16px] text-brand-blue" />}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Portal>
  );
}

function MobileMenu({ open, onClose, children }: { open: boolean; onClose: () => void; children: React.ReactNode }) {
  const { t } = useOwnerT();
  useOverlay(open, onClose);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] lg:hidden">
      <button type="button" tabIndex={-1} aria-hidden onClick={onClose} className="overlay-in scrim absolute inset-0" />
      <aside role="dialog" aria-modal="true" aria-label={t('brand.menu')} className="owner-side owner-side-mobile panel-in absolute inset-y-0 left-0 flex w-[86vw] max-w-[300px]">
        <button type="button" onClick={onClose} aria-label={t('brand.closeMenu')} className="hdr-btn absolute right-3 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-xl">
          <Icon name="close" className="!text-[18px]" />
        </button>
        {children}
      </aside>
    </div>
  );
}

function GateScreen({ icon, text, spin = false, children }: { icon: string; text: string; spin?: boolean; children?: React.ReactNode }) {
  return (
    <div className="flex min-h-[80vh] items-center justify-center px-4">
      <div className="glass-card rise-in flex max-w-md flex-col items-center gap-4 rounded-3xl p-8 text-center">
        <Logo className="h-14 w-auto" priority />
        <span className="owner-icon-tile h-12 w-12">
          <Icon name={icon} className={`!text-[22px] ${spin ? 'animate-spin' : ''}`} />
        </span>
        <p className="text-body-md text-on-surface-variant">{text}</p>
        {children}
      </div>
    </div>
  );
}
