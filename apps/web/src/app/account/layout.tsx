'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { PageSkeleton } from '@/components/customer-gate';
import { Portal, useAnchoredMenu, useOutsidePress, useOverlay } from '@/components/overlay';
import { Icon } from '@/components/ui';
import { useT } from '@/i18n/provider';
import type { TKey } from '@/i18n/translate';
import { createClient } from '@/lib/supabase';

type NavLink = { href: string; key: TKey; icon: string; also?: string[] };

const LINKS: NavLink[] = [
  { href: '/account', key: 'accountNav.profile', icon: 'person', also: ['/account/profile'] },
  { href: '/account/notifications', key: 'accountNav.notifications', icon: 'notifications' },
  { href: '/account/wishlist', key: 'accountNav.wishlist', icon: 'favorite' },
  { href: '/account/regular-products', key: 'accountNav.regular', icon: 'inventory_2' },
  { href: '/account/buy-again', key: 'accountNav.buyAgain', icon: 'replay' },
  { href: '/account/invoices', key: 'accountNav.invoices', icon: 'receipt_long' },
  { href: '/account/loyalty', key: 'accountNav.loyalty', icon: 'auto_awesome' },
];

/** Account settings, behind "More". */
const MORE: NavLink[] = [
  { href: '/account/preferences', key: 'accountNav.preferences', icon: 'tune' },
  { href: '/account/salons', key: 'accountNav.salons', icon: 'storefront' },
  { href: '/account/addresses', key: 'accountNav.addresses', icon: 'local_shipping' },
  { href: '/account/verification', key: 'accountNav.verification', icon: 'badge' },
  { href: '/account/security', key: 'accountNav.security', icon: 'lock' },
  { href: '/account/privacy', key: 'accountNav.privacy', icon: 'shield_person' },
];

/** Signed-in customer area. Redirects to sign in when there is no session. */
export default function AccountLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useT();
  const [ready, setReady] = useState(false);
  const nav = useRef<HTMLElement>(null);

  useEffect(() => {
    createClient()
      .auth.getSession()
      .then(({ data }) => {
        if (!data.session) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
        else setReady(true);
      });
  }, [pathname, router]);

  const isActive = (l: NavLink) =>
    l.href === '/account' ? pathname === l.href || !!l.also?.some((a) => pathname.startsWith(a)) : pathname.startsWith(l.href);

  // Keep the current section visible in the horizontally scrolling account navigation.
  useEffect(() => {
    if (!ready || !window.matchMedia('(min-width: 768px)').matches) return;
    const el = nav.current?.querySelector<HTMLElement>('[aria-current="page"]');
    el?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [pathname, ready]);

  if (!ready) return <PageSkeleton rows={3} />;

  return (
    <div className="mx-auto max-w-[1240px] px-4 pt-3 md:px-6 md:pt-7">
      <nav ref={nav} aria-label={t('accountNav.label')} className="account-nav glass-bar no-scrollbar hidden gap-1 overflow-x-auto rounded-2xl border p-1.5 md:flex">
        {LINKS.map((l) => {
          const on = isActive(l);
          return (
            <Link
              key={l.href}
              href={l.href}
              aria-current={on ? 'page' : undefined}
              className={`account-tab flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-[13.5px] font-semibold ${on ? 'is-on' : ''}`}
            >
              <Icon name={l.icon} filled={on} className="!text-[18px]" /> {t(l.key)}
            </Link>
          );
        })}
        <MoreMenu links={MORE} isActive={isActive} />
      </nav>
      <div className="page-enter min-w-0 pb-6 pt-3 md:pt-6">{children}</div>
    </div>
  );
}

/** "More" tab: account settings that are used less often. */
function MoreMenu({ links, isActive }: { links: NavLink[]; isActive: (l: NavLink) => boolean }) {
  const { t } = useT();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const current = links.find(isActive);
  useOutsidePress([button, pop], open, () => setOpen(false));
  useOverlay(open, () => { setOpen(false); button.current?.focus({ preventScroll: true }); }, { lockScroll: false });
  const pos = useAnchoredMenu(open, button, () => setOpen(false));
  useEffect(() => setOpen(false), [pathname]);
  return (
    <>
      <button
        ref={button}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={`account-tab ml-auto flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-[13.5px] font-semibold ${current ? 'is-on' : ''}`}
      >
        <Icon name={current?.icon ?? 'apps'} className="!text-[18px]" /> {current ? t(current.key) : t('accountNav.more')}
        <Icon name="expand_more" className={`!text-[17px] transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && pos && (
        <Portal>
          <nav ref={pop} aria-label={t('accountNav.more')} className="hdr-pop menu-pop fixed z-[85] max-h-[min(70dvh,420px)] w-64 overflow-y-auto rounded-2xl p-1.5" style={{ top: pos.top, right: pos.right }}>
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                aria-current={isActive(l) ? 'page' : undefined}
                className={`menu-item flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[14px] ${isActive(l) ? 'font-semibold text-brand-blue' : ''}`}
              >
                <Icon name={l.icon} className="!text-[18px]" /> {t(l.key)}
              </Link>
            ))}
          </nav>
        </Portal>
      )}
    </>
  );
}
