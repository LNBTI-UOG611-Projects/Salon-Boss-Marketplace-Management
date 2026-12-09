import { Suspense } from 'react';
import { OwnerStaff } from '@/components/owner/pages/staff';

// Suspense: the page reads its tab / filters from the address bar.
export default function Page() {
  return (
    <Suspense>
      <OwnerStaff />
    </Suspense>
  );
}
