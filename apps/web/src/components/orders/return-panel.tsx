'use client';

import { RETURN_CASE_STATUSES, RETURN_OUTCOMES, returnCaseOpen, type OrderDto, type ReturnCaseDto, type ReturnCaseStatus, type ReturnOutcome } from '@bossone/shared';
import { useEffect, useState } from 'react';
import { useT } from '@/i18n/provider';
import { apiFetch } from '@/lib/api';
import { useShop } from '../shop-context';
import { Button, Icon, Textarea } from '../ui';

const OUTCOME_ICON: Record<ReturnOutcome, string> = { REPLACEMENT: 'inventory_2', REFUND: 'payments', CREDIT_NOTE: 'receipt_long' };

/** The steps the customer sees, in order. The two endings are shown in place of the last step. */
const STEPS: ReturnCaseStatus[] = ['OPEN', 'AWAITING_RETURN', 'RECEIVED', 'QC_VERIFIED', 'CLASSIFIED', 'CLOSED'];

function stepIndex(status: ReturnCaseStatus): number {
  if (status === 'NO_RETURN_REQUIRED') return STEPS.indexOf('CLASSIFIED');
  return Math.max(0, STEPS.indexOf(status));
}

/**
 * H-return — after the delivery report. The customer says what outcome they are asking for, then
 * follows the case: the accounts team decides, the warehouse receives the goods, quality control
 * checks them, the warehouse classifies them and the accounts team finishes the outcome.
 *
 * The screen never promises an outcome: it shows what was asked for and what the team decided.
 */
