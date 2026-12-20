'use client';

import type { SalonDto } from '@bossone/shared';
import { useRouter } from 'next/navigation';
import { SalonForm, salonToForm } from '@/components/salon-form';
import { PageHeader } from '@/components/ui';
import { apiFetch } from '@/lib/api';

/** A6 - Add a salon. After saving, the customer uploads the salon photo and submits it on the salon page. */
export default function NewSalonPage() {
  const router = useRouter();
  return (
    <div>
      <PageHeader eyebrow="My salons" title="Add a salon" description="Save the salon details first. Then upload a photo of the salon front and submit it for verification." />
      <SalonForm
        initial={salonToForm()}
        lockedDetails={false}
        submitLabel="Save and continue"
        onSave={async (body) => {
          const salon = await apiFetch<SalonDto>('/salons', { method: 'POST', body: JSON.stringify(body) });
          router.push(`/account/salons/${salon.id}`);
        }}
      />
    </div>
  );
}
