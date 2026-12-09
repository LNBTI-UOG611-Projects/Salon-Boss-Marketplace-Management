import type { Metadata } from 'next';
import { CustomerGate } from '@/components/customer-gate';
import { CartView } from '@/components/views/cart-view';

export const metadata: Metadata = { title: 'Your cart' };

export default function CartPage() {
  return (
    <CustomerGate>
      <CartView />
    </CustomerGate>
  );
}
