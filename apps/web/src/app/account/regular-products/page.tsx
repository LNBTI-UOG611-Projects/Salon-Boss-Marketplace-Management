import type { Metadata } from 'next';
import { CustomerGate } from '@/components/customer-gate';
import { RegularProductsView } from '@/components/views/regular-products-view';

export const metadata: Metadata = { title: 'My regular products' };

/** H13 - My Regular Products. */
export default function RegularProductsPage() {
  return (
    <CustomerGate>
      <RegularProductsView />
    </CustomerGate>
  );
}
