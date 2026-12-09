'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { staffHome } from '@/lib/staff-home';
import { useT } from '@/i18n/provider';
import { useShop } from './shop-context';
import { Icon } from './ui';

/**
 * Wraps customer-only pages (cart, checkout, orders). Guests are sent to sign in and brought back;
 * staff accounts see a short note. The API checks permissions again on every request.
 */
export function CustomerGate({ children }: { children: React.ReactNode }) {
  const { me, isCustomer } = useShop();
  const { t } = useT();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (me === false) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [me, pathname, router]);

  if (me === null || me === false) return <PageSkeleton />;
  if (!isCustomer) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <div className="glass-card rounded-2xl p-8">
          <Icon name="storefront" className="!text-[40px] text-brand-blue" />
          <p className="mt-3 text-title-md text-on-surface">{t('shop.staffCannotOrder')}</p>
          <Link
            href={staffHome(me.permissions)}
            className="mt-5 inline-flex h-11 items-center rounded-xl bg-brand-blue px-5 text-label-lg text-on-brand-blue"
          >
            {t('nav.staffWorkspace')}
          </Link>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}

/** Placeholder shapes while a customer page loads. */
export function PageSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="mx-auto max-w-[1280px] px-4 py-8 md:px-6" aria-busy="true">
      <span className="sr-only">Loading…</span>
      <div className="skeleton h-4 w-48 rounded" />
      <div className="skeleton mt-4 h-9 w-72 rounded-lg" />
      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-3">
          {Array.from({ length: rows }, (_, i) => (
            <div key={i} className="glass-card flex gap-4 rounded-2xl p-4">
              <div className="skeleton h-20 w-20 rounded-xl" />
              <div className="flex-1 space-y-2">
                <div className="skeleton h-3 w-24 rounded" />
                <div className="skeleton h-4 w-2/3 rounded" />
                <div className="skeleton h-3 w-1/3 rounded" />
              </div>
            </div>
          ))}
        </div>
        <div className="glass-card h-64 rounded-2xl p-5">
          <div className="skeleton h-5 w-40 rounded" />
          <div className="skeleton mt-6 h-3 w-full rounded" />
          <div className="skeleton mt-3 h-3 w-full rounded" />
          <div className="skeleton mt-10 h-12 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}
