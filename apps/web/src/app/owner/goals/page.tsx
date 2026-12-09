import { Suspense } from 'react';
import { OwnerGoals } from '@/components/owner/pages/goals';

// Suspense: the page reads its tab / filters from the address bar.
export default function Page() {
  return (
    <Suspense>
      <OwnerGoals />
    </Suspense>
  );
}
