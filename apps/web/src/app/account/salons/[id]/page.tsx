'use client';

import { canSubmitForReview, type SalonDto, type VerificationDocumentDto } from '@bossone/shared';
import Link from 'next/link';
import { use, useState } from 'react';
import { SalonForm, salonToForm } from '@/components/salon-form';
import { Alert, Button, Card, Field, Icon, PageHeader, Spinner, StatusBadge, Textarea } from '@/components/ui';
import { DocumentUpload, VerificationTimeline, latestClarification } from '@/components/verification';
import { apiFetch } from '@/lib/api';
import { useAction, useApi } from '@/lib/use-api';

/** A6 - Add/edit salon & verification, including clarification responses (Stitch: boss_add_edit_salon_verification_*). */
export default function SalonDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data, error, setData } = useApi<SalonDto>(`/salons/${id}`);
  const [message, setMessage] = useState('');
  const [declaration, setDeclaration] = useState(false);
  const submit = useAction();

  if (error) return <Alert tone="error">{error}</Alert>;
  if (!data) return <Spinner />;

  const editable = canSubmitForReview(data.status) && !data.archived;
  const doc = (kind: VerificationDocumentDto['kind']) => data.documents.find((d) => d.kind === kind);
  const clarificationDocs = data.documents.filter((d) => d.kind === 'CLARIFICATION');
  const onUploaded = (d: VerificationDocumentDto) =>
    setData({ ...data, documents: [...data.documents.filter((x) => x.kind !== d.kind || d.kind === 'CLARIFICATION'), d] });
  const clarification = data.status === 'CLARIFICATION_REQUIRED' ? latestClarification(data.events) : null;

  async function submitSalon() {
    const res = await submit.run(() =>
      apiFetch<SalonDto>(`/salons/${id}/submit`, {
        method: 'POST',
        body: JSON.stringify({ declaration, message: message.trim() || undefined }),
      }),
    );
    if (res) {
      setData(res);
      setMessage('');
      setDeclaration(false);
    }
  }

  return (
    <div className="space-y-space-lg">
      <Link href="/account/salons" className="inline-flex items-center gap-1 text-label-md text-on-surface-variant hover:text-primary">
        <Icon name="arrow_back" /> My salons
      </Link>
      <PageHeader eyebrow={data.branchTag ?? 'Salon'} title={data.tradeName} actions={<StatusBadge status={data.status} />} />

      {clarification && <Alert tone="error" title="Clarification requested by our team">{clarification}</Alert>}
      {data.status === 'PENDING_REVIEW' && <Alert tone="info" title="Under review">You can already order for this salon. Contact and delivery details can still be updated.</Alert>}
      {data.status === 'NOT_SUBMITTED' && <Alert tone="warning" title="Not submitted yet">Upload a photo of the salon front and submit it to start ordering for this salon.</Alert>}

      <div className="grid gap-space-lg lg:grid-cols-[3fr_2fr]">
        <SalonForm
          key={data.id + data.status}
          initial={salonToForm(data)}
          lockedDetails={!editable}
          submitLabel="Save changes"
          onSave={async (body) => setData(await apiFetch<SalonDto>(`/salons/${id}`, { method: 'PATCH', body: JSON.stringify(body) }))}
        />

        <div className="space-y-space-lg">
          <Card title="Salon documents">
            <div className="space-y-4">
              <DocumentUpload kind="SALON_PHOTO" salonId={id} label="Salon front photo" hint="Show the name board and entrance." current={doc('SALON_PHOTO')} locked={!editable} onUploaded={onUploaded} />
              <DocumentUpload kind="BUSINESS_DOCUMENT" salonId={id} label="Business registration (optional)" current={doc('BUSINESS_DOCUMENT')} locked={!editable} onUploaded={onUploaded} />
              {data.status === 'CLARIFICATION_REQUIRED' && (
                <>
                  <DocumentUpload kind="CLARIFICATION" salonId={id} label="Document requested by our team" onUploaded={onUploaded} />
                  {clarificationDocs.length > 0 && <p className="text-body-sm text-on-surface-variant">{clarificationDocs.length} clarification file(s) attached.</p>}
                </>
              )}
            </div>
          </Card>

          {editable && (
            <Card title={data.status === 'CLARIFICATION_REQUIRED' ? 'Send your clarification' : 'Submit for verification'}>
              {data.status === 'CLARIFICATION_REQUIRED' && (
                <Field label="Reply to our team" required>
                  {(fid) => <Textarea id={fid} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Explain what you updated" />}
                </Field>
              )}
              <label className="mt-3 flex gap-3 text-body-sm">
                <input type="checkbox" checked={declaration} onChange={(e) => setDeclaration(e.target.checked)} className="mt-0.5 h-4 w-4 accent-primary-container" />
                I confirm this salon is an active business premises I own or am authorized to buy for.
              </label>
              {submit.error && <div className="mt-3"><Alert tone="error">{submit.error}</Alert></div>}
              <Button variant="accent" full icon="send" className="mt-4" loading={submit.busy}
                disabled={!declaration || !doc('SALON_PHOTO') || (data.status === 'CLARIFICATION_REQUIRED' && !message.trim())}
                onClick={submitSalon}>
                {data.status === 'CLARIFICATION_REQUIRED' ? 'Resubmit for verification' : 'Submit for verification'}
              </Button>
              <p className="mt-2 text-body-sm text-on-surface-variant">Your identity verification must be submitted first.</p>
            </Card>
          )}

          <Card title="Verification history">
            <VerificationTimeline events={data.events} />
          </Card>
        </div>
      </div>
    </div>
  );
}
