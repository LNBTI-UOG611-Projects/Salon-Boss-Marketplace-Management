import type { Metadata } from 'next';
import { CustomerGate } from '@/components/customer-gate';
import { BuyAgainView } from '@/components/views/buy-again-view';

export const metadata: Metadata = { title: 'Buy again' };

/** H14 - Buy Again. */
export default function BuyAgainPage() {
  return (
    <CustomerGate>
      <BuyAgainView />
    </CustomerGate>
  );
}
