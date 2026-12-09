import { Suspense } from 'react';
import { OwnerCustomers } from '@/components/owner/pages/customers';

// Suspense: the page reads its tab / filters from the address bar.
export default function Page() {
  return (
    <Suspense>
      <OwnerCustomers />
    </Suspense>
  );
}
