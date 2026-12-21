import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CustomerGate, PageSkeleton } from '@/components/customer-gate';
import { OrdersView } from '@/components/views/orders-view';

export const metadata: Metadata = { title: 'My orders' };

export default function OrdersPage() {
  return (
    <CustomerGate>
      <Suspense fallback={<PageSkeleton rows={4} />}>
        <OrdersView />
      </Suspense>
    </CustomerGate>
  );
}
