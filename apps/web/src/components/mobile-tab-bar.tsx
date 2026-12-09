'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useT } from '@/i18n/provider';
import type { TKey } from '@/i18n/translate';
import { useShop } from './shop-context';
import { AUTH_PAGES } from './site-header';
import { Icon } from './ui';

interface Tab {
  key: TKey;
  icon: string;
  href?: string;
  /** Extra paths that count as this tab. */
  match?: string[];
}

const CUSTOMER_TABS: Tab[] = [
  { key: 'tabs.home', icon: 'sparkle', href: '/' },
  {
    key: 'tabs.shop',
    icon: 'storefront',
    href: '/products',
    match: ['/categories', '/brands', '/compare'],
  },
  { key: 'tabs.orders', icon: 'receipt_long', href: '/orders', match: ['/support/orders'] },
  { key: 'tabs.help', icon: 'support_agent', href: '/help-desk', match: ['/support/requests'] },
  { key: 'tabs.account', icon: 'person', href: '/account' },
];

const GUEST_TABS: Tab[] = [
  { key: 'tabs.shop', icon: 'storefront', href: '/' },
  { key: 'tabs.categories', icon: 'category', href: '/categories' },
  { key: 'tabs.brands', icon: 'workspace_premium', href: '/brands' },
  { key: 'tabs.help', icon: 'support_agent', href: '/help-desk' },
  { key: 'tabs.signIn', icon: 'person', href: '/login' },
];

/** Pages that have their own bottom action bar (the tab bar would cover it). */
const OWN_BAR = ['/checkout', '/cart'];

/**
 * Phone navigation: a bottom tab bar within thumb reach (hidden from tablet width up, where the
 * header navigation is used). The cart tab opens the cart drawer.
 */
export function MobileTabBar() {
  const { t } = useT();
  const pathname = usePathname();
  const { me, isCustomer, cart, openDrawer } = useShop();
  if (
    AUTH_PAGES.some((p) => pathname.startsWith(p)) ||
    OWN_BAR.some((p) => pathname.startsWith(p))
  )
    return null;
  if (!isCustomer && me && pathname === '/') return null;
  const tabs = isCustomer ? CUSTOMER_TABS : GUEST_TABS;
  const active = (tab: Tab) =>
    !!tab.href &&
    (tab.href === '/'
      ? pathname === '/'
      : pathname === tab.href || pathname.startsWith(`${tab.href}/`) || !!tab.match?.some((m) => pathname.startsWith(m)));
  const count = cart?.count ?? 0;

  const showQuickCart = pathname === '/' || pathname === '/products' || pathname.startsWith('/categories') || pathname.startsWith('/brands') || pathname === '/account/wishlist' || pathname === '/account/buy-again' || pathname === '/account/regular-products';

  return (
    <>
      {/* Reserves the space the fixed bar covers, on exactly the pages that show it. */}
      <div aria-hidden className="mobile-tabbar-space md:hidden" />
      <nav aria-label={t('tabs.label')} className="mobile-tabbar md:hidden">
        <ul className="grid grid-cols-5">
          {tabs.map((tab) => {
            const on = active(tab);
            const inner = (
              <>
                <span className="relative">
                  <Icon name={tab.icon} filled={on} className="!text-[22px]" />
                  {!tab.href && count > 0 && (
                    <span className="absolute -right-2.5 -top-1.5 min-w-[18px] rounded-full bg-gold px-1 text-center text-[10.5px] font-bold leading-[18px] text-navy">
                      {count > 99 ? '99+' : count}
                    </span>
                  )}
                </span>
                <span className="mt-0.5 max-w-full truncate text-[11px] font-semibold leading-tight">
                  {t(tab.key)}
                </span>
              </>
            );
            const cls = `tab-item ${on ? 'is-on' : ''}`;
            return (
              <li key={tab.key}>
                {tab.href ? (
                  <Link href={tab.href} className={cls} aria-current={on ? 'page' : undefined}>
                    {inner}
                  </Link>
                ) : (
                  <button type="button" className={cls} onClick={() => openDrawer('cart')}>
                    {inner}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </nav>
      {isCustomer && showQuickCart && (
        <button
          type="button"
          className="mobile-quick-cart md:hidden"
          onClick={() => openDrawer('cart')}
          aria-label={t('nav.cartCount', { count })}
        >
          <Icon name="shopping_bag" filled={count > 0} />
          {count > 0 && <span className="mobile-quick-cart-count">{count > 99 ? '99+' : count}</span>}
        </button>
      )}
    </>
  );
}
