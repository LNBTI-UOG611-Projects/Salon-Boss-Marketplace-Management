import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CustomerGate, PageSkeleton } from '@/components/customer-gate';
import { NotificationsView } from '@/components/views/notifications-view';

export const metadata: Metadata = { title: 'Notifications' };

/** H18 - Notification centre and notification preferences. */
export default function NotificationsPage() {
  return (
    <CustomerGate>
      <Suspense fallback={<PageSkeleton rows={4} />}>
        <NotificationsView />
      </Suspense>
    </CustomerGate>
  );
}
