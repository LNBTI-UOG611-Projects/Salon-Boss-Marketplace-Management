import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CustomerGate, PageSkeleton } from '@/components/customer-gate';
import { SupportRequestsView } from '@/components/views/support-requests-view';

export const metadata: Metadata = { title: 'My support requests' };

export default function SupportRequestsPage() {
  return (
    <CustomerGate>
      <Suspense fallback={<PageSkeleton rows={3} />}>
        <SupportRequestsView />
      </Suspense>
    </CustomerGate>
  );
}
