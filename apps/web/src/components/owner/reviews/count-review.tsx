'use client';

import type { StockCountDto } from '@bossone/shared';
import { useState } from 'react';
import { Icon } from '../../icons';
import { fmtDateTime, useOwnerAction, useOwnerQuery } from '../data';
import { useOwnerT } from '../i18n';
import { Btn, DataState, InlineError, KeyValues, ReasonDialog, SlideOver, StatusPill } from '../ui';

/**
 * Stock count review (workflow 5.2): system vs counted quantities, reasons and evidence.
 * Approving applies the differences through the stock ledger; the count itself never changes.
 */
export function CountReview({ id, onClose, onChanged }: { id: string | null; onClose: () => void; onChanged?: () => void }) {
  const { t, locale } = useOwnerT();
  const q = useOwnerQuery<StockCountDto>(id ? `/owner/stock/counts/${id}` : null);
  const act = useOwnerAction();
  const [dialog, setDialog] = useState<'REJECT' | 'REQUEST_CORRECTION' | null>(null);
  const c = q.data;

  const decide = async (decision: 'APPROVE' | 'REJECT' | 'REQUEST_CORRECTION', note?: string) => {
    const next = await act.send<StockCountDto>(`/owner/stock/counts/${id}/decision`, 'POST', { decision, note });
    if (next) {
      q.setData(next);
      setDialog(null);
      onChanged?.();
    }
  };

  return (
    <SlideOver
      open={!!id}
      onClose={onClose}
      wide
      icon="inventory_2"
      title={c ? t('count.title', { ref: c.reference }) : t('common.loading')}
      subtitle={c ? `${t('common.by', { name: c.submittedBy })} · ${fmtDateTime(c.submittedAt, locale)}` : undefined}
      badge={c && <StatusPill status={c.status} />}
      footer={
        c?.status === 'SUBMITTED' ? (
          <div className="space-y-2">
            <InlineError message={dialog ? null : act.error} />
            <p className="text-[12.5px] text-on-surface-variant">{t('count.approveHint')}</p>
            <div className="grid gap-2 sm:grid-cols-3">
              <Btn kind="primary" icon="check" busy={act.busy} onClick={() => void decide('APPROVE')}>
                {t('review.approve')}
              </Btn>
              <Btn kind="soft" icon="edit_note" disabled={act.busy} onClick={() => setDialog('REQUEST_CORRECTION')}>
                {t('count.requestCorrection')}
              </Btn>
              <Btn kind="danger" icon="close" disabled={act.busy} onClick={() => setDialog('REJECT')}>
                {t('review.reject')}
              </Btn>
            </div>
          </div>
        ) : undefined
      }
    >
      <DataState query={q} rows={5}>
        {(count) => (
          <div className="space-y-5">
            {count.note && (
              <p className="rounded-2xl bg-surface-container-low/80 px-4 py-3 text-[13.5px] text-on-surface dark:bg-white/[0.04]">
                <span className="font-semibold">{t('count.note')}:</span> {count.note}
              </p>
            )}
            {count.revisesReference && <p className="text-[13px] text-on-surface-variant">{t('count.revises', { ref: count.revisesReference })}</p>}
            <div className="overflow-x-auto rounded-2xl border border-border">
              <table className="owner-table">
                <thead>
                  <tr>
                    <th>{t('inventory.colProduct')}</th>
                    <th className="text-right">{t('count.system')}</th>
                    <th className="text-right">{t('count.counted')}</th>
                    <th className="text-right">{t('count.difference')}</th>
                  </tr>
                </thead>
                <tbody>
                  {count.lines.map((l) => (
                    <tr key={l.variantId}>
                      <td>
                        <p className="font-semibold text-on-surface">{l.productName}</p>
                        <p className="text-[12px] text-on-surface-variant">
                          {l.sku} · {l.variantName}
                        </p>
                        {l.reason && <p className="mt-1 text-[12.5px] text-on-surface">{l.reason}</p>}
                        {l.evidenceUrl && (
                          <a href={l.evidenceUrl} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-[12.5px] font-semibold text-brand-blue">
                            <Icon name="photo_camera" className="!text-[14px]" /> {t('count.viewPhoto')}
                          </a>
                        )}
                      </td>
                      <td className="text-right tabular">{l.systemQty}</td>
                      <td className="text-right font-semibold tabular">{l.countedQty}</td>
                      <td className={`text-right font-bold tabular ${l.difference < 0 ? 'text-error' : l.difference > 0 ? 'text-success' : 'text-on-surface-variant'}`}>
                        {l.difference > 0 ? `+${l.difference}` : l.difference}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-right text-[13.5px] font-semibold text-on-surface">{t('count.totalDifference', { count: count.totalDifference > 0 ? `+${count.totalDifference}` : count.totalDifference })}</p>
            {count.decidedAt && (
              <KeyValues
                rows={[
                  [t('review.history'), `${count.decidedBy ?? '—'} · ${fmtDateTime(count.decidedAt, locale)}`],
                  ...(count.decisionNote ? ([[t('common.note'), count.decisionNote]] as [string, string][]) : []),
                ]}
              />
            )}
          </div>
        )}
      </DataState>
      <ReasonDialog
        open={!!dialog}
        title={dialog === 'REJECT' ? t('review.reject') : t('count.requestCorrection')}
        confirmLabel={dialog === 'REJECT' ? t('review.reject') : t('count.requestCorrection')}
        danger={dialog === 'REJECT'}
        busy={act.busy}
        error={act.error}
        onClose={() => setDialog(null)}
        onConfirm={(reason) => dialog && void decide(dialog, reason)}
      />
    </SlideOver>
  );
}
