'use client';
/* eslint-disable @next/next/no-img-element */
import {
  EVIDENCE_REQUIRED,
  evidenceProblem,
  INSPECTION_OUTCOMES,
  inspectionLineProblem,
  type EvidenceUploadDto,
  type InspectionCounts,
  type InspectionDto,
  type InspectionOutcome,
  type OrderDto,
} from '@bossone/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '@/i18n/provider';
import { apiFetch } from '@/lib/api';
import { createClient } from '@/lib/supabase';
import { useShop } from '../shop-context';
import { Icon, Modal } from '../ui';

const BUCKET = 'delivery-evidence';
/** The four problem outcomes the customer types; "accepted" is what is left. */
const PROBLEMS = INSPECTION_OUTCOMES.filter((k) => k !== 'accepted') as Exclude<InspectionOutcome, 'accepted'>[];
const ICON: Record<InspectionOutcome, string> = {
  accepted: 'check_circle',
  damaged: 'broken_image',
  missing: 'help',
  incorrect: 'swap_horiz',
  rejected: 'block',
};

type Draft = Record<string, InspectionCounts & { note: string }>;

function draftFrom(i: InspectionDto): Draft {
  return Object.fromEntries(i.lines.map((l) => [l.orderItemId, { accepted: l.accepted, damaged: l.damaged, missing: l.missing, incorrect: l.incorrect, rejected: l.rejected, note: l.note ?? '' }]));
}

/**
 * H09 - Delivery inspection & damage report. Shown on the order page while the deliverer is at the
 * branch (the deliverer reports arriving). The customer records, per product, how many units are
 * accepted, damaged, missing, incorrect or rejected, with live photos/videos for damaged or wrong
 * items. Once submitted it can't be changed; returns never go back on sale automatically.
 */
