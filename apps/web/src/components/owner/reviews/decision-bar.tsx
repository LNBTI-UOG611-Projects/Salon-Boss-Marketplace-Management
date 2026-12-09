'use client';

import { useState } from 'react';
import { useOwnerT } from '../i18n';
import { Btn, InlineError } from '../ui';

export type ReviewChoice = 'APPROVE' | 'REJECT' | 'REQUEST_CHANGES';

/**
 * Approve / request changes / reject, with the feedback box that rejecting and requesting changes
 * require. Used for banners and Help Centre articles.
 */
export function DecisionBar({ busy, error, onDecide, approveHint }: { busy: boolean; error: string | null; onDecide: (decision: ReviewChoice, note: string) => void; approveHint?: string }) {
  const { t } = useOwnerT();
  const [note, setNote] = useState('');
  const [needNote, setNeedNote] = useState(false);
  const decide = (d: ReviewChoice) => {
    if (d !== 'APPROVE' && note.trim().length < 3) {
      setNeedNote(true);
      return;
    }
    setNeedNote(false);
    onDecide(d, note.trim());
  };
  return (
    <div className="space-y-3">
      <label className="block">
        <span className="text-[13px] font-semibold text-on-surface">{t('review.feedback')}</span>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={1000} className="field-well mt-1.5 w-full resize-none rounded-xl px-3.5 py-2.5 text-[14px] text-on-surface focus:outline-none" aria-invalid={needNote} />
        <span className={`mt-1 block text-[12px] ${needNote ? 'text-error' : 'text-on-surface-variant'}`}>{needNote ? t('common.reasonRequired') : t('review.feedbackHint')}</span>
      </label>
      <InlineError message={error} />
      {approveHint && <p className="text-[12.5px] text-on-surface-variant">{approveHint}</p>}
      <div className="grid gap-2 sm:grid-cols-3">
        <Btn kind="primary" icon="check" busy={busy} onClick={() => decide('APPROVE')}>
          {t('review.approve')}
        </Btn>
        <Btn kind="soft" icon="edit_note" disabled={busy} onClick={() => decide('REQUEST_CHANGES')}>
          {t('review.requestChanges')}
        </Btn>
        <Btn kind="danger" icon="close" disabled={busy} onClick={() => decide('REJECT')}>
          {t('review.reject')}
        </Btn>
      </div>
    </div>
  );
}
