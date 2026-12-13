import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CustomerGate, PageSkeleton } from '@/components/customer-gate';
import { OrderChatsView } from '@/components/views/order-chats-view';

export const metadata: Metadata = { title: 'Order chats' };

export default function OrderChatsPage() {
  return (
    <CustomerGate>
      <Suspense fallback={<PageSkeleton rows={3} />}>
        <OrderChatsView />
      </Suspense>
    </CustomerGate>
  );
}
