'use client';

import { ROLE_LABELS, type Role } from '@bossone/shared';
import Link from 'next/link';
import { useT } from '@/i18n/provider';
import { useShop } from '@/components/shop-context';
import { Icon } from '@/components/ui';
import { PageSkeleton } from '@/components/customer-gate';

/**
 * Shown when a signed-in staff account has no web workspace of its own.
 *
 * Today that is the Deliverer: a valid account whose work is the mobile
 * Deliverer app. This replaces the legacy `/workspace` fallback, which used to
 * catch that case and hand it a generic dashboard. The rule it enforces is that
 * an unsupported role is told where it works rather than being given someone
 * else's workspace.
 *
 * It is not an error screen. The account is valid and signed in, so it names the
 * role, says where that role works, and offers a sign-out.
 */
export default function NoAccessPage() {
  const { me, signOut } = useShop();
  const { t } = useT();

  if (me === null || me === false) return <PageSkeleton rows={1} />;

  const roles: Role[] = (me.roles ?? []) as Role[];
  const label = roles
    .map((r) => ROLE_LABELS[r])
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="mx-auto max-w-lg px-4 py-20 text-center">
      <div className="glass-card rounded-2xl p-8">
        <Icon name="phonelink" className="!text-[40px] text-brand-blue" />
        <h1 className="mt-3 font-display text-title-md text-on-surface">{t('noAccess.title')}</h1>
        {label && <p className="mt-1 text-label-lg text-brand-blue">{label}</p>}
        <p className="mt-3 text-body-md text-on-surface-variant">{t('noAccess.body')}</p>

        <div className="mt-6 flex flex-col items-center gap-3">
          <Link
            href="/"
            className="btn-press inline-flex h-11 items-center gap-2 rounded-xl bg-brand-blue px-5 text-label-lg text-on-brand-blue"
          >
            <Icon name="storefront" className="!text-[18px]" /> {t('noAccess.toStore')}
          </Link>
          <button
            type="button"
            onClick={signOut}
            className="text-label-lg text-error hover:underline"
          >
            {t('nav.signOut')}
          </button>
        </div>
      </div>
    </div>
  );
}
