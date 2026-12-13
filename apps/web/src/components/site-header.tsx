'use client';

import { formatLkr, primaryVariant, type Paginated, type ProductDto, type ProductFacetsDto, type UnreadCountsDto } from '@bossone/shared';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { staffHome } from '@/lib/staff-home';
import { useT } from '@/i18n/provider';
import type { TKey } from '@/i18n/translate';
import { apiFetch } from '@/lib/api';
import { LanguageSelector } from './language-selector';
import { Logo } from './logo';
import { useShop } from './shop-context';
import { ThemeToggle } from './theme';
import { Portal, useOverlay } from './overlay';
import { Icon } from './ui';

/** Guests: browse the catalogue. */
const GUEST_NAV: { href: string; key: TKey; icon: string }[] = [
  { href: '/', key: 'nav.shop', icon: 'storefront' },
  { href: '/categories', key: 'nav.categories', icon: 'category' },
  { href: '/brands', key: 'nav.brands', icon: 'workspace_premium' },
  { href: '/help-desk', key: 'nav.support', icon: 'support_agent' },
];

/** Signed-in customers (designs H01-H06): their picks, the full shop, their orders and help. */
const CUSTOMER_NAV: { href: string; key: TKey; icon: string }[] = [
  { href: '/', key: 'nav.myPicks', icon: 'sparkle' },
  { href: '/products', key: 'nav.shopAll', icon: 'storefront' },
  { href: '/orders', key: 'nav.myOrders', icon: 'receipt_long' },
  { href: '/help-desk', key: 'nav.customerHelp', icon: 'support_agent' },
];

/** Pages that already send the visitor to sign in should not loop back to themselves. */
export const AUTH_PAGES = [
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/verify-contact',
];

let searchFacetsCache: ProductFacetsDto | null = null;
let searchFacetsRequest: Promise<ProductFacetsDto> | null = null;
let searchRecommendationsCache: ProductDto[] | null = null;
let searchRecommendationsRequest: Promise<ProductDto[]> | null = null;

function loadSearchFacets() {
  if (searchFacetsCache) return Promise.resolve(searchFacetsCache);
  if (!searchFacetsRequest) {
    searchFacetsRequest = apiFetch<ProductFacetsDto>('/products/facets')
      .then((facets) => (searchFacetsCache = facets))
      .finally(() => { searchFacetsRequest = null; });
  }
  return searchFacetsRequest;
}

function loadSearchRecommendations() {
  if (searchRecommendationsCache) return Promise.resolve(searchRecommendationsCache);
  if (!searchRecommendationsRequest) {
    searchRecommendationsRequest = apiFetch<Paginated<ProductDto>>('/products?pageSize=4')
      .then((page) => (searchRecommendationsCache = page.items))
      .finally(() => { searchRecommendationsRequest = null; });
  }
  return searchRecommendationsRequest;
}

/**
 * Shared customer navigation, used on every customer page.
 * A floating glass bar: neumorphic track for the links, a clay pill for the current page,
 * soft round icon buttons and clay call-to-action buttons.
 */
