import { Suspense } from 'react';
import { OwnerOrders } from '@/components/owner/pages/orders';

// Suspense: the page reads its tab / filters from the address bar.
export default function Page() {
  return (
    <Suspense>
      <OwnerOrders />
    </Suspense>
  );
}
