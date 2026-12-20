'use client';

import {
  SRI_LANKA_DISTRICTS,
  SRI_LANKA_PROVINCES,
  type DocumentKind,
  type VerificationDocumentDto,
  type VerificationEventDto,
} from '@bossone/shared';
import { useEffect, useRef, useState } from 'react';
import { checkFile, uploadDocument } from '@/lib/uploads';
import { Alert, Button, Field, Icon, Input, Select } from './ui';
import { LocationPicker, type PinValue } from './location-picker';

/* ---------------- Document upload box ---------------- */

export function DocumentUpload({
  kind,
  label,
  hint,
  salonId,
  current,
  locked,
  onUploaded,
}: {
  kind: DocumentKind;
  label: string;
  hint?: string;
  salonId?: string;
  current?: VerificationDocumentDto;
  locked?: boolean;
  onUploaded: (doc: VerificationDocumentDto) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pick(file: File | undefined) {
    if (!file) return;
    const problem = checkFile(file);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    try {
      onUploaded(await uploadDocument(kind, file, salonId));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }

  const isPdf = current?.url?.includes('.pdf');

  return (
    <div className="rounded-xl border border-outline-variant/60 bg-surface-container-low p-4">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-label-lg">{label}</p>
        {current && <span className="flex items-center gap-1 text-label-sm text-green-700"><Icon name="check_circle" className="!text-[16px]" /> Uploaded</span>}
      </div>
      <div className="flex aspect-[16/10] items-center justify-center overflow-hidden rounded-lg border border-dashed border-outline-variant bg-surface-container-lowest">
        {current?.url && !isPdf ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={current.url} alt={label} className="h-full w-full object-cover" />
        ) : current ? (
          <span className="flex items-center gap-2 text-body-md"><Icon name="picture_as_pdf" /> PDF uploaded</span>
        ) : (
          <span className="flex flex-col items-center gap-1 text-body-sm text-on-surface-variant">
            <Icon name="upload_file" className="!text-[32px]" /> No file yet
          </span>
        )}
      </div>
      {hint && <p className="mt-2 text-body-sm text-on-surface-variant">{hint}</p>}
      {error && <div className="mt-2"><Alert tone="error">{error}</Alert></div>}
      {!locked && (
        <>
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" hidden onChange={(e) => pick(e.target.files?.[0])} />
          <Button type="button" variant="secondary" icon={current ? 'sync' : 'upload'} className="mt-3" full loading={busy} onClick={() => input.current?.click()}>
            {current ? 'Replace' : 'Upload'}
          </Button>
        </>
      )}
    </div>
  );
}

/* ---------------- Live selfie capture ---------------- */

/**
 * Takes a selfie with the device camera (getUserMedia). Falls back to a file picker when there
 * is no camera or permission is denied. The photo is uploaded like any other document.
 */
export function SelfieCapture({ current, locked, onUploaded }: { current?: VerificationDocumentDto; locked?: boolean; onUploaded: (doc: VerificationDocumentDto) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => () => stream?.getTracks().forEach((t) => t.stop()), [stream]);

  async function start() {
    setError(null);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 1280, height: 720 } });
      setStream(s);
      if (video.current) video.current.srcObject = s;
    } catch {
      setError('Camera not available. Allow camera access, or upload a photo instead.');
    }
  }

  async function capture() {
    const v = video.current;
    if (!v) return;
    const canvas = document.createElement('canvas');
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    canvas.getContext('2d')?.drawImage(v, 0, 0);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.9));
    if (!blob) return setError('Could not capture the photo');
    setBusy(true);
    try {
      onUploaded(await uploadDocument('SELFIE', blob));
      stream?.getTracks().forEach((t) => t.stop());
      setStream(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-xl bg-primary-container">
        <video ref={video} autoPlay playsInline muted className={`h-full w-full object-cover ${stream ? '' : 'hidden'}`} />
        {!stream && current?.url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={current.url} alt="Your selfie" className="h-full w-full object-cover" />
        )}
        {!stream && !current && (
          <span className="flex flex-col items-center gap-2 text-on-primary-container">
            <Icon name="face" className="!text-[48px]" /> Start the camera to take your selfie
          </span>
        )}
        {stream && <div className="pointer-events-none absolute inset-y-6 left-1/2 aspect-[3/4] -translate-x-1/2 rounded-[50%] border-2 border-dashed border-secondary-container" />}
      </div>
      {error && <Alert tone="error">{error}</Alert>}
      {!locked && (
        <div className="flex flex-wrap gap-2">
          {stream ? (
            <Button variant="accent" icon="photo_camera" loading={busy} onClick={capture}>Capture photo</Button>
          ) : (
            <Button variant="accent" icon="photo_camera" onClick={start}>{current ? 'Retake with camera' : 'Start camera'}</Button>
          )}
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-outline-variant px-4 py-2.5 text-label-lg hover:bg-surface-container">
            <Icon name="upload" /> Upload photo
            <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const problem = checkFile(f);
              if (problem) return setError(problem);
              setBusy(true);
              try { onUploaded(await uploadDocument('SELFIE', f)); } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
            }} />
          </label>
        </div>
      )}
      <ul className="grid grid-cols-2 gap-2 text-body-sm text-on-surface-variant md:grid-cols-4">
        {['Face the camera', 'Good, even light', 'No sunglasses or hat', 'Only you in the photo'].map((t) => (
          <li key={t} className="flex items-center gap-1.5"><Icon name="check" className="!text-[16px]" /> {t}</li>
        ))}
      </ul>
    </div>
  );
}

