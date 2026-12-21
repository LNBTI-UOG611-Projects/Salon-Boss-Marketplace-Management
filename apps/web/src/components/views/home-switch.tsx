'use client';

import { useShop } from '../shop-context';
import { PageSkeleton } from '../customer-gate';
import { CustomerHome } from './customer-home';

/**
 * "/" for everyone: guests (and staff) get the catalogue home, signed-in customers their personalised
 * home (H01). `hasSession` comes from the sign-in cookie, so customers see a skeleton instead of a
 * flash of the guest page while their account loads.
 */
export function HomeSwitch({ hasSession, children }: { hasSession: boolean; children: React.ReactNode }) {
  const { me, isCustomer } = useShop();
  if (isCustomer) return <CustomerHome />;
  if (hasSession && me === null) return <PageSkeleton />;
  return <>{children}</>;
}
