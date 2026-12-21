'use client';
/* eslint-disable @next/next/no-img-element */
import {
  ALLOWED_UPLOAD_TYPES,
  MAX_UPLOAD_BYTES,
  type DocumentKind,
  type IdentityVerificationDto,
  type RegistrationStatusDto,
  type SalonDto,
  type VerificationDocumentDto,
} from '@bossone/shared';
import { useEffect, useRef, useState } from 'react';
import { useT } from '@/i18n/provider';
import type { TKey } from '@/i18n/translate';
import { apiFetch } from '@/lib/api';
import { uploadDocument } from '@/lib/uploads';
import { Alert, Icon } from '../ui';
import { CheckItem, StepFooter } from './shared';

type Docs = Partial<Record<DocumentKind, VerificationDocumentDto>>;

function fileProblem(file: File, t: (k: TKey) => string): string | null {
  if (!(ALLOWED_UPLOAD_TYPES as readonly string[]).includes(file.type)) return t('register.r03.fileType');
  if (file.size > MAX_UPLOAD_BYTES) return t('register.r03.fileSize');
  return null;
}

/**
 * R03 - Identity information: NIC front and back, a live photo (camera, or a file as fallback)
 * and an optional business document. Files go straight to the private bucket through signed URLs.
 * Continuing submits them for background review; the customer never waits for approval.
 */
