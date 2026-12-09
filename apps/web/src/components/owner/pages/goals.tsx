'use client';

import { BUSINESS_METRIC_CODES, BUSINESS_METRICS, GOAL_METRICS, GOAL_ROLES, type BudgetDto, type BusinessGoalDto, type BusinessMetric, type GoalDto, type GoalMetric, type Role, type StaffMemberDto } from '@bossone/shared';
import { useEffect, useState } from 'react';
import { Icon } from '../../icons';
import { fmtDate, fmtDateTime, fmtMoney, fmtNumber, qs, useOwnerAction, useOwnerQuery } from '../data';
import { StepTabs } from '../gov-kit';
import { useOwnerT, type OwnerKey } from '../i18n';
import { Btn, DataState, FilterSelect, InlineError, KeyValues, OwnerPage, Panel, Pill, PillTabs, ProgressBar, ReasonDialog, SelectField, SlideOver, StatCard, StatusPill, TextArea, TextField, useFlash, type Tone } from '../ui';

type Filter = '' | 'ACTIVE' | 'OVERDUE' | 'COMPLETED' | 'NOT_COMPLETED' | 'WITHDRAWN';
type Tab = 'overview' | 'business' | 'staff' | 'budgets';
const today = () => new Date().toISOString().slice(0, 10);
const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

/**
 * Goals, Staff Targets & Budgets. Business goals are measured live from real records; staff goals come
 * from recorded work (never typed in); budgets cap monthly operating expenses per category.
 */
export function OwnerGoals() {
  const { t, locale } = useOwnerT();
  const [tab, setTab] = useState<Tab>('overview');
  const all = useOwnerQuery<GoalDto[]>('/owner/goals');
  const biz = useOwnerQuery<BusinessGoalDto[]>('/owner/plans/goals');
  const budget = useOwnerQuery<BudgetDto>('/owner/plans/budget');
  const [open, setOpen] = useState<GoalDto | null>(null);
  const [creating, setCreating] = useState(false);
  const [newBiz, setNewBiz] = useState(false);
  const flash = useFlash();
  const staffActive = all.data?.filter((g) => g.status === 'ACTIVE') ?? [];
  const behind = all.data?.filter((g) => g.displayStatus === 'OVERDUE') ?? [];
  const bizActive = biz.data?.filter((g) => g.status === 'ACTIVE') ?? [];
  const onTrack = bizActive.filter((g) => g.state === 'ON_TRACK' || g.state === 'ACHIEVED').length;
  const reloadStaff = () => void all.reload();

  return (
    <OwnerPage
      eyebrow={t('gp.eyebrow')}
      title={t('gp.title')}
      intro={t('gp.intro')}
      actions={
        <>
          <Btn kind="soft" icon="person" onClick={() => setCreating(true)}>
            {t('gp.assignStaff')}
          </Btn>
          <Btn kind="primary" icon="add" onClick={() => setNewBiz(true)}>
            {t('gp.newGoal')}
          </Btn>
        </>
      }
    >
      <StepTabs
        value={tab}
        onChange={setTab}
        label={t('gp.title')}
        items={[
          { value: 'overview', label: t('gp.tabOverview'), icon: 'dashboard' },
          { value: 'business', label: t('gp.tabBusiness'), icon: 'flag', badge: biz.data ? t('gp.activeN', { n: bizActive.length }) : undefined },
          { value: 'staff', label: t('gp.tabStaff'), icon: 'groups', badge: all.data ? t('gp.assignedN', { n: staffActive.length }) : undefined, alert: behind.length > 0 },
          { value: 'budgets', label: t('gp.tabBudgets'), icon: 'account_balance', badge: budget.data?.health !== null && budget.data?.health !== undefined ? `${budget.data.health}%` : undefined },
        ]}
      />

      <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
        <StatCard loading={!biz.data} icon="flag" tone="blue" label={t('gp.kBusiness')} value={`${bizActive.length}`} unit={t('gp.ofTotal', { n: biz.data?.length ?? 0 })} note={biz.data && t('gp.kBusinessNote', { n: onTrack })} />
        <StatCard loading={!all.data} icon="groups" tone="violet" label={t('gp.kStaff')} value={staffActive.length} note={all.data && t('gp.kStaffNote', { n: new Set(staffActive.map((g) => g.role)).size })} />
        <StatCard loading={!all.data} icon="schedule" tone={behind.length ? 'red' : 'green'} label={t('gp.kBehind')} value={behind.length} note={t('gp.kBehindNote')} />
        <StatCard
          loading={!budget.data}
          icon="account_balance"
          tone="gold"
          label={t('gp.kBudget')}
          value={budget.data?.health !== null && budget.data?.health !== undefined ? `${budget.data.health}%` : t('common.notConfigured')}
          note={budget.data && (budget.data.totalCap ? t('gp.kBudgetNote', { spent: fmtMoney(budget.data.totalSpent, locale), cap: fmtMoney(budget.data.totalCap, locale) }) : t('gp.kBudgetNone'))}
        />
      </div>

      {tab === 'overview' && (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-w-0 space-y-6">
            <BusinessGoals q={biz} onCreate={() => setNewBiz(true)} onChanged={() => void biz.reload()} />
            <Benchmark biz={biz} budget={budget} />
          </div>
          <aside className="min-w-0 space-y-6">
            <BehindCard goals={behind} onOpen={setOpen} />
            <BudgetSummary q={budget} onOpen={() => setTab('budgets')} />
          </aside>
        </div>
      )}
      {tab === 'business' && <BusinessGoals q={biz} onCreate={() => setNewBiz(true)} onChanged={() => void biz.reload()} full />}
      {tab === 'staff' && <StaffGoals onOpen={setOpen} version={all.data} />}
      {tab === 'budgets' && <Budgets onSaved={() => (void budget.reload(), flash.flash(t('gp.budgetSaved')))} />}

      <GoalDrawer goal={open} onClose={() => setOpen(null)} onChanged={(g) => (setOpen(g), reloadStaff())} />
      <CreateGoal open={creating} onClose={() => setCreating(false)} onCreated={() => (setCreating(false), flash.flash(t('goals.createdOk')), reloadStaff())} />
      <NewBusinessGoal open={newBiz} onClose={() => setNewBiz(false)} onCreated={() => (setNewBiz(false), flash.flash(t('gp.goalCreated')), void biz.reload())} />
      {flash.node}
    </OwnerPage>
  );
}