export function SiteHeader() {
  const pathname = usePathname();
  const { t } = useT();
  const { me, isCustomer, verified, cart, wishlistIds, openDrawer, signOut } = useShop();
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const accountMenu = useRef<HTMLDivElement>(null);
  const accountTrigger = useRef<HTMLButtonElement>(null);
  const searchTrigger = useRef<HTMLButtonElement>(null);
  const closeSearch = () => {
    setSearchOpen(false);
    window.requestAnimationFrame(() => searchTrigger.current?.focus({ preventScroll: true }));
  };

  useEffect(() => {
    setMenuOpen(false);
    setMobileNav(false);
    setSearchOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen(true);
        window.setTimeout(() => {
          [...document.querySelectorAll<HTMLInputElement>('[data-global-search="true"]')]
            .find((element) => element.getClientRects().length > 0)?.focus();
        }, 0);
      }
      if (event.key === 'Escape') setSearchOpen(false);
    };
    document.addEventListener('keydown', onShortcut);
    return () => document.removeEventListener('keydown', onShortcut);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (
        e instanceof KeyboardEvent
          ? e.key === 'Escape'
          : !accountMenu.current?.contains(e.target as Node)
      ) {
        setMenuOpen(false);
        if (e instanceof KeyboardEvent) accountTrigger.current?.focus({ preventScroll: true });
      }
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [menuOpen]);

  // New replies from the team: a small count on My Orders (order chats) and Customer Help (requests).
  const [unread, setUnread] = useState<UnreadCountsDto>({ orders: 0, support: 0 });
  useEffect(() => {
    if (!isCustomer) return;
    let alive = true;
    const load = () =>
      document.visibilityState === 'visible' &&
      apiFetch<UnreadCountsDto>('/support/unread')
        .then((u) => alive && setUnread(u))
        .catch(() => undefined);
    load();
    const id = window.setInterval(load, 60_000);
    window.addEventListener('bossone:unread-changed', load);
    return () => {
      alive = false;
      window.clearInterval(id);
      window.removeEventListener('bossone:unread-changed', load);
    };
  }, [isCustomer, pathname]);
  // Unread notifications for the bell. The notification page announces changes with an event.
  const [notices, setNotices] = useState(0);
  useEffect(() => {
    if (!isCustomer) return;
    let alive = true;
    const load = () =>
      document.visibilityState === 'visible' &&
      apiFetch<{ unread: number }>('/notifications/unread')
        .then((u) => alive && setNotices(u.unread))
        .catch(() => undefined);
    const set = (e: Event) => {
      const n = (e as CustomEvent<{ unread?: number }>).detail?.unread;
      if (typeof n === 'number') setNotices(n);
      else load();
    };
    load();
    const id = window.setInterval(load, 60_000);
    window.addEventListener('bossone:notifications-changed', set);
    document.addEventListener('visibilitychange', load);
    return () => {
      alive = false;
      window.clearInterval(id);
      window.removeEventListener('bossone:notifications-changed', set);
      document.removeEventListener('visibilitychange', load);
    };
  }, [isCustomer]);

  const badgeFor = (href: string) =>
    href === '/orders' ? unread.orders : href === '/help-desk' ? unread.support : 0;

  const NAV = isCustomer ? CUSTOMER_NAV : GUEST_NAV;
  const isActive = (href: string) =>
    href === '/'
      ? pathname === '/'
      : pathname.startsWith(href) ||
        (href === '/categories' && pathname.startsWith('/products')) ||
        (href === '/products' &&
          (pathname.startsWith('/categories') || pathname.startsWith('/brands')));
  const next = AUTH_PAGES.some((p) => pathname.startsWith(p))
    ? ''
    : `?next=${encodeURIComponent(pathname)}`;
  const accountLinks: [string, TKey, string][] = isCustomer
    ? [
        ['/account', 'accountNav.profile', 'person'],
        ['/account/preferences', 'accountNav.preferences', 'tune'],
      ]
    : // Staff see their own workspace only. staffHome owns the mapping; an account
      // with no web workspace (a Deliverer) gets /no-access, never another role's.
      me
      ? (
          {
            '/owner': [['/owner', 'nav.ownerWorkspace', 'shield_person']],
            '/stock': [['/stock', 'nav.warehouseWorkspace', 'warehouse']],
            '/qc': [['/qc', 'nav.qcWorkspace', 'fact_check']],
            '/accountant': [['/accountant', 'nav.accountantWorkspace', 'account_balance']],
            '/service': [['/service', 'nav.serviceWorkspace', 'support_agent']],
            '/no-access': [['/no-access', 'noAccess.title', 'phonelink']],
          } as Record<string, [string, TKey, string][]>
        )[staffHome(me.permissions)]
      : [];
  const cartCount = cart?.count ?? 0;
  const firstName = me ? (me.fullName?.split(' ')[0] ?? t('nav.myAccount')) : '';

  return (
    <header className="site-header sticky top-0 z-40 px-2 pt-2 md:px-4 md:pt-3">
      <div className="hdr-bar mx-auto max-w-[1312px] rounded-[20px]">
        <div className="flex h-16 items-center gap-2 px-2.5 md:gap-4 md:px-4">
          <button
            className="hdr-btn hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl text-on-surface md:flex xl:hidden"
            aria-label={mobileNav ? t('nav.closeMenu') : t('nav.openMenu')}
            aria-expanded={mobileNav}
            onClick={() => setMobileNav((o) => !o)}
          >
            <Icon name={mobileNav ? 'close' : 'menu'} />
          </button>

          <Link
            href="/"
            className="logo-link flex shrink-0 items-center"
            aria-label={t('nav.homeLabel')}
          >
            <Logo className="h-10 w-auto md:h-11" priority />
          </Link>

          <nav
            className="hidden min-w-0 flex-1 items-center justify-center gap-1 xl:flex"
            aria-label={t('nav.main')}
          >
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive(item.href) ? 'page' : undefined}
                className="hdr-link relative whitespace-nowrap rounded-xl px-3.5 py-2 text-[14.5px]"
              >
                {t(item.key)}
                {badgeFor(item.href) > 0 && (
                  <span
                    className="nav-unread"
                    aria-label={t('nav.newReplies', { count: badgeFor(item.href) })}
                  >
                    {badgeFor(item.href)}
                  </span>
                )}
              </Link>
            ))}
          </nav>

          <div className="ml-auto flex shrink-0 items-center gap-1 md:gap-1.5 xl:ml-0">
            <button
              ref={searchTrigger}
              onClick={() => setSearchOpen((o) => !o)}
              className="hdr-btn flex h-10 w-10 items-center justify-center rounded-xl text-on-surface"
              aria-label={t('nav.search')}
              aria-expanded={searchOpen}
            >
              <Icon name={searchOpen ? 'close' : 'search'} />
            </button>

            <button
              onClick={() => openDrawer('wishlist')}
              className="hdr-btn relative hidden h-10 w-10 items-center justify-center rounded-xl text-on-surface sm:flex"
              aria-label={t('nav.wishlist')}
            >
              <Icon
                name="favorite"
                filled={wishlistIds.size > 0}
                className={wishlistIds.size > 0 ? 'text-[#e0457b]' : ''}
              />
              {wishlistIds.size > 0 && (
                <span
                  key={wishlistIds.size}
                  className="hdr-badge bg-[#e0457b] text-white badge-pop"
                >
                  {wishlistIds.size}
                </span>
              )}
            </button>

            {isCustomer && (
              <Link
                href="/account/notifications"
                className={`hdr-btn relative flex h-10 w-10 items-center justify-center rounded-xl text-on-surface ${pathname.startsWith('/account/notifications') ? 'is-active' : ''}`}
                aria-label={t('notify.bellLabel', { count: notices })}
              >
                <Icon
                  name={notices > 0 ? 'notifications_active' : 'notifications'}
                  filled={notices > 0}
                  className={notices > 0 ? 'bell-ring text-brand-blue' : ''}
                />
                {notices > 0 && (
                  <span key={notices} className="hdr-badge bg-error text-white badge-pop">
                    {notices > 99 ? '99+' : notices}
                  </span>
                )}
              </Link>
            )}

            <button
              onClick={() => openDrawer('cart')}
              className="hdr-btn relative hidden h-10 w-10 items-center justify-center rounded-xl text-on-surface md:flex"
              aria-label={t('nav.cartCount', { count: cartCount })}
            >
              <Icon
                name="shopping_bag"
                filled={cartCount > 0}
                className={cartCount > 0 ? 'text-brand-blue' : ''}
              />
              {cartCount > 0 && (
                <span
                  key={cartCount}
                  className="hdr-badge bg-brand-blue text-on-brand-blue badge-pop"
                >
                  {cartCount}
                </span>
              )}
            </button>

            <LanguageSelector className="mobile-header-language flex xl:hidden" />
            <ThemeToggle variant="icon" className="mobile-header-theme flex xl:hidden" />
            <LanguageSelector className="hidden xl:block" />
            <ThemeToggle variant="icon" className="hidden xl:flex" />

            <span className="hdr-sep mx-1 hidden h-6 w-px md:block" aria-hidden />

            {me ? (
              <div className="relative" ref={accountMenu}>
                <button
                  ref={accountTrigger}
                  onClick={() => setMenuOpen((o) => !o)}
                  className="hdr-btn flex h-11 items-center gap-2.5 rounded-xl py-1 pl-1 pr-1 text-on-surface md:pr-2.5"
                  aria-label={t('nav.accountMenu')}
                  aria-expanded={menuOpen}
                >
                  <span className="hdr-avatar flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] text-[14px] font-bold">
                    {firstName ? (
                      firstName.charAt(0).toUpperCase()
                    ) : (
                      <Icon name="person" className="!text-[18px]" />
                    )}
                  </span>
                  <span className="hidden min-w-0 text-left leading-tight md:block">
                    <span className="block max-w-[130px] truncate text-[14px] font-semibold">
                      {firstName}
                    </span>
                    {isCustomer && (
                      <span
                        className={`flex items-center gap-1 whitespace-nowrap text-[11px] font-medium ${verified ? 'text-secondary' : 'text-on-surface-variant'}`}
                      >
                        {verified && <Icon name="verified" filled className="!text-[12px]" />}
                        {verified ? t('nav.verifiedPro') : t('nav.salonAccount')}
                      </span>
                    )}
                  </span>
                  <Icon
                    name="expand_more"
                    className={`hidden !text-[18px] text-on-surface-variant transition-transform md:block ${menuOpen ? 'rotate-180' : ''}`}
                  />
                </button>
                {menuOpen && (
                  <div className="hdr-pop menu-pop absolute right-0 top-[52px] max-h-[calc(100dvh-84px)] w-72 overflow-y-auto overscroll-contain rounded-2xl p-2">
                    <div className="mb-1 flex items-center gap-3 rounded-xl bg-surface-container p-3">
                      <span className="hdr-avatar flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[15px] font-bold">
                        {(me.fullName ?? me.email ?? '?').charAt(0).toUpperCase()}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-label-lg text-on-surface">
                          {me.fullName ?? me.email}
                        </span>
                        <span className="block truncate text-body-sm text-on-surface-variant">
                          {me.email}
                        </span>
                        {verified && (
                          <span className="mt-1 inline-flex items-center gap-1 text-label-sm text-secondary">
                            <Icon name="verified" filled className="!text-[13px]" />{' '}
                            {t('nav.verifiedPro')}
                          </span>
                        )}
                      </span>
                    </div>
                    {accountLinks.map(([href, key, icon]) => (
                      <Link
                        key={href}
                        href={href}
                        className="menu-item flex items-center gap-3 rounded-xl px-3 py-2.5 text-body-md text-on-surface"
                      >
                        <Icon name={icon} className="!text-[19px] text-on-surface-variant" />
                        {t(key)}
                      </Link>
                    ))}
                    <div className="my-1 h-px bg-border/70" />
                    <button
                      onClick={signOut}
                      className="menu-item flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-body-md text-error"
                    >
                      <Icon name="logout" className="!text-[19px]" />
                      {t('nav.signOut')}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <>
                <Link
                  href={`/login${next}`}
                  className="hdr-btn hidden h-10 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-[14.5px] font-semibold text-on-surface md:flex"
                >
                  <Icon name="login" className="!text-[18px]" />
                  {t('nav.signIn')}
                </Link>
                <Link
                  href={`/register${next}`}
                  className="hdr-cta hidden h-10 items-center gap-1.5 whitespace-nowrap rounded-xl px-4 text-[14.5px] font-semibold sm:flex"
                >
                  <Icon name="person_add" className="hdr-cta-ic !text-[18px]" />
                  {t('nav.createAccount')}
                </Link>
                <Link
                  href={`/login${next}`}
                  className="hdr-btn flex h-10 w-10 items-center justify-center rounded-xl text-on-surface sm:hidden"
                  aria-label={t('nav.signIn')}
                >
                  <Icon name="login" />
                </Link>
              </>
            )}
          </div>
        </div>

      </div>

      {searchOpen && <Portal><SearchPanel onClose={closeSearch} /></Portal>}

      {mobileNav && (
        <nav
          className="hdr-pop menu-pop mx-auto mt-2 max-w-[1312px] rounded-[20px] p-3 xl:hidden"
          aria-label={t('nav.main')}
        >
          <div className="grid gap-0.5">
            {NAV.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className="mobile-link flex items-center gap-3 rounded-xl px-3 py-3 text-body-lg text-on-surface"
                >
                  <Icon name={item.icon} filled={active} className="!text-[20px]" />
                  {t(item.key)}
                </Link>
              );
            })}
            {isCustomer && (
              <Link
                href="/cart"
                className="mobile-link flex items-center gap-3 rounded-xl px-3 py-3 text-body-lg text-on-surface"
              >
                <Icon name="shopping_bag" className="!text-[20px]" />
                {t('nav.myCart')}
                <span className="ml-auto rounded-full bg-brand-blue px-2 py-0.5 text-label-sm text-on-brand-blue">
                  {cartCount}
                </span>
              </Link>
            )}
            <button
              onClick={() => openDrawer('wishlist')}
              className="mobile-link flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-body-lg text-on-surface sm:hidden"
            >
              <Icon name="favorite" className="!text-[20px]" />
              {t('nav.wishlist')}
            </button>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-border/70 px-1 pt-4">
            <LanguageSelector variant="segmented" />
            <ThemeToggle label={t('theme.darkMode')} />
          </div>
          {!me && (
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Link
                href={`/login${next}`}
                className="hdr-ghost flex h-12 items-center justify-center gap-2 rounded-xl text-label-lg text-on-surface"
              >
                <Icon name="login" className="!text-[18px]" />
                {t('nav.signIn')}
              </Link>
              <Link
                href={`/register${next}`}
                className="hdr-cta flex h-12 items-center justify-center gap-2 rounded-xl text-label-lg"
              >
                <Icon name="person_add" className="hdr-cta-ic !text-[18px]" />
                {t('nav.createAccount')}
              </Link>
            </div>
          )}
        </nav>
      )}
    </header>
  );
}

