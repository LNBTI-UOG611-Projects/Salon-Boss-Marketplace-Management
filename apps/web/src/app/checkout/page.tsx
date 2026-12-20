import type { Metadata } from 'next';
import { CustomerGate } from '@/components/customer-gate';
import { CheckoutView } from '@/components/views/checkout-view';

export const metadata: Metadata = { title: 'Checkout' };

export default function CheckoutPage() {
  return (
    <CustomerGate>
      <CheckoutView />
    </CustomerGate>
  );
}
