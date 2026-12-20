import type { Metadata } from 'next';
import { CustomerGate } from '@/components/customer-gate';
import { WishlistView } from '@/components/views/wishlist-view';

export const metadata: Metadata = { title: 'My wishlist' };

/** H17 - My Wishlist. */
export default function WishlistPage() {
  return (
    <CustomerGate>
      <WishlistView />
    </CustomerGate>
  );
}
