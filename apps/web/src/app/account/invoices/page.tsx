import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CustomerGate, PageSkeleton } from '@/components/customer-gate';
import { InvoicesView } from '@/components/views/invoices-view';

export const metadata: Metadata = { title: 'Invoices & documents' };

/** H19 - Invoices & purchase documents. */
export default function InvoicesPage() {
  return (
    <CustomerGate>
      <Suspense fallback={<PageSkeleton rows={5} />}>
        <InvoicesView />
      </Suspense>
    </CustomerGate>
  );
}
