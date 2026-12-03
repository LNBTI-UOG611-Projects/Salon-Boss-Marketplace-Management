import { Suspense } from 'react';
import { OwnerCatalogue } from '@/components/owner/pages/catalogue';

// Suspense: the page reads its tab / filters from the address bar.
export default function Page() {
  return (
    <Suspense>
      <OwnerCatalogue />
    </Suspense>
  );
}