export function ReturnPanel({ order }: { order: OrderDto }) {
  const { t, locale } = useT();
  const { toast } = useShop();
  const [state, setState] = useState<ReturnCaseDto | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [outcome, setOutcome] = useState<ReturnOutcome>('REPLACEMENT');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reported = (order.inspection?.lines ?? []).reduce((n, l) => n + l.damaged + l.missing + l.incorrect + l.rejected, 0);
  const canAsk = order.inspection?.status === 'SUBMITTED' && reported > 0;

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const r = await apiFetch<ReturnCaseDto | null>(`/orders/${order.id}/return`);
        if (live) setState(r);
      } catch {
        /* the panel simply offers the form instead */
      } finally {
        if (live) setLoaded(true);
      }
    })();
    return () => {
      live = false;
    };
  }, [order.id]);

  if (!loaded || (!canAsk && !state)) return null;

  async function send() {
    setBusy(true);
    setError(null);
    try {
      const r = await apiFetch<ReturnCaseDto>(`/orders/${order.id}/return`, { method: 'POST', body: JSON.stringify({ requestedOutcome: outcome, note: note.trim() || undefined }) });
      setState(r);
      setNote('');
      toast(t('ret.sent'));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const date = (v: string) => new Date(v).toLocaleString(locale === 'si' ? 'si-LK' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  return (
    <section className="glass-card rounded-[28px] p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-display text-[22px] text-on-surface">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-blue text-on-brand-blue">
            <Icon name="assignment_return" className="!text-[18px]" />
          </span>
          {t('ret.title')}
        </h2>
        {state && <span className="rounded-full bg-brand-blue-soft px-3 py-1 font-mono text-label-sm text-brand-blue dark:bg-surface-container">{state.reference}</span>}
      </div>

      {!state ? (
        <>
          <p className="mt-3 text-body-md text-on-surface-variant">{t('ret.intro', { units: reported })}</p>
          <fieldset className="mt-4">
            <legend className="text-label-lg text-on-surface">{t('ret.chooseOutcome')}</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              {RETURN_OUTCOMES.map((o) => (
                <button
                  key={o}
                  type="button"
                  onClick={() => setOutcome(o)}
                  aria-pressed={outcome === o}
                  className={`flex items-start gap-2.5 rounded-2xl border px-3.5 py-3 text-left transition ${outcome === o ? 'border-brand-blue bg-brand-blue-soft dark:bg-surface-container' : 'border-outline-variant hover:border-brand-blue/50'}`}
                >
                  <Icon name={OUTCOME_ICON[o]} className={`!text-[18px] mt-0.5 ${outcome === o ? 'text-brand-blue' : 'text-on-surface-variant'}`} />
                  <span>
                    <span className="block text-label-lg text-on-surface">{t(`ret.outcome_${o}`)}</span>
                    <span className="mt-0.5 block text-body-sm text-on-surface-variant">{t(`ret.outcomeNote_${o}`)}</span>
                  </span>
                </button>
              ))}
            </div>
          </fieldset>
          <label className="mt-4 block">
            <span className="text-label-lg text-on-surface">{t('ret.noteLabel')}</span>
            <Textarea rows={3} value={note} maxLength={600} onChange={(e) => setNote(e.target.value)} placeholder={t('ret.notePlaceholder')} className="mt-1.5" />
          </label>
          <p className="mt-2 text-body-sm text-on-surface-variant">{t('ret.decidedBy')}</p>
          {error && (
            <p role="alert" className="mt-2 flex items-start gap-2 rounded-xl bg-error/10 px-3.5 py-2.5 text-body-sm text-error">
              <Icon name="error" className="!text-[16px]" /> {error}
            </p>
          )}
          <Button className="mt-4" icon="send" loading={busy} onClick={() => void send()}>
            {t('ret.send')}
          </Button>
        </>
      ) : (
        <>
          <p className="mt-3 text-body-md text-on-surface-variant">
            {t('ret.asked', { outcome: t(`ret.outcome_${state.requestedOutcome}`), units: state.totals.requested })}
            {state.decidedOutcome && ` ${t('ret.decided', { outcome: t(`ret.outcome_${state.decidedOutcome}`) })}`}
          </p>

          <ol className="mt-4 space-y-0">
            {STEPS.map((s, i) => {
              const at = stepIndex(state.status);
              const done = i < at || state.status === 'CLOSED';
              const now = i === at && returnCaseOpen(state.status);
              const ending = s === 'CLASSIFIED' && state.status === 'NO_RETURN_REQUIRED';
              return (
                <li key={s} className="flex gap-3">
                  <span className="flex flex-col items-center">
                    <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[14px] ${done ? 'bg-brand-blue text-on-brand-blue' : now ? 'bg-gold text-navy' : 'bg-surface-container text-on-surface-variant'}`}>
                      <Icon name={done ? 'check' : now ? 'more_horiz' : 'radio_button_unchecked'} className="!text-[15px]" />
                    </span>
                    {i < STEPS.length - 1 && <span className={`w-px flex-1 ${done ? 'bg-brand-blue/40' : 'bg-outline-variant'}`} />}
                  </span>
                  <span className="min-w-0 flex-1 pb-4">
                    <span className={`block text-label-lg ${now ? 'text-on-surface' : 'text-on-surface-variant'}`}>
                      {ending ? t('ret.step_NO_RETURN_REQUIRED') : t(`ret.step_${s}`)}
                    </span>
                    <span className="mt-0.5 block text-body-sm text-on-surface-variant">{ending ? t('ret.stepNote_NO_RETURN_REQUIRED') : t(`ret.stepNote_${s}`)}</span>
                  </span>
                </li>
              );
            })}
          </ol>

          <ul className="mt-2 space-y-2">
            {state.lines.map((l) => (
              <li key={l.orderItemId} className="rounded-2xl bg-surface-container-lowest px-3.5 py-2.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-label-lg text-on-surface">{l.productName}</span>
                  <span className="text-body-sm text-on-surface-variant">{t('ret.reportedUnits', { n: l.requestedQty })}</span>
                </div>
                <p className="mt-0.5 font-mono text-[11.5px] text-on-surface-variant">{l.sku}</p>
                {l.verifiedQty !== null && (
                  <p className="mt-1 text-body-sm text-on-surface-variant">
                    {t('ret.verifiedUnits', { n: l.verifiedQty })}
                    {l.qcNote ? ` · ${l.qcNote}` : ''}
                  </p>
                )}
              </li>
            ))}
          </ul>

          {state.events.length > 0 && (
            <details className="mt-4 rounded-2xl bg-surface-container-lowest px-3.5 py-3">
              <summary className="cursor-pointer text-label-lg text-on-surface">{t('ret.history')}</summary>
              <ul className="mt-2 space-y-2">
                {state.events.map((e) => (
                  <li key={e.id} className="text-body-sm text-on-surface-variant">
                    <b className="text-on-surface">{t(`ret.step_${e.status}`)}</b> · {date(e.at)}
                    {e.note && <span className="block">{e.note}</span>}
                  </li>
                ))}
              </ul>
            </details>
          )}

          {state.closingNote && (
            <p className="mt-3 flex items-start gap-2 rounded-2xl bg-brand-blue-soft px-3.5 py-2.5 text-body-sm text-on-surface dark:bg-surface-container">
              <Icon name="check_circle" className="!text-[16px] text-brand-blue" /> {state.closingNote}
            </p>
          )}
        </>
      )}
    </section>
  );
}

/** Kept so a future screen can list every status without importing the shared constant twice. */
export const RETURN_STEP_ORDER = RETURN_CASE_STATUSES;
