'use client';

import type { ExceptionDto } from '@bossone/shared';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Icon } from '../../icons';
import { fmtDateTime, fmtMoney, useOwnerAction, useOwnerQuery } from '../data';
import { useOwnerT, type OwnerKey } from '../i18n';
import { Btn, DataState, InlineError, KeyValues, Pill, SelectField, SlideOver, StatusPill, STATUS_TONE } from '../ui';

type Decision = 'REQUEST_INFO' | 'SEND_TO_DEPARTMENT' | 'RECORD_DECISION' | 'APPROVE_CORRECTION' | 'REJECT_CORRECTION' | 'RESOLVE';

/**
 * Business exception detail and decision (sections 5.4, 9). The Owner records business-level
 * decisions only; stock corrections go through the stock ledger, never typed over.
 */
export function ExceptionReview({ id, onClose, onChanged }: { id: string | null; onClose: () => void; onChanged?: () => void }) {
  const { t, tx, locale } = useOwnerT();
  const q = useOwnerQuery<ExceptionDto>(id ? `/owner/exceptions/${id}` : null);
  const act = useOwnerAction();
  const [decision, setDecision] = useState<Decision>('RECORD_DECISION');
  const [note, setNote] = useState('');
  const [touched, setTouched] = useState(false);
  const ex = q.data;

  useEffect(() => {
    setNote('');
    setTouched(false);
    setDecision('RECORD_DECISION');
  }, [id]);

  const options: Decision[] = ex?.proposedPhysicalDelta !== null && ex?.proposedPhysicalDelta !== undefined ? ['APPROVE_CORRECTION', 'REJECT_CORRECTION', 'REQUEST_INFO', 'RESOLVE'] : ['RECORD_DECISION', 'REQUEST_INFO', 'SEND_TO_DEPARTMENT', 'RESOLVE'];
  useEffect(() => {
    if (ex && !options.includes(decision)) setDecision(options[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ex?.id]);

  const submit = async () => {
    setTouched(true);
    if (note.trim().length < 3) return;
    const next = await act.send<ExceptionDto>(`/owner/exceptions/${id}/decision`, 'POST', { decision, note: note.trim() });
    if (next) {
      q.setData(next);
      setNote('');
      setTouched(false);
      onChanged?.();
    }
  };

  return (
    <SlideOver open={!!id} onClose={onClose} wide icon="shield" title={ex ? `${ex.reference} · ${ex.title}` : t('common.loading')} subtitle={ex?.raisedBy ? t('exception.raisedBy', { name: ex.raisedBy }) : undefined} badge={ex && <StatusPill status={ex.status} />}>
      <DataState query={q} rows={5}>
        {(e) => (
          <div className="space-y-5">
            <div className="flex flex-wrap gap-2">
              <Pill tone={STATUS_TONE[e.severity]}>{tx(`status.${e.severity}`)}</Pill>
              <Pill tone="blue">{tx(`risks.area_${e.area}`, e.area)}</Pill>
              <Pill tone="grey">{e.type.replace(/_/g, ' ').toLowerCase()}</Pill>
            </div>
            {e.details && <p className="text-[14px] leading-6 text-on-surface">{e.details}</p>}
            <KeyValues
              rows={[
                [t('exception.department'), tx(`roles.${e.department}`, e.department)],
                ...(e.product ? ([[t('inventory.colProduct'), `${e.product.name} (${e.product.sku})`]] as [string, string][]) : []),
                ...(e.order ? ([[t('exception.related'), <Link key="o" href={`/owner/orders?order=${e.order.id}`} className="text-brand-blue underline-offset-2 hover:underline">{e.order.number}</Link>]] as [string, React.ReactNode][]) : []),
                ...(e.expectedQty !== null ? ([[t('exception.expected'), e.expectedQty]] as [string, number][]) : []),
                ...(e.actualQty !== null ? ([[t('exception.actual'), e.actualQty]] as [string, number][]) : []),
                ...(e.difference !== null ? ([[t('exception.difference'), <span key="d" className={e.difference < 0 ? 'text-error' : ''}>{e.difference}</span>]] as [string, React.ReactNode][]) : []),
                ...(e.expectedAmount !== null || e.actualAmount !== null ? ([[t('exception.amounts'), `LKR ${fmtMoney(e.expectedAmount, locale)} → LKR ${fmtMoney(e.actualAmount, locale)}`]] as [string, string][]) : []),
                [t('risks.colDetected'), fmtDateTime(e.detectedAt, locale)],
              ]}
            />
            {e.proposedPhysicalDelta !== null && (
              <p className="flex items-center gap-2 rounded-2xl border border-[#f2b705]/40 bg-[#fff8e1] px-4 py-3 text-[13.5px] font-semibold text-[#7a5600] dark:bg-gold/10 dark:text-gold">
                <Icon name="inventory_2" className="!text-[18px]" /> {t('exception.proposed', { delta: e.proposedPhysicalDelta > 0 ? `+${e.proposedPhysicalDelta}` : e.proposedPhysicalDelta })}
              </p>
            )}
            {e.evidenceUrls.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {e.evidenceUrls.map((u, i) => (
                  <a key={u} href={u} target="_blank" rel="noreferrer" className="ghost-btn inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-[12.5px] font-semibold">
                    <Icon name="photo_camera" className="!text-[15px]" /> {t('count.evidence')} {i + 1}
                  </a>
                ))}
              </div>
            )}

            <section>
              <h3 className="mb-2 font-display text-[16px] font-bold text-on-surface">{t('exception.timeline')}</h3>
              <ul className="owner-timeline">
                {e.actions.map((a) => (
                  <li key={a.id}>
                    <p className="text-[13.5px] font-semibold text-on-surface">{tx(`exception.action_${a.action}`, a.action)}</p>
                    <p className="text-[12px] text-on-surface-variant">
                      {a.actor ?? t('common.system')}
                      {a.actorRoles.length > 0 && ` · ${a.actorRoles.map((r) => tx(`roles.${r}`, r)).join(', ')}`} · {fmtDateTime(a.createdAt, locale)}
                    </p>
                    {a.note && <p className="mt-1 text-[13px] text-on-surface">{a.note}</p>}
                  </li>
                ))}
              </ul>
            </section>

            {e.status !== 'RESOLVED' ? (
              <section className="space-y-3 rounded-2xl bg-surface-container-low/80 p-4 dark:bg-white/[0.04]">
                <h3 className="font-display text-[16px] font-bold text-on-surface">{t('exception.decision')}</h3>
                <SelectField label={t('exception.decision')} value={decision} onChange={(ev) => setDecision(ev.target.value as Decision)} options={options.map((o) => ({ value: o, label: t(`exception.${o}` as OwnerKey) }))} />
                <label className="block">
                  <span className="text-[13px] font-semibold text-on-surface">{t('exception.noteLabel')}</span>
                  <textarea value={note} onChange={(ev) => setNote(ev.target.value)} rows={3} maxLength={2000} className="field-well mt-1.5 w-full resize-none rounded-xl px-3.5 py-2.5 text-[14px] text-on-surface focus:outline-none" />
                  {touched && note.trim().length < 3 && <span className="mt-1 block text-[12px] text-error">{t('common.reasonRequired')}</span>}
                </label>
                <InlineError message={act.error} />
                <Btn kind={decision === 'APPROVE_CORRECTION' ? 'gold' : 'primary'} icon="check" busy={act.busy} onClick={() => void submit()}>
                  {t('common.save')}
                </Btn>
              </section>
            ) : (
              e.resolution && (
                <p className="rounded-2xl bg-success-container px-4 py-3 text-[13.5px] text-success">
                  <Icon name="check_circle" className="mr-1 !text-[16px]" /> {e.resolution}
                </p>
              )
            )}
          </div>
        )}
      </DataState>
    </SlideOver>
  );
}
