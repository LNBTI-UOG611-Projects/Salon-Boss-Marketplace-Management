'use client';
/* eslint-disable @next/next/no-img-element */

import type { BannerDto, BannerLinkCheckDto, BannerVersionDto } from '@bossone/shared';
import { useEffect, useMemo, useState } from 'react';
import { Icon } from '../../icons';
import { fmtDateTime, fmtMoney, fmtNumber, qs, toLocalInput, useOwnerAction, useOwnerQuery } from '../data';
import { useOwnerT } from '../i18n';
import { Btn, DataState, InlineError, Pill, PillTabs, ReasonDialog, SlideOver, StatusPill } from '../ui';
import { DecisionBar, type ReviewChoice } from './decision-bar';

/** Banner proposal review (workflow 3.1): preview, decide, then publish now or on a date. */
export function BannerReview({ id, onClose, onChanged }: { id: string | null; onClose: () => void; onChanged?: () => void }) {
  const { t, tx, locale } = useOwnerT();
  const q = useOwnerQuery<BannerDto>(id ? `/owner/content/banners/${id}` : null);
  const act = useOwnerAction();
  const [versionId, setVersionId] = useState<string | null>(null);
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [withdrawing, setWithdrawing] = useState(false);
  const [scheduleAt, setScheduleAt] = useState('');

  const banner = q.data;
  const waiting = banner?.versions.find((v) => v.reviewStatus === 'SUBMITTED') ?? null;
  const shown = useMemo(() => banner?.versions.find((v) => v.id === versionId) ?? waiting ?? banner?.versions[0] ?? null, [banner, versionId, waiting]);
  const approved = banner?.versions.find((v) => v.reviewStatus === 'APPROVED') ?? null;

  useEffect(() => {
    setVersionId(null);
    setScheduleAt('');
  }, [id]);

  const after = (b: BannerDto | undefined) => {
    if (!b) return;
    q.setData(b);
    onChanged?.();
  };
  const decide = async (decision: ReviewChoice, note: string) => {
    if (!waiting) return;
    after(await act.send<BannerDto>(`/owner/content/banner-versions/${waiting.id}/review`, 'POST', { decision, note: note || undefined }));
  };
  const publish = async (when?: string) => after(await act.send<BannerDto>(`/owner/content/banners/${id}/publish`, 'POST', when ? { publishAt: new Date(when).toISOString() } : {}));

  return (
    <SlideOver
      open={!!id}
      onClose={onClose}
      wide
      icon="image"
      title={banner ? `${banner.reference} · ${shown?.heading ?? ''}` : t('common.loading')}
      subtitle={banner ? t('common.by', { name: banner.createdBy }) : undefined}
      badge={banner && <StatusPill status={banner.publication} />}
    >
      <DataState query={q} rows={6}>
        {(b) => (
          <div className="space-y-6">
            {shown && (
              <Section letter="A" title={t('bdesk.a')} icon="info">
                <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
                  <Field label={t('bdesk.submittedBy')} value={shown.submittedBy ?? b.createdBy} sub={tx('roles.SERVICE_MANAGER', 'Service Manager')} />
                  <Field label={t('bdesk.submittedAt')} value={shown.submittedAt ? fmtDateTime(shown.submittedAt, locale) : '—'} sub="Asia/Colombo (UTC+05:30)" />
                  <Field label={t('bdesk.placementLabel')} value={`${t('bdesk.placement')} · ${t('bdesk.placementSlot')}`} accent />
                  <Field label={t('bdesk.period')} value={`${shown.displayFrom ? fmtDateTime(shown.displayFrom, locale) : '—'} → ${shown.displayTo ? fmtDateTime(shown.displayTo, locale) : t('bdesk.always')}`} />
                </div>
              </Section>
            )}

            {shown && (
              <Section letter="B" title={t('bdesk.b')} icon="image" tag={<Pill tone="grey">{t('bdesk.readOnly')}</Pill>}>
                <div className="mb-3 flex justify-end sm:hidden">
                  <PillTabs
                    value={device}
                    onChange={setDevice}
                    items={[
                      { value: 'desktop', label: t('banner.desktop'), icon: 'devices' },
                      { value: 'mobile', label: t('banner.mobile'), icon: 'smartphone' },
                    ]}
                  />
                </div>
                <div className="hidden gap-3 sm:grid sm:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)]">
                  <div>
                    <p className="mb-1.5 text-[11.5px] font-semibold text-on-surface-variant">{t('bdesk.desktop')} · 21:8</p>
                    <BannerPreview v={shown} device="desktop" compact />
                  </div>
                  <div>
                    <p className="mb-1.5 text-[11.5px] font-semibold text-on-surface-variant">{t('bdesk.mobile')} · 4:5</p>
                    <BannerPreview v={shown} device="mobile" compact />
                  </div>
                </div>
                <div className="sm:hidden">
                  <BannerPreview v={shown} device={device} />
                </div>
                <div className="mt-3 space-y-3 rounded-2xl bg-surface-container-low/70 p-4 dark:bg-white/[0.03]">
                  <Field label={t('bdesk.headline')} value={shown.heading} />
                  {shown.description && <Field label={t('bdesk.supporting')} value={shown.description} plain />}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={t('bdesk.button')} value={t('banner.learnMore')} accent />
                    <Field label={t('bdesk.destination')} value={<code className="break-all text-[12.5px]">{shown.linkUrl}</code>} />
                  </div>
                </div>
              </Section>
            )}

            {shown && <LinkCheck url={shown.linkUrl} />}

            {waiting ? (
              <section className="rounded-2xl border border-[#f2b705]/40 bg-[#fff8e1] p-4 dark:bg-gold/10">
                <p className="mb-2 text-[11.5px] font-bold uppercase tracking-[0.08em] text-[#7a5600] dark:text-gold">D · {t('bdesk.d')}</p>
                <p className="mb-3 flex items-center gap-2 text-[14px] font-bold text-[#7a5600] dark:text-gold">
                  <Icon name="schedule" className="!text-[18px]" /> {t('review.current')} · {t('review.version', { n: waiting.version })}
                </p>
                <DecisionBar busy={act.busy} error={act.error} onDecide={decide} />
              </section>
            ) : null}

            {approved && (
              <section className="space-y-3 rounded-2xl bg-surface-container-low/80 p-4 dark:bg-white/[0.04]">
                <h3 className="font-display text-[16px] font-bold text-on-surface">{t('banner.publication')}</h3>
                <p className="text-[13px] text-on-surface-variant">{t('banner.publishHint')}</p>
                {b.publication === 'PUBLISHED' && b.publishedAt && <p className="text-[13.5px] font-semibold text-success">{t('banner.published', { time: fmtDateTime(b.publishedAt, locale) })}</p>}
                {b.publication === 'SCHEDULED' && b.publishAt && <p className="text-[13.5px] font-semibold text-brand-blue">{t('banner.scheduledFor', { time: fmtDateTime(b.publishAt, locale) })}</p>}
                {!waiting && <InlineError message={act.error} />}
                <div className="flex flex-wrap items-end gap-2">
                  {!(b.publication === 'PUBLISHED' && b.liveVersionId === approved.id) && (
                    <Btn kind="gold" icon="public" busy={act.busy} onClick={() => void publish()}>
                      {t('banner.publishNow')}
                    </Btn>
                  )}
                  <label className="flex flex-col">
                    <span className="text-[12px] font-semibold text-on-surface-variant">{t('banner.scheduleAt')}</span>
                    <input type="datetime-local" min={toLocalInput(new Date())} value={scheduleAt} onChange={(e) => setScheduleAt(e.target.value)} className="field-well mt-1 h-11 rounded-xl px-3 text-[14px] text-on-surface focus:outline-none" />
                  </label>
                  <Btn kind="soft" icon="calendar_month" disabled={!scheduleAt || act.busy} onClick={() => void publish(scheduleAt)}>
                    {t('banner.schedule')}
                  </Btn>
                  {(b.publication === 'PUBLISHED' || b.publication === 'SCHEDULED') && (
                    <Btn kind="danger" icon="visibility_off" onClick={() => setWithdrawing(true)}>
                      {t('banner.withdraw')}
                    </Btn>
                  )}
                </div>
              </section>
            )}

            <section>
              <h3 className="mb-2 flex items-center gap-2 font-display text-[16px] font-bold text-on-surface">
                <span className="gov-letter">E</span> {t('bdesk.e')}
              </h3>
              <ul className="space-y-2">
                {b.versions.map((v) => (
                  <li key={v.id}>
                    <button type="button" onClick={() => setVersionId(v.id)} className={`w-full rounded-2xl border px-4 py-3 text-left transition ${shown?.id === v.id ? 'border-brand-blue bg-brand-blue/5' : 'border-border hover:bg-surface-container-low'}`}>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-on-surface">{t('review.version', { n: v.version })}</span>
                        <StatusPill status={v.reviewStatus} />
                        {b.liveVersionId === v.id && <StatusPill status={b.publication} />}
                      </div>
                      <p className="mt-1 truncate text-[13px] text-on-surface-variant">{v.heading}</p>
                      {v.submittedAt && <p className="mt-1 text-[12px] text-on-surface-variant">{t('review.submittedBy', { name: v.submittedBy ?? '—', time: fmtDateTime(v.submittedAt, locale) })}</p>}
                      {v.reviewedAt && (
                        <p className="mt-0.5 text-[12px] text-on-surface-variant">
                          {t('review.reviewedBy', { status: tx(`status.${v.reviewStatus}`), name: v.reviewedBy ?? '—', time: fmtDateTime(v.reviewedAt, locale) })}
                        </p>
                      )}
                      {v.reviewNote && <p className="mt-1.5 rounded-lg bg-surface-container px-2.5 py-1.5 text-[12.5px] text-on-surface">“{v.reviewNote}”</p>}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
      </DataState>
      <ReasonDialog
        open={withdrawing}
        title={t('banner.withdraw')}
        reasonLabel={t('banner.withdrawReason')}
        confirmLabel={t('banner.withdraw')}
        danger
        busy={act.busy}
        error={act.error}
        onClose={() => setWithdrawing(false)}
        onConfirm={async (reason) => {
          const b = await act.send<BannerDto>(`/owner/content/banners/${id}/withdraw`, 'POST', { reason });
          if (b) {
            setWithdrawing(false);
            after(b);
          }
        }}
      />
    </SlideOver>
  );
}

/** How the banner will look on the customer home page. */
export function BannerPreview({ v, device, compact = false }: { v: Pick<BannerVersionDto, 'heading' | 'description' | 'imageUrl' | 'mobileImageUrl'>; device: 'desktop' | 'mobile'; compact?: boolean }) {
  const { t } = useOwnerT();
  const image = device === 'mobile' ? (v.mobileImageUrl ?? v.imageUrl) : v.imageUrl;
  return (
    <div className={`mx-auto transition-all duration-300 ${device === 'mobile' ? 'max-w-[340px]' : 'max-w-none'}`}>
      <div className={`owner-banner-preview ${device === 'mobile' ? 'aspect-[4/5]' : 'aspect-[21/8]'}`}>
        {image && <img src={image} alt="" />}
        <div className="shade" />
        <div className={`relative flex h-full flex-col justify-end ${compact ? 'p-4' : device === 'mobile' ? 'p-5' : 'p-7'}`}>
          {!image && (
            <span className="mb-auto inline-flex w-fit items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold">
              <Icon name="image" className="!text-[14px]" /> {t('banner.noImage')}
            </span>
          )}
          <p className={`line-clamp-2 font-display font-bold leading-tight tracking-[-0.02em] ${compact ? 'text-[19px]' : device === 'mobile' ? 'text-[24px]' : 'text-[30px]'}`}>{v.heading}</p>
          {v.description && !compact && <p className="mt-1.5 max-w-lg text-[14px] text-white/85">{v.description}</p>}
          <span className={`owner-btn-gold inline-flex w-fit items-center gap-1.5 rounded-xl font-bold ${compact ? 'mt-2.5 h-8 px-3 text-[12.5px]' : 'mt-4 h-10 px-4 text-[13.5px]'}`}>
            {t('banner.learnMore')} <Icon name="arrow_forward" className="!text-[16px]" />
          </span>
        </div>
      </div>
    </div>
  );
}

/** One lettered section of the review drawer (A. Submission details, B. Creative…). */
function Section({ letter, title, icon, tag, children }: { letter: string; title: string; icon: string; tag?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-border/70 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-[12.5px] font-bold uppercase tracking-[0.08em] text-on-surface">
          <span className="gov-letter">{letter}</span>
          <Icon name={icon} className="!text-[16px] text-brand-blue" /> {title}
        </h3>
        {tag}
      </div>
      {children}
    </section>
  );
}

function Field({ label, value, sub, accent = false, plain = false }: { label: string; value: React.ReactNode; sub?: string; accent?: boolean; plain?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-on-surface-variant">{label}</p>
      <div className={`mt-0.5 text-[13.5px] ${plain ? 'text-on-surface' : 'font-semibold'} ${accent ? 'text-brand-blue dark:text-[#9cc2ff]' : 'text-on-surface'}`}>{value}</div>
      {sub && <p className="text-[11.5px] text-on-surface-variant">{sub}</p>}
    </div>
  );
}

/** C. Where the button leads, checked against the live catalogue (product rules shown read-only). */
function LinkCheck({ url }: { url: string }) {
  const { t, tx, locale } = useOwnerT();
  const q = useOwnerQuery<BannerLinkCheckDto>(`/owner/banner-desk/link-check${qs({ url })}`);
  const c = q.data;
  return (
    <Section letter="C" title={t('bdesk.c')} icon="verified" tag={c && <Pill tone={c.ok ? 'green' : 'red'}>{c.ok ? t('bdesk.destOk') : t('bdesk.destBad')}</Pill>}>
      <DataState query={q} rows={2}>
        {(x) => (
          <div className="space-y-3">
            <div className="flex items-start gap-3">
              <span className={`owner-check mt-0.5 shrink-0 ${x.ok ? 'is-yes' : 'is-protected'}`}>
                <Icon name={x.ok ? 'done' : 'error'} className="!text-[15px]" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-on-surface-variant">{tx(`bdesk.kind_${x.kind}`, x.kind)}</p>
                <p className="font-semibold text-on-surface">{x.title ?? x.linkUrl}</p>
                {x.detail && <p className="text-[12.5px] text-on-surface-variant">{x.detail}</p>}
              </div>
            </div>
            {x.product && (
              <div className="rounded-2xl bg-surface-container-low/70 p-3.5 dark:bg-white/[0.03]">
                <div className="flex items-center gap-3">
                  <span className="gov-thumb h-12 w-12 shrink-0">{x.product.imageUrl ? <img src={x.product.imageUrl} alt="" loading="lazy" /> : <Icon name="inventory_2" className="!text-[18px] text-on-surface-variant" />}</span>
                  <div className="min-w-0">
                    <p className="line-clamp-2 font-semibold leading-snug text-on-surface">{x.product.name}</p>
                    <p className="text-[12px] text-on-surface-variant">{x.product.brand ?? '—'}</p>
                  </div>
                </div>
                {x.product.variants.slice(0, 3).map((v) => (
                  <dl key={v.sku} className="mt-3 grid grid-cols-3 gap-2 border-t border-border/60 pt-3 text-[12px]">
                    <div className="col-span-3 flex flex-wrap items-center gap-1.5">
                      <span className="rounded bg-surface-container px-1.5 py-0.5 font-semibold text-on-surface">{v.sku}</span>
                      {v.packLabel && <span className="text-on-surface-variant">{v.packLabel}</span>}
                    </div>
                    <Mini k={t('bdesk.unit')} v={v.unitPrice ? `LKR ${fmtMoney(v.unitPrice, locale)}` : '—'} />
                    <Mini k={t('bdesk.pack')} v={v.unitsPerPack && v.price ? `LKR ${fmtMoney(v.price, locale)}` : '—'} />
                    <Mini k={t('bdesk.moq')} v={String(v.moq)} gold />
                    <Mini k={t('bdesk.perPack')} v={v.unitsPerPack ? String(v.unitsPerPack) : '—'} />
                    <Mini k={t('bdesk.step')} v={String(v.orderIncrement)} />
                    <Mini k={t('bdesk.sellable')} v={fmtNumber(v.sellable, locale)} green={v.sellable > 0} />
                  </dl>
                ))}
                <p className="mt-3 text-[11.5px] italic text-on-surface-variant">{t('bdesk.compliance')}</p>
              </div>
            )}
          </div>
        )}
      </DataState>
    </Section>
  );
}

function Mini({ k, v, gold = false, green = false }: { k: string; v: string; gold?: boolean; green?: boolean }) {
  return (
    <div>
      <dt className="text-[10.5px] font-bold uppercase tracking-[0.05em] text-on-surface-variant">{k}</dt>
      <dd className={`font-bold tabular ${gold ? 'text-[#8a6200] dark:text-gold' : green ? 'text-success dark:text-[#7ee2a6]' : 'text-on-surface'}`}>{v}</dd>
    </div>
  );
}
