import { Suspense } from 'react';
import { OwnerIntelligence } from '@/components/owner/pages/intelligence';

// Suspense: the page reads its tab / filters from the address bar.
export default function Page() {
  return (
    <Suspense>
      <OwnerIntelligence />
    </Suspense>
  );
}
