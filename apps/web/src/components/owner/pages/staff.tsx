'use client';

import { STAFF_ROLES, type Role, type StaffDetailDto, type StaffMemberDto, type StaffSummaryDto } from '@bossone/shared';
import { useState } from 'react';
import { Icon } from '../../icons';
import { useShop } from '../../shop-context';
import { downloadCsv, fmtDate, fmtDateTime, initials, qs, useOwnerAction, useOwnerQuery } from '../data';
import { useOwnerT, type OwnerKey } from '../i18n';
import { useDebounced } from '../../pager';
import { Btn, DataState, FilterSelect, InlineError, KeyValues, OwnerPage, Panel, Pill, ReasonDialog, SearchBox, SelectField, SlideOver, StatCard, StatusPill, TextField, useFlash, type Tone } from '../ui';

const ROLE_TONE: Record<Role, Tone> = {
  OWNER_ADMIN: 'navy',
  STOCK_MANAGER: 'blue',
  QUALITY_CONTROLLER: 'violet',
  DELIVERER: 'gold',
  ACCOUNTANT: 'green',
  SERVICE_MANAGER: 'blue',
  CUSTOMER: 'grey',
};

/** Staff & Accounts (design "Main"): the team, roles, invitations and suspensions. */
export function OwnerStaff() {
  const { t, locale } = useOwnerT();
  const { me } = useShop();
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const search = useDebounced(q, 300);
  const list = useOwnerQuery<{ items: StaffMemberDto[]; summary: StaffSummaryDto }>(`/owner/staff${qs({ q: search, role, status })}`);
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const flash = useFlash();
  const resend = useOwnerAction();
  const s = list.data?.summary;
  const roleLabel = (r: Role) => t(`roles.${r}` as OwnerKey);
  const deptLabel = (r: Role) => t(`departments.${r}` as OwnerKey);

  const exportDirectory = () => {
    const rows = list.data?.items ?? [];
    downloadCsv(
      `bossone-staff-${new Date().toISOString().slice(0, 10)}.csv`,
      [t('staff.colId'), t('staff.fullName'), t('staff.email'), t('staff.role'), t('staff.colDepartment'), t('staff.colStatus'), t('staff.colLastLogin')],
      rows.map((m) => [m.employeeCode, m.fullName, m.email, m.roles.map(roleLabel).join(', '), m.roles.map(deptLabel).join(', '), t(`status.${m.status}` as OwnerKey), m.lastSignInAt ? fmtDateTime(m.lastSignInAt, locale) : '']),
    );
  };

  return (
    <OwnerPage
      eyebrow={t('staff.eyebrow')}
      title={t('staff.title')}
      intro={t('staff.intro')}
      actions={
        <>
          <Btn kind="ghost" icon="file_download" onClick={exportDirectory} disabled={!list.data}>
            {t('staff.export')}
          </Btn>
          <Btn kind="primary" icon="person_add" onClick={() => setAdding(true)}>
            {t('staff.add')}
          </Btn>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
        <StatCard loading={!s} icon="badge" tone="blue" label={t('staff.total')} value={s?.total ?? 0} note={s && t('staff.totalNote', { count: Object.keys(s.byRole).length })} />
        <StatCard loading={!s} icon="verified_user" tone="green" label={t('staff.active')} value={s?.active ?? 0} note={t('staff.activeNote')} />
        <StatCard loading={!s} icon="block" tone="grey" label={t('staff.suspended')} value={s?.suspended ?? 0} note={t('staff.suspendedNote')} />
        <StatCard loading={!s} icon="mail" tone="gold" label={t('staff.invited')} value={s?.invited ?? 0} note={t('staff.invitedNote')} />
      </div>

      <div className="flex items-start gap-3 rounded-3xl border border-brand-blue/15 bg-brand-blue/5 p-4 dark:bg-brand-blue/10">
        <span className="owner-icon-tile h-10 w-10 shrink-0">
          <Icon name="shield_person" className="!text-[19px]" />
        </span>
        <div>
          <p className="font-semibold text-on-surface">{t('staff.securityTitle')}</p>
          <p className="text-[13.5px] text-on-surface-variant">{t('staff.securityText')}</p>
        </div>
      </div>

      <Panel bodyClass="p-0">
        <div className="grid gap-2 border-b border-border/70 p-4 md:grid-cols-[minmax(0,1.6fr)_repeat(2,minmax(0,1fr))_auto]">
          <SearchBox value={q} onChange={setQ} placeholder={t('staff.search')} />
          <FilterSelect label={t('staff.allRoles')} value={role} onChange={setRole} options={[{ value: '', label: t('staff.allRoles') }, ...STAFF_ROLES.map((r) => ({ value: r, label: roleLabel(r) }))]} />
          <FilterSelect
            label={t('staff.allStatuses')}
            value={status}
            onChange={setStatus}
            options={[{ value: '', label: t('staff.allStatuses') }, ...(['ACTIVE', 'INVITED', 'SUSPENDED'] as const).map((v) => ({ value: v, label: t(`status.${v}`) }))]}
          />
          <Btn kind="ghost" icon="filter_alt_off" disabled={!q && !role && !status} onClick={() => (setQ(''), setRole(''), setStatus(''))}>
            {t('common.clear')}
          </Btn>
        </div>
        <DataState query={list} isEmpty={(d) => d.items.length === 0} emptyText={t('staff.empty')} emptyIcon="badge">
          {(d) => (
            <div className="overflow-x-auto">
              <table className="owner-table min-w-[900px]">
                <thead>
                  <tr>
                    <th>{t('staff.colEmployee')}</th>
                    <th>{t('staff.colId')}</th>
                    <th>{t('staff.colRole')}</th>
                    <th>{t('staff.colDepartment')}</th>
                    <th>{t('staff.colStatus')}</th>
                    <th>{t('staff.colLastLogin')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {d.items.map((m) => (
                    <tr key={m.id} className={`is-click ${openId === m.id ? 'is-on' : ''} ${m.status === 'SUSPENDED' ? 'opacity-60' : ''}`} onClick={() => setOpenId(m.id)}>
                      <td>
                        <div className="flex items-center gap-3">
                          <span className="owner-avatar !h-10 !w-10 !rounded-xl text-[13px]">{initials(m.fullName ?? m.email)}</span>
                          <div className="min-w-0">
                            <p className={`font-semibold text-on-surface ${m.status === 'SUSPENDED' ? 'line-through' : ''}`}>
                              {m.fullName ?? '—'} {me && me.id === m.id && <Pill tone="gold" className="ml-1 !py-0.5">{t('staff.you')}</Pill>}
                            </p>
                            <p className="truncate text-[12.5px] text-on-surface-variant">{m.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap font-semibold tabular text-on-surface">{m.employeeCode ?? '—'}</td>
                      <td>
                        <div className="flex flex-wrap gap-1">
                          {m.roles.map((r) => (
                            <Pill key={r} tone={ROLE_TONE[r]}>
                              {roleLabel(r)}
                            </Pill>
                          ))}
                        </div>
                      </td>
                      <td className="text-on-surface">{m.roles.map(deptLabel).join(', ')}</td>
                      <td>
                        <StatusPill status={m.status} />
                      </td>
                      <td className="text-on-surface-variant">{m.lastSignInAt ? fmtDateTime(m.lastSignInAt, locale) : t('staff.never')}</td>
                      <td className="text-right">
                        {m.status === 'INVITED' ? (
                          <Btn
                            kind="soft"
                            className="!min-h-9 !px-3 !text-[13px]"
                            busy={resend.busy}
                            onClick={async (e) => {
                              e.stopPropagation();
                              const r = await resend.send<{ invitationSent: boolean }>(`/owner/staff/${m.id}/resend-invitation`, 'POST');
                              if (r) flash.flash(r.invitationSent ? t('staff.invitationResent') : t('staff.invitationNotSent'));
                            }}
                          >
                            {t('staff.resend')}
                          </Btn>
                        ) : (
                          <Btn kind="soft" className="!min-h-9 !px-3 !text-[13px]" onClick={(e) => (e.stopPropagation(), setOpenId(m.id))}>
                            {t('common.details')}
                          </Btn>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DataState>
        {resend.error && (
          <div className="p-4">
            <InlineError message={resend.error} />
          </div>
        )}
      </Panel>

      <StaffDrawer id={openId} selfId={me ? me.id : null} onClose={() => setOpenId(null)} onChanged={() => void list.reload()} />
      <AddStaff
        open={adding}
        onClose={() => setAdding(false)}
        onCreated={(sent) => {
          setAdding(false);
          flash.flash(sent ? t('staff.created') : t('staff.invitationNotSent'));
          void list.reload();
        }}
      />
      {flash.node}
    </OwnerPage>
  );
}

function StaffDrawer({ id, selfId, onClose, onChanged }: { id: string | null; selfId: string | null; onClose: () => void; onChanged: () => void }) {
  const { t, tx, locale } = useOwnerT();
  const q = useOwnerQuery<StaffDetailDto>(id ? `/owner/staff/${id}` : null);
  const act = useOwnerAction();
  const [dialog, setDialog] = useState<'role' | 'suspend' | null>(null);
  const [nextRole, setNextRole] = useState<Role>('STOCK_MANAGER');
  const m = q.data;
  const isSelf = !!m && m.id === selfId;

  const done = (next: StaffDetailDto | undefined) => {
    if (!next) return;
    q.setData(next);
    setDialog(null);
    onChanged();
  };

  return (
    <SlideOver
      open={!!id}
      onClose={onClose}
      icon="badge"
      title={m ? `${m.employeeCode ?? ''} · ${m.fullName ?? m.email}` : t('common.loading')}
      subtitle={m ? m.roles.map((r) => `${tx(`roles.${r}`)} (${tx(`departments.${r}`)})`).join(', ') : undefined}
      badge={m && <StatusPill status={m.status} />}
      footer={
        m && !isSelf ? (
          <div className="grid gap-2 sm:grid-cols-2">
            <Btn kind="soft" icon="swap_horiz" onClick={() => (setNextRole(m.roles[0] ?? 'STOCK_MANAGER'), setDialog('role'))}>
              {t('staff.changeRole')}
            </Btn>
            <Btn kind={m.status === 'SUSPENDED' ? 'primary' : 'danger'} icon={m.status === 'SUSPENDED' ? 'lock_open' : 'block'} onClick={() => setDialog('suspend')}>
              {m.status === 'SUSPENDED' ? t('staff.reactivate') : t('staff.suspend')}
            </Btn>
          </div>
        ) : undefined
      }
    >
      <DataState query={q} rows={6}>
        {(d) => (
          <div className="space-y-6">
            <section>
              <h3 className="mb-2 text-[12px] font-bold uppercase tracking-[0.07em] text-on-surface-variant">{t('staff.credentials')}</h3>
              <KeyValues
                rows={[
                  [t('staff.email'), d.email ?? '—'],
                  [t('staff.phone'), d.phone ?? '—'],
                  [t('staff.role'), d.roles.map((r) => tx(`roles.${r}`)).join(', ')],
                  [t('staff.created_at'), fmtDate(d.createdAt, locale)],
                  [t('staff.colLastLogin'), d.lastSignInAt ? fmtDateTime(d.lastSignInAt, locale) : t('staff.never')],
                ]}
              />
            </section>
            <section>
              <h3 className="mb-2 text-[12px] font-bold uppercase tracking-[0.07em] text-on-surface-variant">{t('staff.permissions')}</h3>
              <div className="flex flex-wrap gap-1.5">
                {d.permissions.map((p) => (
                  <span key={p} className="rounded-lg bg-surface-container px-2 py-1 font-mono text-[11.5px] text-on-surface">
                    {p}
                  </span>
                ))}
              </div>
            </section>
            <section>
              <h3 className="mb-2 text-[12px] font-bold uppercase tracking-[0.07em] text-on-surface-variant">{t('staff.activity')}</h3>
              {d.activity.length === 0 ? (
                <p className="text-[13px] text-on-surface-variant">—</p>
              ) : (
                <ul className="owner-timeline">
                  {d.activity.map((a, i) => (
                    <li key={i}>
                      <p className="text-[13.5px] font-semibold text-on-surface">{a.action}</p>
                      <p className="text-[12px] text-on-surface-variant">
                        {fmtDateTime(a.at, locale)}
                        {a.by ? ` · ${a.by}` : ''}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </DataState>
      {m && (
        <>
          <ReasonDialog
            open={dialog === 'role'}
            title={t('staff.changeRoleTitle', { name: m.fullName ?? m.email ?? '' })}
            confirmLabel={t('staff.changeRole')}
            busy={act.busy}
            error={act.error}
            onClose={() => setDialog(null)}
            onConfirm={async (reason) => done(await act.send<StaffDetailDto>(`/owner/staff/${m.id}/role`, 'POST', { role: nextRole, reason }))}
          >
            <SelectField label={t('staff.role')} value={nextRole} onChange={(e) => setNextRole(e.target.value as Role)} options={STAFF_ROLES.map((r) => ({ value: r, label: tx(`roles.${r}`) }))} />
          </ReasonDialog>
          <ReasonDialog
            open={dialog === 'suspend'}
            title={m.status === 'SUSPENDED' ? t('staff.reactivateTitle', { name: m.fullName ?? '' }) : t('staff.suspendTitle', { name: m.fullName ?? '' })}
            text={m.status === 'SUSPENDED' ? undefined : t('staff.suspendText')}
            confirmLabel={m.status === 'SUSPENDED' ? t('staff.reactivate') : t('staff.suspend')}
            danger={m.status !== 'SUSPENDED'}
            busy={act.busy}
            error={act.error}
            onClose={() => setDialog(null)}
            onConfirm={async (reason) => done(await act.send<StaffDetailDto>(`/owner/staff/${m.id}/suspension`, 'POST', { suspended: m.status !== 'SUSPENDED', reason }))}
          />
        </>
      )}
    </SlideOver>
  );
}

function AddStaff({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (invitationSent: boolean) => void }) {
  const { t, tx } = useOwnerT();
  const act = useOwnerAction();
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', role: 'STOCK_MANAGER' as Role });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  return (
    <ReasonDialog
      open={open}
      title={t('staff.addTitle')}
      text={t('staff.addHint')}
      confirmLabel={t('staff.add')}
      requireReason={false}
      busy={act.busy}
      error={act.error}
      onClose={() => (onClose(), act.setError(null))}
      onConfirm={async () => {
        const r = await act.send<{ invitationSent: boolean }>('/owner/staff', 'POST', { fullName: form.fullName, email: form.email, phone: form.phone || undefined, role: form.role });
        if (r) {
          setForm({ fullName: '', email: '', phone: '', role: 'STOCK_MANAGER' });
          onCreated(r.invitationSent);
        }
      }}
    >
      <TextField label={t('staff.fullName')} value={form.fullName} onChange={set('fullName')} required minLength={2} autoComplete="off" />
      <TextField label={t('staff.email')} type="email" value={form.email} onChange={set('email')} required autoComplete="off" />
      <TextField label={t('staff.phone')} type="tel" value={form.phone} onChange={set('phone')} autoComplete="off" />
      <SelectField label={t('staff.role')} value={form.role} onChange={set('role')} options={STAFF_ROLES.map((r) => ({ value: r, label: tx(`roles.${r}`) }))} />
    </ReasonDialog>
  );
}
