'use client';

import type { ArticleDto, ContentLanguage } from '@bossone/shared';
import { useEffect, useState } from 'react';
import { Icon } from '../../icons';
import { fmtDateTime, useOwnerAction, useOwnerQuery } from '../data';
import { useOwnerT } from '../i18n';
import { Btn, DataState, EmptyNote, InlineError, PillTabs, ReasonDialog, SlideOver, StatusPill } from '../ui';
import { DecisionBar, type ReviewChoice } from './decision-bar';

/**
 * Help Centre article review (workflow 3.2). English and Sinhala are separate tabs with their own
 * status, decision and publication: approving one language never touches the other.
 */
export function ArticleReview({ id, language, onClose, onChanged }: { id: string | null; language?: ContentLanguage; onClose: () => void; onChanged?: () => void }) {
  const { t, tx, locale } = useOwnerT();
  const q = useOwnerQuery<ArticleDto>(id ? `/owner/content/articles/${id}` : null);
  const act = useOwnerAction();
  const [lang, setLang] = useState<ContentLanguage>(language ?? 'EN');
  const [versionId, setVersionId] = useState<string | null>(null);
  const [unpublishing, setUnpublishing] = useState(false);

  useEffect(() => {
    setLang(language ?? 'EN');
    setVersionId(null);
  }, [id, language]);

  const a = q.data;
  const versions = a?.versions.filter((v) => v.language === lang) ?? [];
  const waiting = versions.find((v) => v.reviewStatus === 'SUBMITTED') ?? null;
  const shown = versions.find((v) => v.id === versionId) ?? waiting ?? versions[0] ?? null;
  const live = a?.live[lang];

  const after = (next: ArticleDto | undefined) => {
    if (!next) return;
    q.setData(next);
    onChanged?.();
  };
  const decide = async (decision: ReviewChoice, note: string) => {
    if (!waiting) return;
    after(await act.send<ArticleDto>(`/owner/content/article-versions/${waiting.id}/review`, 'POST', { decision, note: note || undefined }));
  };
  const langLabel = (l: ContentLanguage) => (l === 'EN' ? t('article.english') : t('article.sinhala'));

  return (
    <SlideOver open={!!id} onClose={onClose} wide icon="help" title={a ? `${a.reference} · ${a.slug}` : t('common.loading')} subtitle={a ? t('common.by', { name: a.createdBy }) : undefined}>
      <DataState query={q} rows={6}>
        {(art) => (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <PillTabs
                value={lang}
                onChange={(l) => {
                  setLang(l);
                  setVersionId(null);
                }}
                items={(['EN', 'SI'] as const).map((l) => {
                  const pending = art.versions.filter((v) => v.language === l && v.reviewStatus === 'SUBMITTED').length;
                  return { value: l, label: langLabel(l), count: pending || undefined };
                })}
              />
              {live && <StatusPill status="PUBLISHED" />}
            </div>
            <p className="flex items-start gap-2 rounded-2xl bg-brand-blue/5 px-4 py-3 text-[13px] text-on-surface-variant">
              <Icon name="info" className="mt-0.5 !text-[16px] text-brand-blue" /> {t('article.independent')}
            </p>

            {!shown ? (
              <EmptyNote icon="description" text={t('article.noVersion', { language: langLabel(lang) })} />
            ) : (
              <>
                <article className="rounded-3xl border border-border bg-surface-container-lowest p-6 shadow-sm" lang={lang === 'SI' ? 'si' : 'en'}>
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <StatusPill status={shown.reviewStatus} />
                    {shown.live && <StatusPill status="PUBLISHED" />}
                    <span className="text-[12px] text-on-surface-variant">{t('review.version', { n: shown.version })}</span>
                  </div>
                  <h3 className="font-display text-[22px] font-bold leading-tight text-on-surface">{shown.title}</h3>
                  {shown.summary && <p className="mt-2 text-[15px] font-medium text-on-surface-variant">{shown.summary}</p>}
                  <div className="mt-4 whitespace-pre-line text-[14.5px] leading-7 text-on-surface">{shown.body}</div>
                </article>

                {waiting && shown.id === waiting.id && (
                  <section className="rounded-2xl border border-[#f2b705]/40 bg-[#fff8e1] p-4 dark:bg-gold/10">
                    <p className="mb-3 flex items-center gap-2 text-[14px] font-bold text-[#7a5600] dark:text-gold">
                      <Icon name="schedule" className="!text-[18px]" /> {t('review.current')} · {langLabel(lang)}
                    </p>
                    <DecisionBar busy={act.busy} error={act.error} onDecide={decide} />
                  </section>
                )}

                {shown.reviewStatus === 'APPROVED' && !shown.live && (
                  <div className="space-y-2">
                    <InlineError message={act.error} />
                    <Btn kind="gold" icon="public" busy={act.busy} onClick={async () => after(await act.send<ArticleDto>(`/owner/content/article-versions/${shown.id}/publish`, 'POST'))}>
                      {t('article.publish')}
                    </Btn>
                  </div>
                )}
                {live && (
                  <Btn kind="danger" icon="visibility_off" onClick={() => setUnpublishing(true)}>
                    {t('article.unpublish')} · {langLabel(lang)}
                  </Btn>
                )}
              </>
            )}

            {versions.length > 0 && (
              <section>
                <h3 className="mb-2 font-display text-[16px] font-bold text-on-surface">{t('review.history')}</h3>
                <ul className="owner-timeline">
                  {versions.map((v) => (
                    <li key={v.id}>
                      <button type="button" onClick={() => setVersionId(v.id)} className="w-full text-left">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`text-[13.5px] font-semibold ${shown?.id === v.id ? 'text-brand-blue' : 'text-on-surface'}`}>{t('review.version', { n: v.version })}</span>
                          <StatusPill status={v.reviewStatus} />
                        </div>
                        {v.submittedAt && <p className="text-[12px] text-on-surface-variant">{t('review.submittedBy', { name: v.submittedBy ?? '—', time: fmtDateTime(v.submittedAt, locale) })}</p>}
                        {v.reviewedAt && <p className="text-[12px] text-on-surface-variant">{t('review.reviewedBy', { status: tx(`status.${v.reviewStatus}`), name: v.reviewedBy ?? '—', time: fmtDateTime(v.reviewedAt, locale) })}</p>}
                        {v.reviewNote && <p className="mt-1 text-[12.5px] italic text-on-surface">“{v.reviewNote}”</p>}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
      </DataState>
      <ReasonDialog
        open={unpublishing}
        title={`${t('article.unpublish')} · ${langLabel(lang)}`}
        reasonLabel={t('article.unpublishReason')}
        confirmLabel={t('article.unpublish')}
        danger
        busy={act.busy}
        error={act.error}
        onClose={() => setUnpublishing(false)}
        onConfirm={async (reason) => {
          const next = await act.send<ArticleDto>(`/owner/content/articles/${id}/unpublish`, 'POST', { language: lang, reason });
          if (next) {
            setUnpublishing(false);
            after(next);
          }
        }}
      />
    </SlideOver>
  );
}
