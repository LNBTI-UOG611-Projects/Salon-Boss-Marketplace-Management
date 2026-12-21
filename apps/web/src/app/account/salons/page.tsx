'use client';

import type { SalonDto, VerificationStatus } from '@bossone/shared';
import Link from 'next/link';
import { useState } from 'react';
import { Alert, Button, ButtonLink, EmptyState, Icon, PageHeader, Spinner, StatusBadge, Tabs } from '@/components/ui';
import { latestClarification } from '@/components/verification';
import { apiFetch } from '@/lib/api';
import { useAction, useApi } from '@/lib/use-api';

type Filter = 'ALL' | VerificationStatus | 'ARCHIVED';

/** A7 - My registered salons (Stitch: boss_my_salons_*). */
export default function MySalonsPage() {
  const { data, error, setData, reload } = useApi<SalonDto[]>('/salons');
  const [filter, setFilter] = useState<Filter>('ALL');
  const action = useAction();

  if (error) return <Alert tone="error">{error}</Alert>;
  if (!data) return <Spinner />;

  const live = data.filter((s) => !s.archived);
  const count = (st: VerificationStatus) => live.filter((s) => s.status === st).length;
  const shown = filter === 'ALL' ? live : filter === 'ARCHIVED' ? data.filter((s) => s.archived) : live.filter((s) => s.status === filter);
  const active = live.find((s) => s.isActive);

  async function act(id: string, path: 'activate' | 'archive' | 'reactivate') {
    const updated = await action.run(() => apiFetch<SalonDto>(`/salons/${id}/${path}`, { method: 'POST' }));
    if (!updated) return;
    if (path === 'activate' || path === 'archive') await reload(); // other salons' isActive flags change too
    else setData(data!.map((s) => (s.id === id ? updated : s)));
  }

  return (
    <div className="space-y-space-lg">
      <PageHeader
        eyebrow="Account"
        title="My registered salons"
        description="Each order is placed for one salon. Choose your active salon for checkout and keep each salon's verification up to date."
        actions={<ButtonLink href="/account/salons/new" variant="accent" icon="add_business">Add salon</ButtonLink>}
      />

      {active && (
        <div className="flex items-center gap-3 rounded-xl bg-primary-container p-4 text-on-primary">
          <Icon name="storefront" className="text-secondary-fixed-dim" />
          <div>
            <p className="text-label-sm uppercase text-secondary-fixed-dim">Active ordering salon</p>
            <p className="text-title-md">{active.tradeName} <span className="text-body-sm text-on-primary-container">· {active.city}</span></p>
          </div>
        </div>
      )}

      <Tabs<Filter>
        value={filter}
        onChange={setFilter}
        items={[
          { value: 'ALL', label: 'All', count: live.length },
          { value: 'VERIFIED', label: 'Verified', count: count('VERIFIED') },
          { value: 'PENDING_REVIEW', label: 'Pending review', count: count('PENDING_REVIEW') },
          { value: 'CLARIFICATION_REQUIRED', label: 'Clarification required', count: count('CLARIFICATION_REQUIRED') },
          { value: 'NOT_SUBMITTED', label: 'Drafts', count: count('NOT_SUBMITTED') },
          { value: 'ARCHIVED', label: 'Archived', count: data.length - live.length },
        ]}
      />
      {action.error && <Alert tone="error">{action.error}</Alert>}

      {shown.length === 0 ? (
        <EmptyState icon="storefront" title={data.length ? 'No salons in this view' : 'No salons yet'}>
          {!data.length && <>Add your first salon to start ordering. <Link href="/account/salons/new" className="text-primary underline">Add salon</Link></>}
        </EmptyState>
      ) : (
        <div className="space-y-space-md">
          {shown.map((s) => {
            const clarification = s.status === 'CLARIFICATION_REQUIRED' ? latestClarification(s.events) : null;
            return (
              <article key={s.id} className={`rounded-xl border bg-surface-container-lowest p-space-lg ${s.isActive ? 'border-secondary-container border-t-4' : 'border-outline-variant/40'} ${s.archived ? 'opacity-70' : ''}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="mb-1 flex flex-wrap gap-2">
                      {s.branchTag && <span className="rounded bg-primary-container px-2 py-0.5 text-label-sm uppercase text-on-primary">{s.branchTag}</span>}
                      {s.isActive && <span className="rounded bg-secondary-fixed px-2 py-0.5 text-label-sm uppercase text-on-secondary-fixed-variant">Active for checkout</span>}
                      {s.archived && <span className="rounded bg-surface-container-high px-2 py-0.5 text-label-sm uppercase">Archived</span>}
                    </div>
                    <h2 className="text-headline-sm text-primary">{s.tradeName}</h2>
                  </div>
                  <StatusBadge status={s.status} />
                </div>

                {clarification && <div className="mt-3"><Alert tone="error" title="Action required">{clarification}</Alert></div>}
                {s.status === 'PENDING_REVIEW' && <div className="mt-3"><Alert tone="info">Under review. You can order for this salon while we check it.</Alert></div>}

                <div className="mt-4 grid gap-4 text-body-md md:grid-cols-2">
                  <div className="rounded-lg bg-surface-container-low p-3">
                    <p className="mb-1 flex items-center gap-1 text-label-sm uppercase text-on-surface-variant"><Icon name="location_on" className="!text-[16px]" /> Premises</p>
                    <p>{s.street}, {s.city}</p>
                    <p className="text-on-surface-variant">{s.district}, {s.province} Province {s.postalCode}</p>
                    <p className="mt-1 flex items-center gap-1"><Icon name="call" className="!text-[16px]" /> {s.phone}</p>
                  </div>
                  <div className="rounded-lg bg-surface-container-low p-3">
                    <p className="mb-1 flex items-center gap-1 text-label-sm uppercase text-on-surface-variant"><Icon name="local_shipping" className="!text-[16px]" /> Unloading</p>
                    <p>{[s.groundFloorBay && 'Ground-floor unloading', s.liftGateRequired && 'Lift-gate truck needed', s.forkliftAccess && 'Forklift available'].filter(Boolean).join(' · ') || 'No special requirements'}</p>
                    {!s.canOrder && s.orderBlockReason && <p className="mt-1 text-body-sm text-error">{s.orderBlockReason}</p>}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  {!s.archived && !s.isActive && s.status !== 'REJECTED' && (
                    <Button variant="secondary" icon="radio_button_unchecked" onClick={() => act(s.id, 'activate')} disabled={action.busy}>Set as active salon</Button>
                  )}
                  {s.archived ? (
                    <Button variant="secondary" icon="unarchive" onClick={() => act(s.id, 'reactivate')} disabled={action.busy}>Reactivate</Button>
                  ) : (
                    <Button variant="ghost" icon="archive" onClick={() => act(s.id, 'archive')} disabled={action.busy}>Archive</Button>
                  )}
                  <ButtonLink
                    href={`/account/salons/${s.id}`}
                    variant={s.status === 'CLARIFICATION_REQUIRED' || s.status === 'NOT_SUBMITTED' ? 'accent' : 'secondary'}
                    icon={s.status === 'CLARIFICATION_REQUIRED' ? 'upload_file' : 'edit'}
                  >
                    {s.status === 'CLARIFICATION_REQUIRED' ? 'Resolve clarification' : s.status === 'NOT_SUBMITTED' ? 'Complete & submit' : 'View details'}
                  </ButtonLink>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
