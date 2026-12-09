'use client';

import type { Permission, Role, RolesMatrixDto } from '@bossone/shared';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Icon } from '../../icons';
import { fmtNumber, useOwnerQuery } from '../data';
import { useOwnerT } from '../i18n';
import { ExportButton } from '../kit';
import { DataState, OwnerPage, Panel, Pill, SearchBox, StatCard } from '../ui';

type View = 'all' | 'granted' | 'protected';

const ROLE_ICON: Record<Role, string> = {
  OWNER_ADMIN: 'shield_person',
  ACCOUNTANT: 'payments',
  STOCK_MANAGER: 'warehouse',
  QUALITY_CONTROLLER: 'verified',
  SERVICE_MANAGER: 'support_agent',
  DELIVERER: 'local_shipping',
  CUSTOMER: 'storefront',
};

/**
 * Roles & Permissions: what each role can see and do, grouped by business area, with the
 * safeguards the system enforces. Rights are fixed by security policy (checked by the API on every
 * request); people are given roles in Staff & Accounts.
 */
export function OwnerRoles() {
  const { t, tx, locale } = useOwnerT();
  const q = useOwnerQuery<RolesMatrixDto>('/owner/roles');
  const [role, setRole] = useState<Role>('STOCK_MANAGER');
  const [view, setView] = useState<View>('all');
  const [compare, setCompare] = useState(false);
  const [term, setTerm] = useState('');
  const d = q.data;
  const selected = d?.roles.find((r) => r.role === role);

  const groups = useMemo(() => {
    if (!d || !selected) return [];
    const match = (p: Permission) => {
      const label = `${p} ${tx(`perm.${p}`, p)}`.toLowerCase();
      if (term && !label.includes(term.toLowerCase())) return false;
      if (view === 'granted') return compare ? d.roles.some((r) => r.permissions.includes(p)) : selected.permissions.includes(p);
      if (view === 'protected') return d.protectedPermissions.includes(p);
      return true;
    };
    return d.groups.map((g) => ({ ...g, permissions: g.permissions.filter(match) })).filter((g) => g.permissions.length > 0);
  }, [d, selected, term, view, compare, tx]);

  return (
    <OwnerPage
      eyebrow={t('rbac.eyebrow')}
      title={t('rbac.title')}
      intro={t('rbac.intro')}
      actions={
        <>
          <ExportButton path="/owner/roles/export" fileName="bossone-roles-permissions.csv" label={t('rbac.export')} />
          <Link href="/owner/staff" className="owner-btn-primary btn-press inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-[14px] font-semibold">
            <Icon name="badge" className="!text-[18px]" /> {t('rbac.assign')}
          </Link>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
        <StatCard loading={!d} icon="shield_person" tone="blue" label={t('rbac.roles')} value={fmtNumber(d?.totals.roles, locale)} note={t('rbac.rolesNote')} />
        <StatCard loading={!d} icon="badge" tone="violet" label={t('rbac.staff')} value={fmtNumber(d?.totals.staff, locale)} note={d && t('rbac.staffNote', { n: d.totals.staffRoles })} />
        <StatCard loading={!d} icon="lock" tone="gold" label={t('rbac.protected')} value={fmtNumber(d?.totals.protected, locale)} note={t('rbac.protectedNote')} />
        <StatCard loading={!d} icon="key" tone="green" label={t('rbac.permissions')} value={fmtNumber(d?.totals.permissions, locale)} note={t('rbac.permissionsNote')} />
      </div>

      <DataState query={q} rows={8}>
        {(m) => (
          <div className="grid gap-6 xl:grid-cols-[300px_minmax(0,1fr)]">
            <div className="space-y-6">
              <Panel title={t('rbac.teamRoles')} icon="groups" bodyClass="p-3">
                <ul className="space-y-1.5">
                  {m.roles.map((r) => (
                    <li key={r.role}>
                      <button type="button" onClick={() => setRole(r.role)} aria-pressed={role === r.role} className={`owner-row flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left ${role === r.role ? 'is-on' : ''}`}>
                        <span className={`owner-stat-ic ${r.role === 'OWNER_ADMIN' ? 'tone-gold' : 'tone-blue'} shrink-0`}>
                          <Icon name={ROLE_ICON[r.role]} className="!text-[18px]" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="flex items-center gap-1.5 font-semibold text-on-surface">
                            {tx(`roles.${r.role}`, r.role)} {r.role === 'OWNER_ADMIN' && <Icon name="lock" className="!text-[14px] text-[#7a5600] dark:text-gold" />}
                          </p>
                          <p className="truncate text-[12px] text-on-surface-variant">{tx(`rbac.about_${r.role}`, '')}</p>
                        </div>
                        <span className="shrink-0 text-right">
                          <b className="block text-[14px] text-on-surface">{r.role === 'CUSTOMER' ? '—' : r.people}</b>
                          <span className="text-[10.5px] font-bold uppercase text-on-surface-variant">{r.role === 'CUSTOMER' ? t('rbac.portal') : t('rbac.people')}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </Panel>
              <Panel title={t('rbac.safeguards')} icon="verified_user">
                <ul className="space-y-3">
                  {m.safeguards.map((s) => (
                    <li key={s} className="flex items-start gap-2.5 text-[13px] text-on-surface">
                      <Icon name="check_circle" className="mt-0.5 !text-[16px] text-success" /> {tx(`rbac.${s}`, s)}
                    </li>
                  ))}
                </ul>
              </Panel>
            </div>

            <div className="space-y-4">
              {selected && (
                <section className="owner-panel rise-in p-5">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="flex items-start gap-4">
                      <span className="owner-icon-tile h-14 w-14">
                        <Icon name={ROLE_ICON[selected.role]} className="!text-[26px]" />
                      </span>
                      <div>
                        <h2 className="font-display text-[24px] font-bold text-on-surface">{tx(`roles.${selected.role}`, selected.role)}</h2>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          <Pill tone="blue">{t('rbac.grantedN', { n: selected.permissions.length })}</Pill>
                          {selected.role !== 'CUSTOMER' && <Pill tone="grey">{t('rbac.peopleN', { n: selected.people, active: selected.active })}</Pill>}
                        </div>
                        <p className="mt-2 max-w-[560px] text-[14px] text-on-surface-variant">{tx(`rbac.desc_${selected.role}`, '')}</p>
                      </div>
                    </div>
                    <button type="button" onClick={() => setCompare(!compare)} aria-pressed={compare} className={`owner-period ${compare ? 'is-on' : ''} !h-11 shrink-0 border border-border/70`}>
                      <Icon name="compare_arrows" className="!text-[16px]" /> {t('rbac.compare')}
                    </button>
                  </div>
                </section>
              )}

              <Panel bodyClass="p-0">
                <div className="flex flex-col gap-2 border-b border-border/70 p-4 lg:flex-row lg:items-center">
                  <SearchBox value={term} onChange={setTerm} placeholder={t('rbac.search')} className="lg:max-w-sm lg:flex-1" />
                  <div className="flex gap-1">
                    {(['all', 'granted', 'protected'] as const).map((v) => (
                      <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v} className={`owner-period ${view === v ? 'is-on' : ''}`}>
                        {t(v === 'all' ? 'rbac.vAll' : v === 'granted' ? 'rbac.vGranted' : 'rbac.vProtected')}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="owner-scroll overflow-x-auto">
                  <table className="owner-table min-w-[720px]">
                    <thead>
                      <tr>
                        <th>{t('rbac.colPermission')}</th>
                        {(compare ? m.roles : m.roles.filter((r) => r.role === role)).map((r) => (
                          <th key={r.role} className="text-center">
                            {compare ? <span title={tx(`roles.${r.role}`, r.role)}><Icon name={ROLE_ICON[r.role]} className="!text-[18px]" /></span> : t('rbac.access')}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    {groups.map((g) => (
                      <tbody key={g.key}>
                        <tr className="bg-surface-container-low/80 dark:bg-white/[0.03]">
                          <td colSpan={(compare ? m.roles.length : 1) + 1} className="!py-2.5">
                            <span className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.08em] text-brand-blue">
                              <Icon name="expand_more" className="!text-[16px]" /> {tx(`rbac.group_${g.key}`, g.key)}
                              <span className="rounded-full bg-brand-blue/10 px-2 py-0.5 text-[10.5px]">{g.permissions.length}</span>
                            </span>
                          </td>
                        </tr>
                        {g.permissions.map((p) => {
                          const isProtected = m.protectedPermissions.includes(p);
                          return (
                            <tr key={p} className={isProtected ? 'bg-[#fffaf0] dark:bg-gold/[0.04]' : ''}>
                              <td>
                                <p className="flex items-center gap-1.5 font-semibold text-on-surface">
                                  {tx(`perm.${p}`, p)} {isProtected && <Icon name="lock" className="!text-[14px] text-[#7a5600] dark:text-gold" />}
                                </p>
                                <p className="font-mono text-[11.5px] text-on-surface-variant">{p}</p>
                              </td>
                              {(compare ? m.roles : m.roles.filter((r) => r.role === role)).map((r) => {
                                const yes = r.permissions.includes(p);
                                return (
                                  <td key={r.role} className="text-center">
                                    <span className={`owner-check ${yes ? (isProtected ? 'is-protected' : 'is-yes') : 'is-no'}`} title={yes ? t('rbac.granted') : t('rbac.notGranted')}>
                                      <Icon name={yes ? (isProtected ? 'lock' : 'done') : 'remove'} className="!text-[15px]" />
                                    </span>
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                      </tbody>
                    ))}
                  </table>
                </div>
                {groups.length === 0 && <p className="py-10 text-center text-on-surface-variant">{t('rbac.none')}</p>}
              </Panel>
              <p className="flex items-start gap-2 rounded-2xl bg-brand-blue/6 px-4 py-3 text-[13px] text-on-surface-variant dark:bg-white/[0.04]">
                <Icon name="shield" className="mt-0.5 !text-[17px] text-brand-blue" /> {t('rbac.policy')}
              </p>
            </div>
          </div>
        )}
      </DataState>
    </OwnerPage>
  );
}
