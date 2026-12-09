import { Suspense } from 'react';
import { OwnerInventory } from '@/components/owner/pages/inventory';

// Suspense: the page reads its tab / filters from the address bar.
export default function Page() {
  return (
    <Suspense>
      <OwnerInventory />
    </Suspense>
  );
}
