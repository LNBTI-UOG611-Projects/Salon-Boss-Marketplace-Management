'use client';

import { canSubmitForReview, normalizeNic, type IdentityVerificationDto, type VerificationDocumentDto } from '@bossone/shared';
import { useEffect, useState } from 'react';
import { Alert, Button, Card, Field, Icon, Input, PageHeader, Spinner, StatusBadge, Textarea } from '@/components/ui';
import { DocumentUpload, SelfieCapture, VerificationTimeline, latestClarification } from '@/components/verification';
import { apiFetch } from '@/lib/api';
import { useAction, useApi } from '@/lib/use-api';

/**
 * A5 - Identity verification (Stitch: boss_identity_salon_location_verification_*).
 * The Stitch screen combines identity and the first salon; here identity lives on this page and
 * each salon is verified on its own page (A6), because customers can have several salons.
 */
export default function IdentityVerificationPage() {
  const { data, error, setData } = useApi<IdentityVerificationDto>('/account/verification');
  const [fullLegalName, setFullLegalName] = useState('');
  const [nic, setNic] = useState('');
  const [message, setMessage] = useState('');
  const [declaration, setDeclaration] = useState(false);
  const save = useAction();
  const submit = useAction();

  useEffect(() => {
    if (data) setFullLegalName((v) => v || data.fullLegalName || '');
  }, [data]);

  if (error) return <Alert tone="error">{error}</Alert>;
  if (!data) return <Spinner />;

  const editable = canSubmitForReview(data.status);
  const doc = (kind: VerificationDocumentDto['kind']) => data.documents.find((d) => d.kind === kind);
  const onUploaded = (d: VerificationDocumentDto) =>
    setData({ ...data, documents: [...data.documents.filter((x) => x.kind !== d.kind || d.kind === 'CLARIFICATION'), d] });
  const nicValid = !nic || !!normalizeNic(nic);
  const clarification = data.status === 'CLARIFICATION_REQUIRED' ? latestClarification(data.events) : null;

  const steps = [
    { label: 'Personal details', done: !!data.fullLegalName && !!data.nicMasked },
    { label: 'NIC scans', done: !!doc('NIC_FRONT') && !!doc('NIC_BACK') },
    { label: 'Live selfie', done: !!doc('SELFIE') },
  ];

  async function saveDetails() {
    const body: Record<string, string> = {};
    if (fullLegalName.trim()) body.fullLegalName = fullLegalName.trim();
    if (nic.trim()) body.nicNumber = nic.trim();
    const res = await save.run(() => apiFetch<IdentityVerificationDto>('/account/verification', { method: 'PATCH', body: JSON.stringify(body) }));
    if (res) {
      setData(res);
      setNic('');
    }
  }

  async function submitForReview() {
    const res = await submit.run(() =>
      apiFetch<IdentityVerificationDto>('/account/verification/submit', {
        method: 'POST',
        body: JSON.stringify({ declaration, message: message.trim() || undefined }),
      }),
    );
    if (res) setData(res);
  }

  return (
    <div className="space-y-space-lg">
      <PageHeader
        eyebrow="Verification"
        title="Identity verification"
        description="Verify your identity to unlock wholesale ordering. You can order while your verification is being reviewed."
        actions={<StatusBadge status={data.status} />}
      />

      {data.status === 'PENDING_REVIEW' && <Alert tone="info" title="Under review">Our team is checking your details. You can already place orders. We'll notify you when it's done.</Alert>}
      {data.status === 'VERIFIED' && <Alert tone="success" title="Identity verified">Your identity is verified. Contact support if your details change.</Alert>}
      {data.status === 'REJECTED' && <Alert tone="error" title="Verification rejected">Contact support to discuss your application.</Alert>}
      {clarification && <Alert tone="error" title="Action needed: clarification requested">{clarification}</Alert>}

      <ol className="grid gap-2 sm:grid-cols-3">
        {steps.map((s, i) => (
          <li key={s.label} className={`flex items-center gap-3 rounded-xl border p-3 ${s.done ? 'border-green-200 bg-green-50' : 'border-outline-variant/50 bg-surface-container-lowest'}`}>
            <span className={`flex h-8 w-8 items-center justify-center rounded-full ${s.done ? 'bg-primary-container text-on-primary' : 'bg-surface-container-high'}`}>
              {s.done ? <Icon name="check" /> : i + 1}
            </span>
            <span className="text-label-lg">{s.label}</span>
          </li>
        ))}
      </ol>

      <div className="grid gap-space-lg lg:grid-cols-[3fr_2fr]">
        <div className="space-y-space-lg">
          <Card title="1. Personal details" subtitle="Exactly as printed on your National Identity Card.">
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Full legal name (as in NIC)" required>
                {(id) => <Input id={id} disabled={!editable} value={fullLegalName} onChange={(e) => setFullLegalName(e.target.value)} />}
              </Field>
              <Field label="NIC number" required hint={data.nicMasked ? `Saved: ${data.nicMasked}` : '12 digits, or 9 digits + V/X'} error={nicValid ? undefined : 'Enter a valid NIC number'}>
                {(id) => <Input id={id} disabled={!editable} value={nic} onChange={(e) => setNic(e.target.value)} placeholder={data.nicMasked ? 'Enter again to change' : '199012345678'} />}
              </Field>
            </div>
            {save.error && <div className="mt-3"><Alert tone="error">{save.error}</Alert></div>}
            {editable && (
              <Button variant="secondary" icon="save" className="mt-4" loading={save.busy} disabled={!nicValid} onClick={saveDetails}>
                Save details
              </Button>
            )}
          </Card>

          <Card title="2. NIC scans" subtitle="Clear photos of both sides. JPG, PNG or PDF, up to 10 MB.">
            <div className="grid gap-4 md:grid-cols-2">
              <DocumentUpload kind="NIC_FRONT" label="NIC front" current={doc('NIC_FRONT')} locked={!editable} onUploaded={onUploaded} />
              <DocumentUpload kind="NIC_BACK" label="NIC back" current={doc('NIC_BACK')} locked={!editable} onUploaded={onUploaded} />
            </div>
          </Card>

          <Card title="3. Live selfie" subtitle="We compare your photo with your NIC. Only staff reviewing your account can see it.">
            <SelfieCapture current={doc('SELFIE')} locked={!editable} onUploaded={onUploaded} />
          </Card>
        </div>

        <div className="space-y-space-lg">
          {editable && (
            <Card title="Submit for review">
              <ul className="mb-4 space-y-2 text-body-md">
                {steps.map((s) => (
                  <li key={s.label} className="flex items-center gap-2">
                    <Icon name={s.done ? 'check_circle' : 'radio_button_unchecked'} filled={s.done} className={s.done ? 'text-green-700' : 'text-outline'} />
                    {s.label}
                  </li>
                ))}
              </ul>
              {data.status === 'CLARIFICATION_REQUIRED' && (
                <>
                  <DocumentUpload kind="CLARIFICATION" label="Extra document (optional)" onUploaded={onUploaded} />
                  <div className="mt-3">
                    <Field label="Your reply to our team" required>
                      {(id) => <Textarea id={id} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Explain what you changed or uploaded" />}
                    </Field>
                  </div>
                </>
              )}
              <label className="mt-4 flex gap-3 text-body-sm">
                <input type="checkbox" checked={declaration} onChange={(e) => setDeclaration(e.target.checked)} className="mt-0.5 h-4 w-4 accent-primary-container" />
                I confirm that the NIC and photo belong to me and the details are true.
              </label>
              {submit.error && <div className="mt-3"><Alert tone="error">{submit.error}</Alert></div>}
              <Button variant="accent" full icon="verified_user" className="mt-4 py-3" loading={submit.busy}
                disabled={!declaration || !steps.every((s) => s.done) || (data.status === 'CLARIFICATION_REQUIRED' && !message.trim())}
                onClick={submitForReview}>
                {data.status === 'CLARIFICATION_REQUIRED' ? 'Resubmit for verification' : 'Submit for verification'}
              </Button>
              <p className="mt-3 text-body-sm text-on-surface-variant">Documents are stored privately and never shown publicly.</p>
            </Card>
          )}
          <Card title="History">
            <VerificationTimeline events={data.events} />
          </Card>
        </div>
      </div>
    </div>
  );
}
