import { Suspense } from 'react';
import { OwnerRoles } from '@/components/owner/pages/roles';

// Suspense: the page reads its tab / filters from the address bar.
export default function Page() {
  return (
    <Suspense>
      <OwnerRoles />
    </Suspense>
  );
}