const METRIC_ICON: Record<BusinessMetric, string> = { NET_REVENUE: 'payments', COMPLETED_ORDERS: 'receipt_long', NEW_SALONS: 'storefront', ORDERING_SALONS: 'groups', ACTIVE_SKUS: 'sell', AVG_DISPATCH_HOURS: 'schedule' };
const STATE_TONE: Record<BusinessGoalDto['state'], Tone> = { ACHIEVED: 'green', ON_TRACK: 'blue', AT_RISK: 'gold', BEHIND: 'red', CLOSED: 'grey' };

function fmtMetric(v: string | null, unit: BusinessGoalDto['unit'], locale: string): string {
  if (v === null) return '—';
  if (unit === 'LKR') return `LKR ${fmtMoney(v, locale)}`;
  if (unit === 'HOURS') return `${Number(v).toFixed(1)} h`;
  return fmtNumber(Number(v), locale);
}

function BusinessGoals({ q, onCreate, onChanged, full = false }: { q: ReturnType<typeof useOwnerQuery<BusinessGoalDto[]>>; onCreate: () => void; onChanged: () => void; full?: boolean }) {
  const { t, tx, locale } = useOwnerT();
  const act = useOwnerAction();
  const [closing, setClosing] = useState<{ goal: BusinessGoalDto; outcome: 'COMPLETED' | 'NOT_COMPLETED' | 'WITHDRAWN' } | null>(null);
  return (
    <Panel title={t('gp.velocity')} icon="trending_up" action={<Btn kind="soft" icon="add" className="!min-h-9 !px-3 !text-[13px]" onClick={onCreate} aria-label={t('gp.newGoal')}><span className="hidden sm:inline">{t('gp.newGoal')}</span></Btn>}>
      <DataState query={q} rows={4} isEmpty={(d) => d.filter((g) => full || g.status === 'ACTIVE').length === 0} emptyText={t('gp.noBusiness')} emptyIcon="flag">
        {(d) => (
          <ul className="space-y-3">
            {d
              .filter((g) => full || g.status === 'ACTIVE')
              .map((g, i) => (
                <li key={g.id} className="gov-tile rise-in" style={{ animationDelay: `${i * 50}ms` }}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="owner-icon-tile h-10 w-10 shrink-0">
                        <Icon name={METRIC_ICON[g.metric]} className="!text-[18px]" />
                      </span>
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 font-semibold text-on-surface">
                          {g.name}
                          <span className="rounded-md bg-brand-blue/8 px-1.5 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.05em] text-brand-blue dark:text-[#9cc2ff]">{t(`gp.m_${g.metric}` as OwnerKey)}</span>
                        </p>
                        <p className="text-[12.5px] text-on-surface-variant">
                          {t('gp.target', { v: fmtMetric(g.target, g.unit, locale) })} · {t('gp.due', { d: fmtDate(g.deadline, locale) })}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <p className="font-bold text-on-surface tabular">{fmtMetric(g.actual, g.unit, locale)}</p>
                        <p className="text-[12px] font-semibold text-brand-blue dark:text-[#9cc2ff]">{g.progress === null ? t('gp.noData') : t('gp.pct', { n: g.progress })}</p>
                      </div>
                      <Pill tone={STATE_TONE[g.state]}>{g.status === 'ACTIVE' ? t(`gp.s_${g.state}` as OwnerKey) : tx(`status.${g.status}`, g.status)}</Pill>
                    </div>
                  </div>
                  <div className="relative mt-3 h-2.5 overflow-hidden rounded-full bg-surface-container dark:bg-white/10">
                    <span className={`owner-grow-x block h-full rounded-full ${g.state === 'BEHIND' ? 'bg-error' : g.state === 'AT_RISK' ? 'bg-[#f2b705]' : g.state === 'ACHIEVED' ? 'bg-success-dot' : 'bg-brand-blue'}`} style={{ width: `${Math.min(100, Math.max(2, g.progress ?? 0))}%` }} />
                    {g.status === 'ACTIVE' && g.better === 'UP' && <span className="absolute top-0 h-full w-[3px] rounded bg-gold" style={{ left: `${Math.min(99, g.elapsed)}%` }} title={t('gp.timeGone', { n: g.elapsed })} />}
                  </div>
                  {g.status === 'ACTIVE' && full && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Btn kind="soft" className="!min-h-8 !px-3 !text-[12.5px]" icon="check" onClick={() => setClosing({ goal: g, outcome: 'COMPLETED' })}>{t('gp.closeDone')}</Btn>
                      <Btn kind="ghost" className="!min-h-8 !px-3 !text-[12.5px]" onClick={() => setClosing({ goal: g, outcome: 'NOT_COMPLETED' })}>{t('gp.closeMissed')}</Btn>
                      <Btn kind="ghost" className="!min-h-8 !px-3 !text-[12.5px]" onClick={() => setClosing({ goal: g, outcome: 'WITHDRAWN' })}>{t('gp.withdraw')}</Btn>
                    </div>
                  )}
                </li>
              ))}
          </ul>
        )}
      </DataState>
      <p className="mt-4 flex items-start gap-2 rounded-2xl bg-brand-blue/6 px-4 py-3 text-[12.5px] text-on-surface-variant dark:bg-white/[0.04]">
        <Icon name="info" className="mt-0.5 !text-[15px] text-brand-blue" />
        <span>
          <b className="text-on-surface">{t('gp.clarity')}:</b> {t('gp.clarityText')}
        </span>
      </p>
      <ReasonDialog
        open={!!closing}
        title={closing ? t(`gp.closeTitle_${closing.outcome}` as OwnerKey) : ''}
        text={t('gp.closeText')}
        confirmLabel={t('common.confirm')}
        danger={closing?.outcome !== 'COMPLETED'}
        busy={act.busy}
        error={act.error}
        onClose={() => (setClosing(null), act.setError(null))}
        onConfirm={async (reason) => {
          if (!closing) return;
          const ok = await act.send(`/owner/plans/goals/${closing.goal.id}/close`, 'POST', { outcome: closing.outcome, reason });
          if (!ok) return;
          setClosing(null);
          onChanged();
        }}
      />
    </Panel>
  );
}