/* ---------------- Sri Lankan location fields ---------------- */

export interface LocationValue extends PinValue {
  street: string;
  city: string;
  district: string;
  province: string;
  postalCode: string;
}

/**
 * The written address, plus the map-pin boundary.
 *
 * The typed address is authoritative: a pin is optional here and stays optional,
 * so a customer can always save and use an address with no coordinates. The pin
 * itself is owned by LocationPicker, which is where a Google Maps picker and
 * autocomplete will be added without touching this form or checkout.
 */
export function LocationFields({ value, onChange, disabled, streetLabel = 'Street address' }: { value: LocationValue; onChange: (v: LocationValue) => void; disabled?: boolean; streetLabel?: string }) {
  const set = (k: keyof LocationValue) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    onChange({ ...value, [k]: e.target.value, ...(k === 'province' ? { district: '' } : {}) });

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="md:col-span-2">
        <Field label={streetLabel} required>
          {(id) => <Input id={id} disabled={disabled} value={value.street} onChange={set('street')} placeholder="No. 48/2, Ward Place" />}
        </Field>
      </div>
      <Field label="Province" required>
        {(id) => <Select id={id} disabled={disabled} value={value.province} onChange={set('province')} options={SRI_LANKA_PROVINCES} placeholder="Select province" />}
      </Field>
      <Field label="District" required>
        {(id) => <Select id={id} disabled={disabled || !value.province} value={value.district} onChange={set('district')} options={SRI_LANKA_DISTRICTS[value.province] ?? []} placeholder="Select district" />}
      </Field>
      <Field label="City / town" required>
        {(id) => <Input id={id} disabled={disabled} value={value.city} onChange={set('city')} />}
      </Field>
      <Field label="Postal code">
        {(id) => <Input id={id} disabled={disabled} inputMode="numeric" maxLength={5} value={value.postalCode} onChange={set('postalCode')} />}
      </Field>
      <div className="md:col-span-2">
        <LocationPicker value={value} onChange={(pin) => onChange({ ...value, ...pin })} disabled={disabled} />
      </div>
    </div>
  );
}

/* ---------------- Verification history ---------------- */

const EVENT_TEXT: Record<VerificationEventDto['type'], [string, string]> = {
  SUBMITTED: ['send', 'Submitted for review'],
  RESUBMITTED: ['send', 'Resubmitted'],
  APPROVED: ['verified', 'Approved'],
  REJECTED: ['block', 'Rejected'],
  CLARIFICATION_REQUESTED: ['report', 'Clarification requested'],
  CLARIFICATION_RESPONDED: ['reply', 'You replied'],
};

export function VerificationTimeline({ events }: { events: VerificationEventDto[] }) {
  if (!events.length) return <p className="text-body-sm text-on-surface-variant">No activity yet.</p>;
  return (
    <ol className="space-y-3">
      {events.map((e) => {
        const [icon, text] = EVENT_TEXT[e.type];
        return (
          <li key={e.id} className="flex gap-3">
            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${e.byStaff ? 'bg-primary-container text-on-primary' : 'bg-surface-container-high'}`}>
              <Icon name={icon} className="!text-[16px]" />
            </span>
            <div>
              <p className="text-label-lg">{text} <span className="text-body-sm font-normal text-on-surface-variant">· {new Date(e.createdAt).toLocaleString('en-LK')}</span></p>
              {e.message && <p className="mt-0.5 rounded-lg bg-surface-container-low p-2 text-body-md">{e.message}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** The latest message from staff asking for clarification, if any. */
export function latestClarification(events: VerificationEventDto[]): string | null {
  const e = events.find((x) => x.type === 'CLARIFICATION_REQUESTED');
  return e?.message ?? null;
}