/** Glass search panel under the header with live product suggestions. */
function SearchPanel({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const { t } = useT();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ProductDto[] | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  const [active, setActive] = useState(-1);
  const [searchError, setSearchError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [facets, setFacets] = useState<ProductFacetsDto | null>(null);
  const [recommendations, setRecommendations] = useState<ProductDto[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const idPrefix = 'global';
  useOverlay(true, onClose, { focus: dialog, isolate: true });

  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem('bossone-recent-searches') ?? '[]');
      setRecent(Array.isArray(saved) ? saved.filter((value): value is string => typeof value === 'string').slice(0, 5) : []);
    } catch {
      setRecent([]);
    }
    input.current?.focus();
    const timer = window.setTimeout(() => input.current?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadSearchRecommendations()
      .then((items) => { if (!cancelled) setRecommendations(items); })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadSearchFacets().then((value) => { if (!cancelled) setFacets(value); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const q = query.trim();
    setActive(-1);
    setSearchError(false);
    if (q.length < 2) {
      setResults(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const page = await apiFetch<Paginated<ProductDto>>(
          `/products?q=${encodeURIComponent(q)}&pageSize=5`,
        );
        if (!cancelled) setResults(page.items);
      } catch {
        if (!cancelled) {
          setResults(null);
          setSearchError(true);
        }
      }
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, retry]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const q = query.trim();
    remember(q);
    if (active >= 0 && results?.[active]) {
      router.push(`/products/${results[active].id}`);
      onClose();
      return;
    }
    router.push(q ? `/products?q=${encodeURIComponent(q)}` : '/products');
    onClose();
  }

  function remember(q: string) {
    if (q) {
      const nextRecent = [q, ...recent.filter((term) => term.toLowerCase() !== q.toLowerCase())].slice(0, 5);
      setRecent(nextRecent);
      try {
        localStorage.setItem('bossone-recent-searches', JSON.stringify(nextRecent));
      } catch {
        // Search remains usable when storage is unavailable.
      }
    }
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-navy/45 p-0 backdrop-blur-[3px] md:items-start md:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="global-search-title" tabIndex={-1} className="search-dialog w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-border bg-surface-container-lowest shadow-2xl md:mt-[8vh] md:rounded-3xl" style={{ maxHeight: 'min(86dvh, 760px)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <div className="px-3 py-3 md:px-5 md:py-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id="global-search-title" className="text-label-lg text-on-surface">{t('nav.search')}</h2>
          <button type="button" onClick={onClose} className="hdr-btn flex h-10 w-10 items-center justify-center rounded-xl text-on-surface-variant" aria-label={t('common.close')}><Icon name="close" /></button>
        </div>
        <form
          onSubmit={submit}
          role="search"
          className="search-well flex h-12 items-center gap-2 rounded-xl pl-4 focus-within:ring-4 focus-within:ring-brand-blue/15"
        >
          <Icon name="search" className="text-on-surface-variant" />
          <input
            ref={input}
            data-global-search="true"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                onClose();
              }
              if (e.key === 'ArrowDown' && results?.length) { e.preventDefault(); setActive((i) => (i + 1) % results.length); }
              if (e.key === 'ArrowUp' && results?.length) { e.preventDefault(); setActive((i) => i <= 0 ? results.length - 1 : i - 1); }
            }}
            placeholder={t('nav.searchPlaceholder')}
            aria-label={t('nav.search')}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={Boolean(results?.length)}
            aria-controls={results?.length ? `global-search-results-${idPrefix}` : undefined}
            aria-activedescendant={active >= 0 ? `global-search-option-${idPrefix}-${active}` : undefined}
            className="min-w-0 flex-1 bg-transparent text-body-lg text-on-surface placeholder:text-text-muted focus:outline-none"
          />
          {query && (
            <button type="button" onClick={() => { setQuery(''); setResults(null); input.current?.focus(); }} aria-label={t('common.clear')} className="hdr-btn flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-on-surface-variant">
              <Icon name="close" className="!text-[18px]" />
            </button>
          )}
          <button
            type="submit"
            className="btn-press m-1 h-10 rounded-xl bg-brand-blue px-4 text-label-lg text-on-brand-blue"
          >
            {t('nav.searchSubmit')}
          </button>
        </form>
        {query.trim().length === 0 && (recent.length > 0 || recommendations.length > 0) && (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {recent.length > 0 && <div aria-label={t('nav.recentSearches')}>
              <div className="mb-2 flex items-center justify-between gap-2"><span className="text-label-sm text-on-surface-variant">{t('nav.recentSearches')}</span><button type="button" onClick={() => { setRecent([]); try { localStorage.removeItem('bossone-recent-searches'); } catch { /* Search remains usable without storage. */ } }} className="text-label-sm text-brand-blue">{t('common.clear')}</button></div>
              <div className="flex flex-wrap gap-2">{recent.map((term) => <button key={term} type="button" onClick={() => setQuery(term)} className="rounded-full border border-border bg-surface-container px-3 py-1.5 text-body-sm text-on-surface hover:border-brand-blue">{term}</button>)}</div>
            </div>}
            {recommendations.length > 0 && <div>
              <p className="mb-2 text-label-sm text-on-surface-variant">{t('nav.recommendedProducts')}</p>
              <ul className="grid gap-1">{recommendations.map((product) => <li key={product.id}><Link href={`/products/${product.id}`} onClick={onClose} className="flex min-h-14 items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-surface-container"><span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface-container">{product.imageUrls[0] ? <img src={product.imageUrls[0]} alt="" className="h-full w-full object-contain" /> : <Icon name="inventory_2" />}</span><span className="min-w-0 flex-1"><span className="block truncate text-body-sm font-medium text-on-surface">{product.name}</span><span className="block truncate text-label-sm text-on-surface-variant">{product.brand?.name ?? product.typeLabel}</span></span>{primaryVariant(product)?.price != null && <span className="shrink-0 text-label-sm font-semibold text-brand-blue">{formatLkr(primaryVariant(product)!.price!)}</span>}</Link></li>)}</ul>
            </div>}
          </div>
        )}
        {results && (
          <div className="mt-2 overflow-hidden rounded-xl border border-border bg-surface-container-lowest" aria-label={t('nav.search')}>
            {results.length === 0 ? (
              <p className="px-4 py-3 text-body-md text-on-surface-variant">
                {t('nav.searchNoResults', { query: query.trim() })}
              </p>
            ) : (
              <ul id={`global-search-results-${idPrefix}`} role="listbox" aria-label={t('nav.search')}>
                {results.map((p, index) => (
                  <li
                    key={p.id}
                      id={`global-search-option-${idPrefix}-${index}`}
                      role="option"
                      aria-selected={active === index}
                      onMouseEnter={() => setActive(index)}
                      onClick={() => { remember(query.trim()); router.push(`/products/${p.id}`); onClose(); }}
                      className={`min-h-[68px] cursor-pointer transition-colors ${active === index ? 'bg-surface-container' : 'hover:bg-surface-container'}`}
                    >
                    <div className="flex min-h-[68px] items-center gap-3 px-3 py-2.5">
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface-container">
                        {p.imageUrls[0] ? <img src={p.imageUrls[0]} alt="" className="h-full w-full object-contain" /> : <Icon name="inventory_2" className="text-outline" />}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-label-sm uppercase text-on-surface-variant">
                          {p.brand?.name ?? p.typeLabel}
                        </span>
                        <span className="block truncate text-body-md text-on-surface">
                          {p.name}
                        </span>
                        {primaryVariant(p)?.price != null && <span className="block text-label-sm font-semibold text-brand-blue">{formatLkr(primaryVariant(p)!.price!)}</span>}
                      </span>
                      <Icon name="arrow_forward" className="ml-auto !text-[18px] text-brand-blue" />
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {results.length > 0 && <button type="button" onClick={submit} className="w-full border-t border-border px-4 py-3 text-left text-label-lg text-brand-blue hover:bg-surface-container">{t('nav.searchAll', { query: query.trim() })}</button>}
          </div>
        )}
        {searchError && (
          <div role="alert" className="mt-2 flex items-center justify-between gap-3 rounded-xl border border-error/20 bg-error-container/40 px-4 py-3 text-body-sm text-on-error-container">
            <span>{t('common.networkError')}</span>
            <button type="button" onClick={() => { setSearchError(false); setRetry((value) => value + 1); }} className="shrink-0 font-semibold underline">{t('common.retry')}</button>
          </div>
        )}
        {query.trim().length >= 2 && facets && (
          <div className="mt-2 flex flex-wrap gap-2" aria-label={t('nav.search')}>
            {facets.brands.filter((item) => item.name.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 2).map((brand) => (
              <Link key={`brand-${brand.slug}`} href={`/brands/${brand.slug}`} onClick={onClose} className="rounded-full border border-border px-3 py-1.5 text-body-sm text-on-surface hover:border-brand-blue">{brand.name} · {t('nav.brands')}</Link>
            ))}
            {facets.categories.filter((item) => item.name.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 2).map((category) => (
              <Link key={`category-${category.slug}`} href={`/categories/${category.slug}`} onClick={onClose} className="rounded-full border border-border px-3 py-1.5 text-body-sm text-on-surface hover:border-brand-blue">{category.name} · {t('nav.categories')}</Link>
            ))}
          </div>
        )}
      </div>
      </div>
    </div>
  );
}
