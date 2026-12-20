import type { Metadata } from 'next';
import { CustomerGate } from '@/components/customer-gate';
import { ShoppingPreferencesView } from '@/components/views/shopping-preferences-view';

export const metadata: Metadata = { title: 'My shopping preferences' };

/** H12 - My Shopping Preferences. */
export default function ShoppingPreferencesPage() {
  return (
    <CustomerGate>
      <ShoppingPreferencesView />
    </CustomerGate>
  );
}
