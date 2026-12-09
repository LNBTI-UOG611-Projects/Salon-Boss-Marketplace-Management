import { Suspense } from 'react';
import { OwnerOperations } from '@/components/owner/pages/operations';

// Suspense: the page reads its tab / filters from the address bar.
export default function Page() {
  return (
    <Suspense>
      <OwnerOperations />
    </Suspense>
  );
}