export function StepIdentity({ status, onBack, onDone }: { status: RegistrationStatusDto; onBack: () => void; onDone: (s: RegistrationStatusDto) => void }) {
  const { t } = useT();
  const [docs, setDocs] = useState<Docs>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const salonId = status.salon?.id;
  const submitted = status.identityStatus !== 'NOT_SUBMITTED';

  useEffect(() => {
    (async () => {
      try {
        const identity = await apiFetch<IdentityVerificationDto>('/account/verification');
        const next: Docs = {};
        for (const d of identity.documents) next[d.kind] = d;
        if (salonId) {
          const salon = await apiFetch<SalonDto>(`/salons/${salonId}`);
          for (const d of salon.documents) if (d.kind === 'BUSINESS_DOCUMENT') next.BUSINESS_DOCUMENT = d;
        }
        setDocs(next);
      } catch {
        // previews are optional; uploads still work
      }
    })();
  }, [salonId]);

  const got = (kind: DocumentKind) => !!docs[kind] || status.documents.includes(kind);
  const ready = got('NIC_FRONT') && got('NIC_BACK') && got('SELFIE');
  const onUploaded = (doc: VerificationDocumentDto) => setDocs((d) => ({ ...d, [doc.kind]: doc }));

  async function next() {
    if (!ready) return setError(t('register.r03.missing'));
    setBusy(true);
    setError(null);
    try {
      onDone(await apiFetch<RegistrationStatusDto>('/account/registration/identity/complete', { method: 'POST' }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="step-panel space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-6">
        <div className="flex gap-4">
          <span className="clay relative flex h-16 w-16 shrink-0 items-center justify-center">
            <Icon name="badge" className="!text-[28px] text-brand-blue" />
            <span className="absolute -right-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full bg-gold text-on-gold"><Icon name="star" filled className="!text-[13px]" /></span>
          </span>
          <div>
            <h1 className="flex flex-wrap items-center gap-3 font-display text-[28px] font-bold leading-tight text-[#0f2042] dark:text-on-surface md:text-[34px]">
              {t('register.r03.title')}
              <span className="rounded-full bg-brand-blue-soft px-3 py-1 font-sans text-label-md text-brand-blue">{t('register.r03.badge')}</span>
            </h1>
            <p className="mt-2 max-w-[620px] text-body-lg text-on-surface-variant">{t('register.r03.subtitle')}</p>
          </div>
        </div>
        <p className="glass-panel flex max-w-[420px] items-start gap-2 rounded-2xl px-4 py-3 text-body-sm text-on-surface">
          <Icon name="lock" className="mt-0.5 !text-[18px] text-brand-blue" /> {t('register.r03.privacy')}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <div className="space-y-6">
          {/* 1. NIC */}
          <section className="rounded-2xl border border-border bg-surface-container-lowest p-5 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-display text-headline-sm text-on-surface">
                <span className="h-6 w-1.5 rounded-full bg-brand-blue" /> 1. {t('register.r03.nicTitle')}
                <span className="rounded-full bg-error-container px-2 py-0.5 font-sans text-label-sm uppercase text-on-error-container">{t('common.required')}</span>
              </h2>
              <span className="text-label-md text-on-surface-variant">{t('register.r03.nicCard')}</span>
            </div>
            <p className="mt-2 text-body-md text-on-surface-variant">{t('register.r03.nicBody')}</p>
            <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2 rounded-xl bg-input px-3 py-2 text-label-md text-on-surface">
              {(['tip1', 'tip2', 'tip3', 'tip4'] as const).map((tip, i) => (
                <li key={tip} className="flex items-center gap-1.5">
                  <Icon name={['image', 'bolt', 'light_mode', 'edit'][i]} className="!text-[16px] text-brand-blue" /> {t(`register.r03.${tip}`)}
                </li>
              ))}
            </ul>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <UploadCard kind="NIC_FRONT" label={t('register.r03.front')} doc={docs.NIC_FRONT} has={got('NIC_FRONT')} locked={submitted} onUploaded={onUploaded} />
              <UploadCard kind="NIC_BACK" label={t('register.r03.backSide')} doc={docs.NIC_BACK} has={got('NIC_BACK')} locked={submitted} onUploaded={onUploaded} />
            </div>
          </section>

          {/* 3. Business document (optional) */}
          <section className="rounded-2xl border border-border bg-surface-container-lowest p-5 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex flex-wrap items-center gap-2 text-title-lg text-on-surface">
                <span className="h-6 w-1.5 rounded-full bg-on-surface-variant" /> 3. {t('register.r03.businessTitle')}
                <span className="rounded-full bg-brand-blue-soft px-2.5 py-0.5 text-label-md text-brand-blue">{t('register.r03.businessBadge')}</span>
              </h2>
              <span className="text-label-md text-on-surface-variant">{t('register.r03.canSkip')}</span>
            </div>
            <p className="mt-2 text-body-md text-on-surface-variant">{t('register.r03.businessBody')}</p>
            {salonId && (
              <div className="mt-4 max-w-sm">
                <UploadCard kind="BUSINESS_DOCUMENT" label={t('register.r03.businessTitle')} doc={docs.BUSINESS_DOCUMENT} has={!!docs.BUSINESS_DOCUMENT} salonId={salonId} locked={false} onUploaded={onUploaded} />
              </div>
            )}
          </section>
        </div>

        <div className="space-y-6">
          {/* 2. Live photo */}
          <section className="rounded-2xl border border-border bg-surface-container-lowest p-5 md:p-6">
            <h2 className="flex flex-wrap items-center gap-2 font-display text-headline-sm text-on-surface">
              <span className="h-6 w-1.5 rounded-full bg-brand-blue" /> 2. {t('register.r03.selfieTitle')}
              <span className="rounded-full bg-error-container px-2 py-0.5 font-sans text-label-sm uppercase text-on-error-container">{t('common.required')}</span>
            </h2>
            <p className="mt-2 text-body-md text-on-surface-variant">{t('register.r03.selfieBody')}</p>
            <div className="mt-4">
              <SelfieCamera doc={docs.SELFIE} has={got('SELFIE')} locked={submitted} onUploaded={onUploaded} />
            </div>
            <p className="mt-3 flex items-center gap-2 rounded-xl bg-input px-3 py-2 text-body-sm text-on-surface">
              <Icon name="photo_camera" className="!text-[16px] text-brand-blue" /> {t('register.r03.cameraNote')}
            </p>
          </section>

          <section className="flex gap-3 rounded-2xl bg-brand-blue-soft p-5">
            <Icon name="shield" className="mt-0.5 text-brand-blue" />
            <p>
              <span className="block text-title-md text-on-surface">{t('register.r03.protectionTitle')}</span>
              <span className="mt-1 block text-body-md text-on-surface-variant">{t('register.r03.protectionBody')}</span>
            </p>
          </section>
        </div>
      </div>

      <p className="flex items-center justify-center gap-2 rounded-xl bg-brand-blue-soft px-4 py-3 text-center text-label-lg text-brand-blue">
        <Icon name="lock" className="!text-[16px]" /> {t('register.r03.zeroWait')}
      </p>

      {error && <Alert tone="error">{error}</Alert>}

      <StepFooter
        back={
          <button type="button" onClick={onBack} className="inline-flex items-center gap-1 text-label-lg text-on-surface-variant hover:text-brand-blue">
            <Icon name="arrow_back" className="!text-[18px]" /> {t('register.r03.back')}
          </button>
        }
        checks={
          <span className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <CheckItem ok={got('NIC_FRONT')}>{t('register.r03.checkFront')}</CheckItem>
            <CheckItem ok={got('NIC_BACK')}>{t('register.r03.checkBack')}</CheckItem>
            <CheckItem ok={got('SELFIE')}>{t('register.r03.checkSelfie')}</CheckItem>
            <CheckItem ok={!!docs.BUSINESS_DOCUMENT}>{t('register.r03.checkBusiness')}</CheckItem>
          </span>
        }
      >
        <div className="text-right">
          <button
            type="button"
            disabled={busy || !ready}
            onClick={next}
            className="btn-press flex h-12 items-center gap-2 rounded-xl bg-brand-blue px-6 text-title-md text-on-brand-blue shadow-[0_12px_24px_-14px_rgb(23_86_169/0.9)] hover:bg-brand-blue-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy && <Icon name="progress_activity" className="animate-spin" />}
            {t('register.r03.continue')} <Icon name="arrow_forward" />
          </button>
          <p className="mt-2 text-body-sm text-on-surface-variant">{t('register.r03.declaration')}</p>
        </div>
      </StepFooter>
    </div>
  );
}

function UploadCard({
  kind,
  label,
  doc,
  has,
  salonId,
  locked,
  onUploaded,
}: {
  kind: DocumentKind;
  label: string;
  doc?: VerificationDocumentDto;
  has: boolean;
  salonId?: string;
  locked: boolean;
  onUploaded: (doc: VerificationDocumentDto) => void;
}) {
  const { t } = useT();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState<string | null>(null);
  const isPdf = !!doc?.url?.includes('.pdf');

  async function pick(file: File | undefined) {
    if (!file) return;
    const problem = fileProblem(file, t);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    try {
      onUploaded(await uploadDocument(kind, file, salonId));
      setName(file.name);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }

  return (
    <div className={`rounded-2xl border p-3 transition ${has ? 'border-brand-blue/30 bg-brand-blue-soft/50' : 'border-dashed border-border bg-input'}`}>
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-label-lg text-on-surface"><Icon name="badge" className="!text-[18px] text-brand-blue" /> {label}</p>
        {has && <span className="inline-flex items-center gap-1 rounded-full bg-brand-blue px-2 py-0.5 text-label-sm text-on-brand-blue"><Icon name="check" className="!text-[12px]" /> {t('register.r03.uploaded')}</span>}
      </div>
      <button
        type="button"
        disabled={locked || busy}
        onClick={() => input.current?.click()}
        className="mt-3 flex aspect-[16/10] w-full items-center justify-center overflow-hidden rounded-xl bg-surface-container-lowest transition hover:ring-2 hover:ring-brand-blue/30 disabled:cursor-default"
        aria-label={`${has ? t('common.replace') : t('register.r03.upload')}: ${label}`}
      >
        {busy ? (
          <span className="flex flex-col items-center gap-2 text-body-sm text-on-surface-variant"><Icon name="progress_activity" className="animate-spin !text-[28px]" /> {t('register.r03.uploading')}</span>
        ) : doc?.url && !isPdf ? (
          <img src={doc.url} alt={label} className="h-full w-full object-cover" />
        ) : has ? (
          <span className="flex items-center gap-2 text-body-md text-on-surface"><Icon name="picture_as_pdf" /> {isPdf ? t('register.r03.pdfUploaded') : t('register.r03.uploaded')}</span>
        ) : (
          <span className="flex flex-col items-center gap-1 text-body-sm text-on-surface-variant">
            <Icon name="upload_file" className="!text-[32px] text-brand-blue" /> {t('register.r03.upload')}
          </span>
        )}
      </button>
      <div className="mt-2 flex items-center justify-between gap-2 text-body-sm">
        <span className="truncate text-on-surface-variant">{name ?? (has ? t('register.r03.ready') : t('register.r03.noFile'))}</span>
        {has && !locked && (
          <button type="button" onClick={() => input.current?.click()} className="shrink-0 text-label-md text-brand-blue hover:underline">{t('common.replace')}</button>
        )}
      </div>
      {error && <p role="alert" className="mt-2 text-body-sm text-error">{error}</p>}
      <input ref={input} type="file" accept={kind === 'BUSINESS_DOCUMENT' ? 'image/jpeg,image/png,image/webp,application/pdf' : 'image/jpeg,image/png,image/webp'} hidden onChange={(e) => pick(e.target.files?.[0])} />
    </div>
  );
}

function SelfieCamera({ doc, has, locked, onUploaded }: { doc?: VerificationDocumentDto; has: boolean; locked: boolean; onUploaded: (doc: VerificationDocumentDto) => void }) {
  const { t } = useT();
  const video = useRef<HTMLVideoElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => stream?.getTracks().forEach((track) => track.stop()), [stream]);

  async function start() {
    setError(null);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 1280, height: 720 } });
      setStream(s);
      requestAnimationFrame(() => {
        if (video.current) video.current.srcObject = s;
      });
    } catch {
      setError(t('register.r03.cameraUnavailable'));
    }
  }

  async function upload(blob: Blob) {
    setBusy(true);
    setError(null);
    try {
      onUploaded(await uploadDocument('SELFIE', blob));
      stream?.getTracks().forEach((track) => track.stop());
      setStream(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function capture() {
    const v = video.current;
    if (!v || !v.videoWidth) return setError(t('register.r03.captureFailed'));
    const canvas = document.createElement('canvas');
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    canvas.getContext('2d')?.drawImage(v, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
    if (!blob) return setError(t('register.r03.captureFailed'));
    await upload(blob);
  }

  return (
    <div>
      <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-2xl bg-[#0f2042]">
        <video ref={video} autoPlay playsInline muted className={`h-full w-full scale-x-[-1] object-cover ${stream ? '' : 'hidden'}`} />
        {!stream && doc?.url && <img src={doc.url} alt={t('register.r03.selfieTitle')} className="h-full w-full object-cover" />}
        {!stream && !doc?.url && (
          <span className="flex flex-col items-center gap-2 px-6 text-center text-body-md text-white/80">
            <Icon name="face" className="!text-[48px] text-gold" /> {has ? t('register.r03.uploaded') : t('register.r03.selfieBody')}
          </span>
        )}
        {stream && (
          <>
            <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1 text-label-md text-[#0f2042]">
              <span className="h-2 w-2 animate-pulse rounded-full bg-red-600" /> {t('register.r03.cameraLive')}
            </span>
            <span aria-hidden className="pointer-events-none absolute inset-y-[12%] left-1/2 aspect-[3/4] -translate-x-1/2 rounded-[50%] border-2 border-dashed border-white/90" />
          </>
        )}
        {has && !stream && (
          <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-brand-blue px-3 py-1 text-label-md text-white"><Icon name="verified" className="!text-[14px]" /> {t('register.r03.ready')}</span>
        )}
      </div>
      {error && <div className="mt-3"><Alert tone="error">{error}</Alert></div>}
      {!locked && (
        <div className="mt-3 flex flex-wrap gap-2">
          {stream ? (
            <button type="button" disabled={busy} onClick={capture} className="btn-press flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-gold px-4 text-label-lg text-on-gold disabled:opacity-60">
              <Icon name={busy ? 'progress_activity' : 'photo_camera'} className={busy ? 'animate-spin' : ''} /> {t('register.r03.capture')}
            </button>
          ) : (
            <button type="button" onClick={start} className="btn-press flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-brand-blue px-4 text-label-lg text-on-brand-blue">
              <Icon name="photo_camera" /> {has ? t('register.r03.retake') : t('register.r03.startCamera')}
            </button>
          )}
          <button type="button" disabled={busy} onClick={() => fileInput.current?.click()} className="neu-icon flex h-11 items-center gap-2 rounded-xl px-4 text-label-lg text-on-surface">
            <Icon name="upload" /> {t('register.r03.uploadInstead')}
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="user"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              const problem = fileProblem(f, t);
              if (problem) return setError(problem);
              await upload(f);
            }}
          />
        </div>
      )}
      <ul className="mt-3 grid grid-cols-2 gap-2 text-body-sm text-on-surface-variant">
        {(['selfieHint1', 'selfieHint2', 'selfieHint3', 'selfieHint4'] as const).map((h) => (
          <li key={h} className="flex items-center gap-1.5"><Icon name="check" className="!text-[14px] text-brand-blue" /> {t(`register.r03.${h}`)}</li>
        ))}
      </ul>
    </div>
  );
}