export function InspectionPanel({ order, onChange }: { order: OrderDto; onChange: (o: OrderDto) => void }) {
  const { t, locale } = useT();
  const { toast } = useShop();
  const [inspection, setInspection] = useState<InspectionDto | null>(order.inspection);
  const [draft, setDraft] = useState<Draft>(() => (order.inspection ? draftFrom(order.inspection) : {}));
  const [note, setNote] = useState(order.inspection?.note ?? '');
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [viewing, setViewing] = useState<InspectionDto['evidence'][number] | null>(null);
  const fileFor = useRef<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // Keep in step when the order refreshes (e.g. another device submitted).
  useEffect(() => {
    if (order.inspection && order.inspection.status !== inspection?.status) {
      setInspection(order.inspection);
      setDraft(draftFrom(order.inspection));
    }
  }, [order.inspection, inspection?.status]);

  const submitted = inspection?.status === 'SUBMITTED';
  const problems = useMemo(() => {
    if (!inspection) return new Map<string, string>();
    const m = new Map<string, string>();
    for (const l of inspection.lines) {
      const d = draft[l.orderItemId];
      if (!d) continue;
      const p = inspectionLineProblem(d, l.ordered);
      if (p) m.set(l.orderItemId, t('inspect.sumProblem', { qty: l.ordered }));
      else if (EVIDENCE_REQUIRED.some((k) => d[k] > 0) && !inspection.evidence.some((e) => e.orderItemId === l.orderItemId || e.orderItemId === null)) {
        m.set(l.orderItemId, t('inspect.needEvidence'));
      }
    }
    return m;
  }, [draft, inspection, t]);

  if (!order.canInspect && !inspection) return null;

  async function start() {
    setBusy('start');
    try {
      const i = await apiFetch<InspectionDto>(`/orders/${order.id}/inspection`, { method: 'POST' });
      setInspection(i);
      setDraft(draftFrom(i));
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(null);
    }
  }

  function setProblem(itemId: string, ordered: number, key: Exclude<InspectionOutcome, 'accepted'>, value: number) {
    setDraft((d) => {
      const cur = d[itemId];
      const next = { ...cur, [key]: Math.max(0, Math.min(ordered, Math.floor(value) || 0)) };
      const others = PROBLEMS.reduce((n, k) => n + next[k], 0);
      next.accepted = Math.max(0, ordered - others);
      return { ...d, [itemId]: next };
    });
  }

  function pick(itemId: string | null) {
    fileFor.current = itemId;
    fileInput.current?.click();
  }

  async function upload(file: File) {
    const problem = evidenceProblem(file.type, file.size);
    if (problem) return toast(t('inspect.fileProblem'), 'error');
    setBusy('upload');
    try {
      const target = await apiFetch<EvidenceUploadDto>(`/orders/${order.id}/inspection/evidence`, {
        method: 'POST',
        body: JSON.stringify({ orderItemId: fileFor.current ?? undefined, name: file.name || 'capture', type: file.type, size: file.size }),
      });
      const { error } = await createClient().storage.from(BUCKET).uploadToSignedUrl(target.path, target.token, file, { contentType: file.type });
      if (error) throw new Error(t('inspect.uploadFailed'));
      setInspection(await apiFetch<InspectionDto>(`/orders/${order.id}/inspection/evidence/${target.evidenceId}/confirm`, { method: 'POST' }));
      toast(t('inspect.added'), 'success');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(null);
    }
  }

  async function remove(evidenceId: string) {
    setBusy(`rm-${evidenceId}`);
    try {
      setInspection(await apiFetch<InspectionDto>(`/orders/${order.id}/inspection/evidence/${evidenceId}`, { method: 'DELETE' }));
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(null);
    }
  }

  async function submit() {
    if (!inspection) return;
    setBusy('submit');
    try {
      const saved = await apiFetch<InspectionDto>(`/orders/${order.id}/inspection/submit`, {
        method: 'POST',
        body: JSON.stringify({
          note: note.trim() || undefined,
          lines: inspection.lines.map((l) => {
            const d = draft[l.orderItemId];
            return { orderItemId: l.orderItemId, accepted: d.accepted, damaged: d.damaged, missing: d.missing, incorrect: d.incorrect, rejected: d.rejected, note: d.note.trim() || undefined };
          }),
        }),
      });
      setInspection(saved);
      setConfirm(false);
      onChange({ ...order, inspection: saved, canInspect: false });
      toast(t('inspect.submitted'), 'success');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(null);
    }
  }

  const totals = inspection
    ? INSPECTION_OUTCOMES.reduce((acc, k) => ({ ...acc, [k]: inspection.lines.reduce((n, l) => n + (submitted ? l[k] : (draft[l.orderItemId]?.[k] ?? 0)), 0) }), {} as InspectionCounts)
    : null;

  return (
    <section className="glass-card inspect-card rounded-[28px] p-5 md:p-6" aria-labelledby="inspect-title">
      <input
        ref={fileInput}
        type="file"
        accept="image/*,video/*"
        capture="environment"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void upload(f);
        }}
      />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="gold-chip flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"><Icon name="fact_check" /></span>
          <div>
            <h2 id="inspect-title" className="font-display text-[22px] text-on-surface">{t('inspect.title')}</h2>
            <p className="text-body-md text-on-surface-variant">{submitted ? t('inspect.submittedText') : t('inspect.text')}</p>
          </div>
        </div>
        {submitted ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-success/15 px-3 py-1.5 text-label-md text-success">
            <Icon name="verified" className="!text-[16px]" /> {t('inspect.done')}
          </span>
        ) : (
          <span className="pulse-dot inline-flex items-center gap-1.5 rounded-full bg-gold/20 px-3 py-1.5 text-label-md text-[#7a5500] dark:text-gold">
            <Icon name="local_shipping" className="!text-[16px]" /> {t('inspect.delivererHere')}
          </span>
        )}
      </div>

      {!inspection && (
        <div className="mt-5 rounded-2xl border border-dashed border-gold/60 bg-gold/5 p-5">
          <ul className="space-y-2 text-body-md text-on-surface">
            {(['inspect.step1', 'inspect.step2', 'inspect.step3'] as const).map((k, i) => (
              <li key={k} className="flex items-start gap-2">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-navy-deep text-[12px] font-bold text-gold dark:bg-gold dark:text-navy-deep">{i + 1}</span>
                {t(k)}
              </li>
            ))}
          </ul>
          <button type="button" disabled={busy === 'start'} onClick={() => void start()} className="btn-press bg-gold mt-5 inline-flex h-12 items-center gap-2 rounded-2xl px-5 text-label-lg text-on-gold disabled:opacity-60">
            <Icon name={busy === 'start' ? 'progress_activity' : 'play_arrow'} className={busy === 'start' ? 'animate-spin' : ''} /> {t('inspect.start')}
          </button>
        </div>
      )}

      {inspection && totals && (
        <>
          <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {INSPECTION_OUTCOMES.map((k) => (
              <div key={k} className={`rounded-2xl p-3 ${k === 'accepted' ? 'col-span-2 bg-success/10 sm:col-span-1' : totals[k] > 0 ? 'bg-gold/15' : 'bg-surface-container-low'}`}>
                <p className="flex items-center gap-1 text-label-sm uppercase tracking-[0.05em] text-on-surface-variant">
                  <Icon name={ICON[k]} className="!text-[15px]" /> {t(`inspect.k.${k}` as never)}
                </p>
                <p className="mt-1 font-display text-title-lg font-bold text-on-surface tabular">{totals[k]}</p>
              </div>
            ))}
          </div>

          <ul className="mt-5 space-y-3">
            {inspection.lines.map((l) => {
              const d = submitted ? l : draft[l.orderItemId];
              if (!d) return null;
              const files = inspection.evidence.filter((e) => e.orderItemId === l.orderItemId);
              const problem = submitted ? null : problems.get(l.orderItemId);
              return (
                <li key={l.orderItemId} className={`rounded-2xl border p-4 ${problem ? 'border-error/50' : 'border-border'} bg-surface-container-lowest/70`}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-display text-title-sm font-semibold text-on-surface">{l.productName}</p>
                      <p className="text-body-sm text-on-surface-variant">
                        {l.variantName} · <span className="font-mono">{l.sku}</span> · {t('inspect.ordered', { qty: l.ordered })}
                      </p>
                    </div>
                    <span className="rounded-full bg-success/15 px-3 py-1 text-label-md text-success tabular">{t('inspect.acceptedN', { n: d.accepted })}</span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {PROBLEMS.map((k) => (
                      <label key={k} className="block">
                        <span className="flex items-center gap-1 text-label-sm text-on-surface-variant">
                          <Icon name={ICON[k]} className="!text-[14px]" /> {t(`inspect.k.${k}` as never)}
                        </span>
                        {submitted ? (
                          <span className="mt-1 block font-display text-title-md text-on-surface tabular">{d[k]}</span>
                        ) : (
                          <span className="mt-1 flex h-10 items-center rounded-xl border border-border bg-input">
                            <button type="button" aria-label={t('inspect.less')} onClick={() => setProblem(l.orderItemId, l.ordered, k, d[k] - 1)} className="h-full px-2.5 text-on-surface-variant hover:text-on-surface disabled:opacity-40" disabled={d[k] === 0}>
                              <Icon name="remove" className="!text-[16px]" />
                            </button>
                            <input
                              inputMode="numeric"
                              aria-label={`${t(`inspect.k.${k}` as never)} – ${l.productName}`}
                              value={d[k]}
                              onChange={(e) => setProblem(l.orderItemId, l.ordered, k, Number(e.target.value.replace(/\D/g, '')))}
                              className="h-full w-full min-w-0 bg-transparent text-center text-body-md text-on-surface tabular focus:outline-none"
                            />
                            <button type="button" aria-label={t('inspect.more')} onClick={() => setProblem(l.orderItemId, l.ordered, k, d[k] + 1)} className="h-full px-2.5 text-on-surface-variant hover:text-on-surface disabled:opacity-40" disabled={d.accepted === 0}>
                              <Icon name="add" className="!text-[16px]" />
                            </button>
                          </span>
                        )}
                      </label>
                    ))}
                  </div>
                  {(files.length > 0 || (!submitted && EVIDENCE_REQUIRED.some((k) => d[k] > 0))) && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {files.map((f) => (
                        <EvidenceThumb key={f.id} file={f} onOpen={() => setViewing(f)} onRemove={submitted ? undefined : () => void remove(f.id)} busy={busy === `rm-${f.id}`} />
                      ))}
                      {!submitted && (
                        <button type="button" disabled={busy === 'upload'} onClick={() => pick(l.orderItemId)} className="inline-flex h-16 items-center gap-2 rounded-xl border border-dashed border-gold px-3 text-label-md text-[#7a5500] hover:bg-gold/10 disabled:opacity-60 dark:text-gold">
                          <Icon name={busy === 'upload' ? 'progress_activity' : 'photo_camera'} className={busy === 'upload' ? 'animate-spin' : ''} /> {t('inspect.addPhoto')}
                        </button>
                      )}
                    </div>
                  )}
                  {!submitted && (d.damaged + d.missing + d.incorrect + d.rejected > 0) && (
                    <input
                      value={d.note ?? ''}
                      maxLength={300}
                      onChange={(e) => setDraft((x) => ({ ...x, [l.orderItemId]: { ...x[l.orderItemId], note: e.target.value } }))}
                      placeholder={t('inspect.lineNote')}
                      aria-label={t('inspect.lineNote')}
                      className="mt-3 h-10 w-full rounded-xl border border-border bg-input px-3 text-body-sm text-on-surface focus:border-brand-blue focus:outline-none"
                    />
                  )}
                  {submitted && l.note && <p className="mt-2 text-body-sm text-on-surface-variant">“{l.note}”</p>}
                  {problem && (
                    <p role="alert" className="mt-2 flex items-center gap-1.5 text-body-sm text-error">
                      <Icon name="error" className="!text-[15px]" /> {problem}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>

          {!submitted && (
            <div className="mt-5 grid gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
              <label className="block">
                <span className="text-label-lg text-on-surface">{t('inspect.note')}</span>
                <textarea value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} className="mt-1.5 min-h-16 w-full rounded-xl border border-border bg-input px-3 py-2 text-body-md text-on-surface focus:border-brand-blue focus:outline-none" />
              </label>
              <button
                type="button"
                disabled={problems.size > 0 || !!busy}
                onClick={() => setConfirm(true)}
                className="btn-press inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-navy-deep px-5 text-label-lg text-on-navy disabled:cursor-not-allowed disabled:opacity-50 dark:bg-gold dark:text-on-gold"
              >
                <Icon name="task_alt" className="text-gold dark:text-on-gold" /> {t('inspect.submit')}
              </button>
            </div>
          )}
          {submitted && inspection.submittedAt && (
            <p className="mt-4 text-body-sm text-on-surface-variant">
              {t('inspect.submittedOn', { date: new Date(inspection.submittedAt).toLocaleString(locale === 'si' ? 'si-LK' : 'en-LK') })} · {t('inspect.afterNote')}
            </p>
          )}
        </>
      )}

      <Modal open={confirm} title={t('inspect.confirmTitle')} onClose={() => setConfirm(false)}>
        <p className="text-body-md text-on-surface-variant">{t('inspect.confirmText')}</p>
        {totals && (
          <ul className="mt-4 grid grid-cols-2 gap-2 text-body-md sm:grid-cols-3">
            {INSPECTION_OUTCOMES.map((k) => (
              <li key={k} className="rounded-xl bg-surface-container-low px-3 py-2">
                <span className="text-on-surface-variant">{t(`inspect.k.${k}` as never)}</span> <b className="tabular text-on-surface">{totals[k]}</b>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => setConfirm(false)} className="h-11 rounded-xl px-4 text-label-lg text-on-surface hover:bg-surface-container">{t('inspect.back')}</button>
          <button type="button" disabled={busy === 'submit'} onClick={() => void submit()} className="btn-press bg-gold h-11 rounded-xl px-4 text-label-lg text-on-gold disabled:opacity-60">
            {busy === 'submit' ? t('inspect.sending') : t('inspect.confirmSubmit')}
          </button>
        </div>
      </Modal>

      <Modal wide open={!!viewing} title={viewing?.name ?? ''} onClose={() => setViewing(null)}>
        {viewing?.url &&
          (viewing.type.startsWith('video/') ? (
            <video src={viewing.url} controls className="max-h-[60vh] w-full rounded-xl bg-black" />
          ) : (
            <img src={viewing.url} alt={viewing.name} className="max-h-[60vh] w-full rounded-xl object-contain" />
          ))}
      </Modal>
    </section>
  );
}

function EvidenceThumb({ file, onOpen, onRemove, busy }: { file: InspectionDto['evidence'][number]; onOpen: () => void; onRemove?: () => void; busy: boolean }) {
  const { t } = useT();
  const video = file.type.startsWith('video/');
  return (
    <span className="relative inline-flex">
      <button type="button" onClick={onOpen} aria-label={t('inspect.view', { name: file.name })} className="h-16 w-16 overflow-hidden rounded-xl bg-surface-container ring-1 ring-border">
        {file.url && !video ? <img src={file.url} alt="" className="h-full w-full object-cover" /> : <Icon name={video ? 'videocam' : 'image'} className="text-on-surface-variant" />}
      </button>
      {onRemove && (
        <button type="button" disabled={busy} onClick={onRemove} aria-label={t('inspect.remove')} className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-error text-on-error shadow disabled:opacity-60">
          <Icon name="close" className="!text-[14px]" />
        </button>
      )}
    </span>
  );
}