function Benchmark({ biz, budget }: { biz: ReturnType<typeof useOwnerQuery<BusinessGoalDto[]>>; budget: ReturnType<typeof useOwnerQuery<BudgetDto>> }) {
  const { t, locale } = useOwnerT();
  const goals = biz.data?.filter((g) => g.status === 'ACTIVE') ?? [];
  const b = budget.data;
  return (
    <Panel title={t('gp.matrix')} icon="fact_check" bodyClass="p-0" action={<Pill tone="blue">{t('gp.liveSync')}</Pill>}>
      <DataState query={biz} rows={4} isEmpty={() => goals.length === 0 && !b?.totalCap} emptyText={t('gp.matrixEmpty')} emptyIcon="fact_check">
        {() => (
          <div className="owner-scroll overflow-x-auto">
            <table className="owner-table min-w-[640px]">
              <thead>
                <tr>
                  <th>{t('gp.colMetric')}</th>
                  <th className="text-right">{t('gp.colTarget')}</th>
                  <th className="text-right">{t('gp.colActual')}</th>
                  <th className="text-right">{t('gp.colVariance')}</th>
                  <th>{t('gp.colStatus')}</th>
                </tr>
              </thead>
              <tbody>
                {goals.map((g) => {
                  const diff = g.actual === null ? null : g.better === 'UP' ? Number(g.actual) - Number(g.target) : Number(g.target) - Number(g.actual);
                  return (
                    <tr key={g.id}>
                      <td>
                        <p className="flex items-center gap-2 font-semibold text-on-surface">
                          <Icon name={METRIC_ICON[g.metric]} className="!text-[16px] text-brand-blue" /> {g.name}
                        </p>
                      </td>
                      <td className="text-right tabular">{fmtMetric(g.target, g.unit, locale)}</td>
                      <td className="text-right font-semibold tabular">{fmtMetric(g.actual, g.unit, locale)}</td>
                      <td className={`text-right font-semibold tabular ${diff !== null && diff < 0 ? 'text-error' : 'text-success dark:text-[#7ee2a6]'}`}>{g.progress === null ? '—' : `${g.progress}%`}</td>
                      <td>
                        <Pill tone={STATE_TONE[g.state]}>{t(`gp.s_${g.state}` as OwnerKey)}</Pill>
                      </td>
                    </tr>
                  );
                })}
                {b?.totalCap && (
                  <tr>
                    <td>
                      <p className="flex items-center gap-2 font-semibold text-on-surface">
                        <Icon name="receipt_long" className="!text-[16px] text-brand-blue" /> {t('gp.opexRow')}
                      </p>
                    </td>
                    <td className="text-right tabular">{t('gp.cap', { v: fmtMoney(b.totalCap, locale) })}</td>
                    <td className="text-right font-semibold tabular">{fmtMoney(b.totalSpent, locale)}</td>
                    <td className={`text-right font-semibold tabular ${(b.health ?? 0) <= 0 ? 'text-error' : 'text-success dark:text-[#7ee2a6]'}`}>{b.health === null ? '—' : t('gp.underCap', { n: b.health })}</td>
                    <td>
                      <Pill tone={(b.health ?? 0) <= 0 ? 'red' : (b.health ?? 0) < 15 ? 'gold' : 'green'}>{(b.health ?? 0) <= 0 ? t('gp.overBudget') : t('gp.healthy')}</Pill>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </DataState>
    </Panel>
  );
}

function BehindCard({ goals, onOpen }: { goals: GoalDto[]; onOpen: (g: GoalDto) => void }) {
  const { t, tx } = useOwnerT();
  if (!goals.length)
    return (
      <section className="rise-in rounded-3xl border border-success/20 bg-success-container/60 p-5 dark:bg-success/10">
        <p className="flex items-center gap-2 font-display text-[15px] font-bold text-success dark:text-[#7ee2a6]">
          <Icon name="verified" className="!text-[18px]" /> {t('gp.noneBehind')}
        </p>
        <p className="mt-1 text-[12.5px] text-on-surface-variant">{t('gp.noneBehindText')}</p>
      </section>
    );
  return (
    <section className="rise-in rounded-3xl border border-error/25 bg-[#fff5f4] p-5 dark:bg-error/10">
      <p className="flex items-center gap-2 font-display text-[15px] font-bold uppercase tracking-[0.03em] text-error dark:text-[#ffb4ab]">
        <Icon name="warning" className="!text-[18px]" /> {t('gp.behindN', { n: goals.length })}
      </p>
      <ul className="mt-3 space-y-2">
        {goals.slice(0, 4).map((g) => (
          <li key={g.id}>
            <button type="button" onClick={() => onOpen(g)} className="btn-press w-full rounded-2xl bg-white/70 px-3.5 py-2.5 text-left transition hover:bg-white dark:bg-white/[0.05]">
              <p className="font-semibold text-on-surface">{g.name}</p>
              <p className="text-[12px] text-on-surface-variant">
                {g.assignee?.name ?? tx(`roles.${g.role}`)} · {t('goals.progress', { value: g.progress.value, target: g.target })} ({g.progress.percent}%)
              </p>
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[11.5px] text-on-surface-variant">{t('gp.safeguard')}</p>
    </section>
  );
}

function BudgetSummary({ q, onOpen }: { q: ReturnType<typeof useOwnerQuery<BudgetDto>>; onOpen: () => void }) {
  const { t, locale } = useOwnerT();
  return (
    <Panel title={t('gp.budgetTitle')} icon="account_balance" action={<button type="button" onClick={onOpen} className="text-[13px] font-semibold text-brand-blue dark:text-[#9cc2ff]">{t('gp.manage')}</button>}>
      <DataState query={q} rows={4}>
        {(b) =>
          !b.totalCap ? (
            <div className="space-y-3">
              <p className="text-[13px] text-on-surface-variant">{t('gp.budgetNone')}</p>
              <Btn kind="soft" icon="add" className="w-full" onClick={onOpen}>{t('gp.setBudget')}</Btn>
            </div>
          ) : (
            <ul className="space-y-3">
              {b.lines.filter((l) => l.cap !== null).map((l) => (
                <li key={l.category}>
                  <div className="mb-1 flex items-center justify-between text-[12.5px]">
                    <span className="font-semibold text-on-surface">{t(`exp.cat_${l.category}` as OwnerKey)}</span>
                    <span className={`tabular ${(l.used ?? 0) > 100 ? 'font-bold text-error' : 'text-on-surface-variant'}`}>{fmtMoney(l.spent, locale)} / {fmtMoney(l.cap, locale)}</span>
                  </div>
                  <ProgressBar value={Math.min(100, l.used ?? 0)} max={100} tone={(l.used ?? 0) > 100 ? 'red' : (l.used ?? 0) > 85 ? 'gold' : 'green'} label={l.category} />
                </li>
              ))}
            </ul>
          )
        }
      </DataState>
    </Panel>
  );
}

function StaffGoals({ onOpen, version }: { onOpen: (g: GoalDto) => void; version: unknown }) {
  const { t, tx, locale } = useOwnerT();
  const [status, setStatus] = useState<Filter>('');
  const [role, setRole] = useState('');
  const list = useOwnerQuery<GoalDto[]>(`/owner/goals${qs({ status, role })}`);
  const reload = list.reload;
  useEffect(() => void reload(), [version, reload]);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PillTabs value={status} onChange={setStatus} items={(['', 'ACTIVE', 'OVERDUE', 'COMPLETED', 'NOT_COMPLETED', 'WITHDRAWN'] as const).map((s) => ({ value: s, label: s ? tx(`status.${s}`) : t('goals.tabAll') }))} />
        <FilterSelect label={t('goals.allRoles')} className="w-56" value={role} onChange={setRole} options={[{ value: '', label: t('goals.allRoles') }, ...GOAL_ROLES.map((r) => ({ value: r, label: tx(`roles.${r}`) }))]} />
      </div>
      <DataState query={list} isEmpty={(d) => d.length === 0} emptyText={t('goals.empty')} emptyIcon="flag">
        {(d) => (
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {d.map((g, i) => (
              <li key={g.id} className="rise-in" style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
                <button type="button" onClick={() => onOpen(g)} className="owner-stat block h-full w-full text-left">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[12px] font-semibold text-brand-blue">{g.reference}</p>
                      <p className="mt-0.5 font-display text-[17px] font-bold leading-tight text-on-surface">{g.name}</p>
                    </div>
                    <StatusPill status={g.displayStatus} />
                  </div>
                  <p className="mt-2 text-[13px] text-on-surface-variant">{t(`goals.metric_${g.metric}` as OwnerKey)}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Pill tone={g.scope === 'TEAM' ? 'violet' : 'blue'}>{g.scope === 'TEAM' ? t('goals.team') : t('goals.individual')}</Pill>
                    <Pill tone="grey">{g.assignee?.name ?? tx(`roles.${g.role}`)}</Pill>
                  </div>
                  <div className="mt-4">
                    <div className="mb-1.5 flex justify-between text-[13px]">
                      <span className="font-semibold text-on-surface tabular">{t('goals.progress', { value: g.progress.value, target: g.target })}</span>
                      <span className="text-on-surface-variant">{g.progress.percent}%</span>
                    </div>
                    <ProgressBar value={g.progress.value} max={g.target} tone={g.displayStatus === 'OVERDUE' || g.displayStatus === 'NOT_COMPLETED' ? 'red' : g.progress.percent >= 100 ? 'green' : 'blue'} />
                  </div>
                  <p className="mt-3 flex items-center gap-1.5 text-[12.5px] text-on-surface-variant">
                    <Icon name="calendar_month" className="!text-[14px]" /> {t('goals.deadline', { date: fmtDate(g.deadline, locale) })}
                  </p>
                </button>
              </li>
            ))}
          </ul>
        )}
      </DataState>
    </div>
  );
}

function monthNow(): string {
  return new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 7);
}
function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
}

function Budgets({ onSaved }: { onSaved: () => void }) {
  const { t, locale } = useOwnerT();
  const [month, setMonth] = useState(monthNow());
  const q = useOwnerQuery<BudgetDto>(`/owner/plans/budget${qs({ month })}`);
  const act = useOwnerAction();
  const [caps, setCaps] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (q.data) setCaps(Object.fromEntries(q.data.lines.map((l) => [l.category, l.cap ?? ''])));
  }, [q.data]);
  const changed = q.data ? q.data.lines.filter((l) => (l.cap ?? '') !== (caps[l.category] ?? '') && !(l.cap && caps[l.category] && Number(l.cap) === Number(caps[l.category]))) : [];
  const months = [shiftMonth(monthNow(), 1), ...Array.from({ length: 6 }, (_, i) => shiftMonth(monthNow(), -i))];
  return (
    <Panel
      title={t('gp.budgetTitle')}
      icon="account_balance"
      action={
        <select value={month} onChange={(e) => setMonth(e.target.value)} className="field-well h-10 rounded-xl px-3 text-[13px] font-semibold text-on-surface focus:outline-none" aria-label={t('exp.month')}>
          {months.map((m) => (
            <option key={m} value={m}>
              {new Date(`${m}-01T00:00:00Z`).toLocaleDateString(locale === 'si' ? 'si-LK' : 'en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })}
            </option>
          ))}
        </select>
      }
    >
      <DataState query={q} rows={6}>
        {(b) => (
          <div className="space-y-4">
            <p className="text-[13px] text-on-surface-variant">{t('gp.budgetText')}</p>
            <ul className="divide-y divide-border/70 rounded-2xl border border-border/70">
              {b.lines.map((l) => (
                <li key={l.category} className="grid grid-cols-1 gap-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_160px_minmax(0,1fr)] sm:items-center">
                  <span className="font-semibold text-on-surface">{t(`exp.cat_${l.category}` as OwnerKey)}</span>
                  <span className="field-well flex h-10 items-center gap-1.5 rounded-xl px-3">
                    <span className="text-[12px] font-bold text-on-surface-variant">LKR</span>
                    <input
                      inputMode="decimal"
                      aria-label={t('gp.capFor', { cat: t(`exp.cat_${l.category}` as OwnerKey) })}
                      value={caps[l.category] ?? ''}
                      placeholder={t('gp.noCap')}
                      onChange={(e) => setCaps({ ...caps, [l.category]: e.target.value.replace(/[^0-9.]/g, '') })}
                      className="w-full bg-transparent text-[13.5px] font-semibold text-on-surface tabular focus:outline-none"
                    />
                  </span>
                  <span>
                    <span className="mb-1 flex justify-between text-[12px] text-on-surface-variant">
                      <span>{t('gp.spent', { v: fmtMoney(l.spent, locale) })}</span>
                      <span className={(l.used ?? 0) > 100 ? 'font-bold text-error' : ''}>{l.used === null ? '—' : `${l.used}%`}</span>
                    </span>
                    <ProgressBar value={Math.min(100, l.used ?? 0)} max={100} tone={(l.used ?? 0) > 100 ? 'red' : (l.used ?? 0) > 85 ? 'gold' : 'green'} label={l.category} />
                  </span>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[13px] text-on-surface-variant">
                {b.totalCap ? t('gp.totals', { spent: fmtMoney(b.totalSpent, locale), cap: fmtMoney(b.totalCap, locale) }) : t('gp.budgetNone')}
              </p>
              <Btn kind="primary" icon="save" disabled={changed.length === 0} onClick={() => setSaving(true)}>
                {t('gp.saveBudget')}
              </Btn>
            </div>
          </div>
        )}
      </DataState>
      <ReasonDialog
        open={saving}
        title={t('gp.saveBudget')}
        confirmLabel={t('common.save')}
        busy={act.busy}
        error={act.error}
        onClose={() => (setSaving(false), act.setError(null))}
        onConfirm={async (reason) => {
          const body = { month, reason, caps: changed.map((l) => ({ category: l.category, cap: (caps[l.category] ?? '').trim() === '' ? null : Number(caps[l.category]) })) };
          const r = await act.send<BudgetDto>('/owner/plans/budget', 'PUT', body);
          if (!r) return;
          setSaving(false);
          q.setData(r);
          onSaved();
        }}
      />
    </Panel>
  );
}

function NewBusinessGoal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const { t } = useOwnerT();
  const act = useOwnerAction();
  const [form, setForm] = useState({ name: '', metric: 'NET_REVENUE' as BusinessMetric, target: '', startDate: today(), deadline: inDays(30), notes: '' });
  const unit = BUSINESS_METRICS[form.metric].unit;
  return (
    <SlideOver
      open={open}
      onClose={onClose}
      icon="flag"
      title={t('gp.newGoal')}
      subtitle={t('gp.newGoalSub')}
      footer={
        <div className="flex justify-end gap-2">
          <Btn kind="ghost" onClick={onClose}>{t('common.cancel')}</Btn>
          <Btn
            kind="primary"
            icon="save"
            busy={act.busy}
            onClick={async () => {
              const r = await act.send('/owner/plans/goals', 'POST', { ...form, target: Number(form.target), notes: form.notes || null });
              if (r) {
                setForm({ name: '', metric: 'NET_REVENUE', target: '', startDate: today(), deadline: inDays(30), notes: '' });
                onCreated();
              }
            }}
          >
            {t('gp.saveGoal')}
          </Btn>
        </div>
      }
    >
      <div className="space-y-4">
        <TextField label={t('gp.fName')} value={form.name} maxLength={120} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={t('gp.fNameHint')} />
        <SelectField label={t('gp.fMetric')} value={form.metric} onChange={(e) => setForm({ ...form, metric: e.target.value as BusinessMetric })} options={BUSINESS_METRIC_CODES.map((m) => ({ value: m, label: t(`gp.m_${m}` as OwnerKey) }))} />
        <p className="rounded-2xl bg-brand-blue/6 px-4 py-3 text-[12.5px] text-on-surface-variant dark:bg-white/[0.04]">{t(`gp.mx_${form.metric}` as OwnerKey)}</p>
        <TextField label={t('gp.fTarget', { unit: t(`gp.u_${unit}` as OwnerKey) })} inputMode="decimal" value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value.replace(/[^0-9.]/g, '') })} />
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label={t('gp.fStart')} type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
          <TextField label={t('gp.fDeadline')} type="date" min={form.startDate} value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} />
        </div>
        <TextArea label={t('gp.fNotes')} value={form.notes} maxLength={500} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        <InlineError message={act.error} />
        <p className="flex items-start gap-2 text-[12px] text-on-surface-variant">
          <Icon name="shield" className="mt-0.5 !text-[15px] text-brand-blue" /> {t('gp.liveNote')}
        </p>
      </div>
    </SlideOver>
  );
}

function GoalDrawer({ goal, onClose, onChanged }: { goal: GoalDto | null; onClose: () => void; onChanged: (g: GoalDto) => void }) {
  const { t, tx, locale } = useOwnerT();
  const act = useOwnerAction();
  const [dialog, setDialog] = useState<'edit' | 'close' | 'withdraw' | null>(null);
  const [edit, setEdit] = useState({ target: '', deadline: '' });
  const g = goal;
  const done = (next: GoalDto | undefined) => {
    if (!next) return;
    setDialog(null);
    onChanged(next);
  };
  return (
    <SlideOver
      open={!!g}
      onClose={onClose}
      icon="flag"
      title={g ? `${g.reference} · ${g.name}` : ''}
      subtitle={g ? `${t(`goals.metric_${g.metric}` as OwnerKey)} · ${g.assignee?.name ?? tx(`roles.${g.role}`)}` : undefined}
      badge={g && <StatusPill status={g.displayStatus} />}
      footer={
        g?.status === 'ACTIVE' ? (
          <div className="grid gap-2 sm:grid-cols-3">
            <Btn kind="soft" icon="edit" onClick={() => (setEdit({ target: String(g.target), deadline: g.deadline.slice(0, 10) }), setDialog('edit'))}>
              {t('common.edit')}
            </Btn>
            <Btn kind="primary" icon="fact_check" onClick={() => setDialog('close')}>
              {t('goals.closeGoal')}
            </Btn>
            <Btn kind="danger" icon="close" onClick={() => setDialog('withdraw')}>
              {t('goals.withdraw')}
            </Btn>
          </div>
        ) : undefined
      }
    >
      {g && (
        <div className="space-y-5">
          <div>
            <div className="mb-1.5 flex justify-between text-[14px]">
              <span className="font-semibold text-on-surface">{g.status === 'ACTIVE' ? t('goals.progress', { value: g.progress.value, target: g.target }) : t('goals.result', { value: g.resultValue ?? 0, target: g.target })}</span>
              <span className="text-on-surface-variant">{g.progress.percent}%</span>
            </div>
            <ProgressBar value={g.progress.value} max={g.target} tone={g.progress.percent >= 100 ? 'green' : 'blue'} />
          </div>
          <KeyValues
            rows={[
              [t('goals.scope'), g.scope === 'TEAM' ? t('goals.team') : t('goals.individual')],
              [t('goals.role'), tx(`roles.${g.role}`)],
              [t('goals.start'), fmtDate(g.startDate, locale)],
              [t('goals.deadlineLabel'), fmtDate(g.deadline, locale)],
              ...(g.reviewPeriod ? ([[t('goals.reviewPeriod'), g.reviewPeriod]] as [string, string][]) : []),
            ]}
          />
          {g.description && <p className="text-[14px] text-on-surface">{g.description}</p>}
          {g.instructions && (
            <div>
              <p className="text-[12px] font-bold uppercase tracking-[0.06em] text-on-surface-variant">{t('goals.instructionsLabel')}</p>
              <p className="mt-1 whitespace-pre-line text-[13.5px] text-on-surface">{g.instructions}</p>
            </div>
          )}
          {g.progress.members && (
            <section>
              <h3 className="mb-2 font-display text-[15px] font-bold text-on-surface">{t('goals.members')}</h3>
              <ul className="space-y-1.5">
                {g.progress.members.map((m) => (
                  <li key={m.userId} className="flex justify-between rounded-xl bg-surface-container-low/80 px-3 py-2 text-[13.5px] dark:bg-white/[0.04]">
                    <span className="text-on-surface">{m.name}</span>
                    <span className="font-semibold tabular">{m.value}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {g.feedback && <p className="rounded-2xl bg-brand-blue/5 px-4 py-3 text-[13.5px] text-on-surface">“{g.feedback}”</p>}
          <section>
            <h3 className="mb-2 font-display text-[15px] font-bold text-on-surface">{t('goals.revisions')}</h3>
            {g.revisions.length === 0 ? (
              <p className="text-[13px] text-on-surface-variant">{t('goals.noRevisions')}</p>
            ) : (
              <ul className="owner-timeline">
                {g.revisions.map((r, i) => (
                  <li key={i}>
                    <p className="text-[13px] font-semibold text-on-surface">
                      {r.by} · {fmtDateTime(r.at, locale)}
                    </p>
                    <p className="text-[12.5px] text-on-surface-variant">
                      {Object.keys(r.newValues)
                        .map((k) => `${k}: ${String(r.oldValues[k] ?? '—').slice(0, 10)} → ${String(r.newValues[k]).slice(0, 10)}`)
                        .join(' · ')}
                    </p>
                    <p className="text-[12.5px] text-on-surface">{r.reason}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <ReasonDialog open={dialog === 'edit'} title={t('goals.editTitle')} text={t('goals.editHint')} confirmLabel={t('common.save')} busy={act.busy} error={act.error} onClose={() => (setDialog(null), act.setError(null))}
            onConfirm={async (reason) => {
              const body: Record<string, unknown> = { reason };
              if (Number(edit.target) !== g.target) body.target = Number(edit.target);
              if (edit.deadline !== g.deadline.slice(0, 10)) body.deadline = new Date(`${edit.deadline}T23:59:59`).toISOString();
              done(await act.send<GoalDto>(`/owner/goals/${g.id}`, 'PATCH', body));
            }}
          >
            <TextField label={t('goals.target')} type="number" min={1} value={edit.target} onChange={(e) => setEdit((x) => ({ ...x, target: e.target.value }))} />
            <TextField label={t('goals.deadlineLabel')} type="date" value={edit.deadline} onChange={(e) => setEdit((x) => ({ ...x, deadline: e.target.value }))} />
          </ReasonDialog>
          <ReasonDialog open={dialog === 'close'} title={t('goals.closeTitle')} text={t('goals.closeHint')} reasonLabel={t('goals.feedback')} confirmLabel={t('goals.closeGoal')} busy={act.busy} error={act.error} onClose={() => (setDialog(null), act.setError(null))}
            onConfirm={async (feedback) => done(await act.send<GoalDto>(`/owner/goals/${g.id}/close`, 'POST', { outcome: 'REVIEW', feedback }))}
          />
          <ReasonDialog open={dialog === 'withdraw'} title={t('goals.withdrawTitle')} confirmLabel={t('goals.withdraw')} danger busy={act.busy} error={act.error} onClose={() => (setDialog(null), act.setError(null))}
            onConfirm={async (feedback) => done(await act.send<GoalDto>(`/owner/goals/${g.id}/close`, 'POST', { outcome: 'WITHDRAW', feedback }))}
          />
        </div>
      )}
    </SlideOver>
  );
}

function CreateGoal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const { t, tx } = useOwnerT();
  const act = useOwnerAction();
  const [f, setF] = useState({ name: '', description: '', scope: 'INDIVIDUAL', role: 'STOCK_MANAGER' as Role, assigneeId: '', metric: 'STOCK_COUNTS_SUBMITTED' as GoalMetric, target: '5', startDate: today(), deadline: inDays(30), reviewPeriod: '', instructions: '' });
  const staff = useOwnerQuery<{ items: StaffMemberDto[] }>(open ? `/owner/staff${qs({ role: f.role, status: 'ACTIVE' })}` : null);
  const metrics = (Object.keys(GOAL_METRICS) as GoalMetric[]).filter((m) => (GOAL_METRICS[m].roles as readonly Role[]).includes(f.role));
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF((x) => {
      const next = { ...x, [k]: e.target.value };
      if (k === 'role') {
        const ms = (Object.keys(GOAL_METRICS) as GoalMetric[]).filter((m) => (GOAL_METRICS[m].roles as readonly Role[]).includes(next.role));
        next.metric = ms[0];
        next.assigneeId = '';
      }
      return next;
    });
  return (
    <ReasonDialog
      open={open}
      title={t('goals.createTitle')}
      confirmLabel={t('goals.create')}
      requireReason={false}
      busy={act.busy}
      error={act.error}
      onClose={() => (onClose(), act.setError(null))}
      onConfirm={async () => {
        const r = await act.send('/owner/goals', 'POST', {
          name: f.name,
          description: f.description || undefined,
          scope: f.scope,
          role: f.role,
          assigneeId: f.scope === 'INDIVIDUAL' ? f.assigneeId || undefined : undefined,
          metric: f.metric,
          target: Number(f.target),
          startDate: new Date(`${f.startDate}T00:00:00`).toISOString(),
          deadline: new Date(`${f.deadline}T23:59:59`).toISOString(),
          reviewPeriod: f.reviewPeriod || undefined,
          instructions: f.instructions || undefined,
        });
        if (r) onCreated();
      }}
    >
      <TextField label={t('goals.name')} value={f.name} onChange={set('name')} maxLength={120} />
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectField label={t('goals.scope')} value={f.scope} onChange={set('scope')} options={[{ value: 'INDIVIDUAL', label: t('goals.individual') }, { value: 'TEAM', label: t('goals.team') }]} />
        <SelectField label={t('goals.role')} value={f.role} onChange={set('role')} options={GOAL_ROLES.map((r) => ({ value: r, label: tx(`roles.${r}`) }))} />
      </div>
      {f.scope === 'INDIVIDUAL' && (
        <SelectField
          label={t('goals.assignee')}
          value={f.assigneeId}
          onChange={set('assigneeId')}
          options={[{ value: '', label: staff.data && staff.data.items.length === 0 ? t('goals.noStaffForRole') : t('goals.chooseStaff') }, ...(staff.data?.items ?? []).map((s) => ({ value: s.id, label: `${s.fullName ?? s.email} (${s.employeeCode ?? '—'})` }))]}
        />
      )}
      <SelectField label={t('goals.metric')} value={f.metric} onChange={set('metric')} options={metrics.map((m) => ({ value: m, label: t(`goals.metric_${m}` as OwnerKey) }))} />
      <div className="grid gap-3 sm:grid-cols-3">
        <TextField label={t('goals.target')} type="number" min={1} value={f.target} onChange={set('target')} />
        <TextField label={t('goals.start')} type="date" value={f.startDate} onChange={set('startDate')} />
        <TextField label={t('goals.deadlineLabel')} type="date" value={f.deadline} onChange={set('deadline')} />
      </div>
      <TextField label={t('goals.reviewPeriod')} value={f.reviewPeriod} onChange={set('reviewPeriod')} maxLength={60} />
      <TextArea label={t('goals.description')} value={f.description} onChange={set('description')} maxLength={1000} />
      <TextArea label={t('goals.instructions')} value={f.instructions} onChange={set('instructions')} maxLength={2000} />
    </ReasonDialog>
  );
}
