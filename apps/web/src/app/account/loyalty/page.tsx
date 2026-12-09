import type { Metadata } from 'next';
import { CustomerGate } from '@/components/customer-gate';
import { LoyaltyView } from '@/components/views/loyalty-view';

export const metadata: Metadata = { title: 'Loyalty & rewards' };

/** H20 - My Loyalty & Rewards. */
export default function LoyaltyPage() {
  return (
    <CustomerGate>
      <LoyaltyView />
    </CustomerGate>
  );
}
