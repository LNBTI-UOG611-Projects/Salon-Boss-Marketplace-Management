import { Suspense } from 'react';
import { OwnerDashboard } from '@/components/owner/pages/dashboard';

// Suspense: the page reads its tab / filters from the address bar.
export default function Page() {
  return (
    <Suspense>
      <OwnerDashboard />
    </Suspense>
  );
}
