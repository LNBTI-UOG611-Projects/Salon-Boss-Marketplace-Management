import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { CustomerGate, PageSkeleton } from '@/components/customer-gate';
import { OrderView } from '@/components/views/order-view';

export const metadata: Metadata = { title: 'Order details' };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  return (
    <CustomerGate>
      {/* useSearchParams (payment return, "placed") needs a Suspense boundary */}
      <Suspense fallback={<PageSkeleton rows={2} />}>
        <OrderView id={id} />
      </Suspense>
    </CustomerGate>
  );
}
