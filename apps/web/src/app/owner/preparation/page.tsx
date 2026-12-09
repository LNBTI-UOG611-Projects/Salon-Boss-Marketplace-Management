import { Suspense } from 'react';
import { OwnerPreparation } from '@/components/owner/pages/preparation';

// Suspense: the page reads its tab / filters from the address bar.
export default function Page() {
  return (
    <Suspense>
      <OwnerPreparation />
    </Suspense>
  );
}
