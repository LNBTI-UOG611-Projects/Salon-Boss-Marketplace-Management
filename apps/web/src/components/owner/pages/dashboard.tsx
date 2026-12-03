'use client';

import type { OwnerDashboardDto } from '@bossone/shared';
import Link from 'next/link';
import { Icon } from '../../icons';
import { useShop } from '../../shop-context';
import { fmtDate, fmtDateTime, fmtMoney, fmtNumber, useOwnerQuery } from '../data';
import { useOwnerT, type OwnerKey } from '../i18n';
import { SalesChart, StatusRing } from '../charts';
import { DataState, Panel, Pill, ProgressBar, StatCard, StatusPill } from '../ui';

const ROUTINE: { key: OwnerKey; href: string; icon: string }[] = [
  { key: 'dashboard.routine1', href: '/owner', icon: 'dashboard' },
  { key: 'dashboard.routine2', href: '/owner/decisions', icon: 'fact_check' },
  { key: 'dashboard.routine3', href: '/owner/inventory', icon: 'warehouse' },
  { key: 'dashboard.routine4', href: '/owner/operations', icon: 'payments' },
  { key: 'dashboard.routine5', href: '/owner#departments', icon: 'badge' },
  { key: 'dashboard.routine6', href: '/owner/risks', icon: 'shield' },
  { key: 'dashboard.routine7', href: '/owner/goals', icon: 'flag' },
  { key: 'dashboard.routine8', href: '/owner/audit', icon: 'history' },
];

const DEPT_ICON: Record<string, string> = {
  STOCK_MANAGER: 'warehouse',
  QUALITY_CONTROLLER: 'fact_check',
  DELIVERER: 'local_shipping',
  ACCOUNTANT: 'account_balance',
  SERVICE_MANAGER: 'support_agent',
};

/** The Owner's dashboard (section 2.1): a compact view of the whole business. */
export function OwnerDashboard() {
  const { t, tx, locale } = useOwnerT();
  const { me } = useShop();
  const q = useOwnerQuery<OwnerDashboardDto>('/owner/dashboard', { refreshMs: 120_000 });
  const d = q.data;
  const hour = new Date().getHours();
  const name = (me && me.fullName?.split(' ')[0]) || '';
  const greeting = hour < 12 ? t('dashboard.morning', { name }) : hour < 17 ? t('dashboard.afternoon', { name }) : t('dashboard.evening', { name });

  return (
    <div className="owner-page space-y-6">
      {/* Greeting band: crisp type, live figures and quick routes */}
      <section className="owner-hero rise-in">
        <div className="owner-hero-grid" aria-hidden />
        <div className="relative grid gap-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="owner-hero-chip">
                <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-[#4ade80]" /> {t('dashboard.eyebrow')}
              </span>
              <span className="owner-hero-chip is-soft">
                <Icon name="calendar_month" className="!text-[14px]" /> {fmtDate(new Date().toISOString(), locale)}
              </span>
            </div>
            <h1 className="owner-hero-title mt-4">{greeting}</h1>
            <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-white/75">{t('dashboard.intro')}</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link href="/owner/decisions" className="owner-btn-gold btn-press inline-flex h-11 items-center gap-2 rounded-xl px-4 text-[14px] font-bold">
                <Icon name="fact_check" className="!text-[18px]" />
                {d ? (d.decisions.total > 0 ? t('dashboard.decisionsWaiting', { count: d.decisions.total }) : t('dashboard.noDecisions')) : t('dashboard.openDecisions')}
              </Link>
              <Link href="/owner/orders" className="owner-hero-link">
                <Icon name="receipt_long" className="!text-[17px]" /> {t('nav.orders')}
              </Link>
              <Link href="/owner/intelligence" className="owner-hero-link">
                <Icon name="insights" className="!text-[17px]" /> {t('nav.intelligence')}
              </Link>
            </div>
          </div>
          <div className="owner-hero-figures">
            <HeroFigure label={t('dashboard.revenue')} value={d ? `LKR ${fmtMoney(d.business.verifiedRevenue, locale)}` : '—'} icon="payments" />
            <HeroFigure label={t('dashboard.processing')} value={d ? fmtNumber(d.business.processing, locale) : '—'} icon="local_shipping" />
            <HeroFigure label={t('dashboard.customers')} value={d ? fmtNumber(d.business.customers, locale) : '—'} icon="storefront" />
          </div>
        </div>
      </section>

      {/* Headline figures */}
      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-3 xl:grid-cols-5">
        <StatCard loading={!d} icon="storefront" tone="blue" label={t('dashboard.customers')} value={fmtNumber(d?.business.customers, locale)} note={d && t('dashboard.customersNote', { salons: fmtNumber(d.business.activeSalons, locale) })} href="/owner/customers" />
        <StatCard loading={!d} icon="local_shipping" tone="violet" label={t('dashboard.processing')} value={fmtNumber(d?.business.processing, locale)} note={d && t('dashboard.processingNote', { orders: fmtNumber(d.business.orders, locale) })} href="/owner/orders" />
        <StatCard loading={!d} icon="payments" tone="green" label={t('dashboard.revenue')} value={d ? fmtMoney(d.business.verifiedRevenue, locale) : ''} unit="LKR" note={t('dashboard.revenueNote')} href="/owner/operations" />
        <StatCard loading={!d} icon="fact_check" tone="gold" label={t('dashboard.decisions')} value={fmtNumber(d?.decisions.total, locale)} note={t('dashboard.decisionsNote')} href="/owner/decisions" />
        <StatCard loading={!d} icon="inventory_2" tone="red" label={t('dashboard.lowStock')} value={fmtNumber(d?.stock.lowStock, locale)} note={d && `${t('dashboard.stockExceptions')}: ${d.stock.openExceptions}`} href="/owner/inventory" />
      </div>

      <DataState query={q} rows={6}>
        {(d) => (
          <>
          <div className="grid gap-6 xl:grid-cols-3">
            <Panel title={t('dashboard.salesTitle')} icon="payments" className="xl:col-span-2">
              <SalesChart points={d.trend} locale={locale} valueLabel={t('dashboard.orderValue')} ordersLabel={t('dashboard.ordersCount')} />
            </Panel>
            <OrderProgress d={d} />
          </div>
          <div className="grid items-start gap-6 xl:grid-cols-3">
            <Watchlist d={d} />
            <Activity d={d} />
          </div>
          <div className="grid gap-6 xl:grid-cols-3">
            <div className="space-y-6 xl:col-span-2">
              <div className="grid gap-6 lg:grid-cols-2">
                <BusinessPanel d={d} />
                <StockPanel d={d} />
              </div>
              <FinancePanel d={d} />
              <Panel title={t('dashboard.departmentsTitle')} icon="badge">
                <div id="departments" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                  {d.departments.map((dep) => (
                    <div key={dep.role} className="owner-dept">
                      <div className="flex items-center gap-2">
                        <span className="owner-icon-tile h-9 w-9">
                          <Icon name={DEPT_ICON[dep.role] ?? 'badge'} className="!text-[17px]" />
                        </span>
                        <p className="text-[13px] font-bold leading-tight text-on-surface">{t(`roles.${dep.role}` as OwnerKey)}</p>
                      </div>
                      <p className="mt-3 font-display text-[26px] font-bold leading-none text-on-surface tabular">{fmtNumber(dep.waiting, locale)}</p>
                      <p className="mt-1 text-[12px] text-on-surface-variant">{tx(`dashboard.wait_${dep.role}`, dep.label)}</p>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        <Pill tone="grey">{t('dashboard.staffCount', { count: dep.staff })}</Pill>
                        {dep.openExceptions > 0 && <Pill tone="gold">{t('dashboard.exceptionsOpen', { count: dep.openExceptions })}</Pill>}
                      </div>
                    </div>
                  ))}
                </div>
              </Panel>
            </div>

            <div className="space-y-6">
              <Panel title={t('dashboard.decisionsTitle')} icon="fact_check">
                <ul className="space-y-2">
                  {(
                    [
                      ['banners', 'decisions.tabBanners', 'image', 'BANNER'],
                      ['articles', 'decisions.tabArticles', 'help', 'ARTICLE'],
                      ['stockCounts', 'decisions.tabCounts', 'inventory_2', 'STOCK_COUNT'],
                      ['exceptions', 'decisions.tabExceptions', 'shield', 'EXCEPTION'],
                    ] as const
                  ).map(([k, label, icon, kind]) => (
                    <li key={k}>
                      <Link href={`/owner/decisions?kind=${kind}`} className="flex items-center gap-3 rounded-2xl px-3 py-2.5 transition hover:bg-brand-blue/5">
                        <span className="owner-icon-tile h-9 w-9">
                          <Icon name={icon} className="!text-[17px]" />
                        </span>
                        <span className="flex-1 text-[14px] font-semibold text-on-surface">{t(label)}</span>
                        <span className={`font-display text-[18px] font-bold tabular ${d.decisions[k] > 0 ? 'text-[#b07d00] dark:text-gold' : 'text-on-surface-variant'}`}>{d.decisions[k]}</span>
                        <Icon name="chevron_right" className="!text-[16px] text-on-surface-variant" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </Panel>
              <Panel title={t('dashboard.goalsTitle')} icon="flag" action={<Link href="/owner/goals" className="text-[13px] font-semibold text-brand-blue">{t('common.viewAll')}</Link>}>
                <div className="grid grid-cols-3 gap-2 text-center">
                  {(
                    [
                      ['dashboard.goalsActive', d.goals.active, 'text-brand-blue'],
                      ['dashboard.goalsCompleted', d.goals.completed, 'text-success'],
                      ['dashboard.goalsOverdue', d.goals.overdue, 'text-error'],
                    ] as const
                  ).map(([label, n, c]) => (
                    <div key={label} className="rounded-2xl bg-surface-container-low/80 p-3 dark:bg-white/[0.04]">
                      <p className={`font-display text-[24px] font-bold tabular ${c}`}>{n}</p>
                      <p className="text-[12px] text-on-surface-variant">{t(label)}</p>
                    </div>
                  ))}
                </div>
              </Panel>
              <Panel title={t('dashboard.routineTitle')} icon="checklist">
                <ol className="space-y-1">
                  {ROUTINE.map((r, i) => (
                    <li key={r.key}>
                      <Link href={r.href} className="group flex items-center gap-3 rounded-xl px-2 py-2 transition hover:bg-brand-blue/5">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-blue/10 text-[12px] font-bold text-brand-blue dark:text-[#9cc2ff]">{i + 1}</span>
                        <span className="flex-1 text-[13.5px] text-on-surface">{t(r.key)}</span>
                        <Icon name={r.icon} className="!text-[16px] text-on-surface-variant transition group-hover:text-brand-blue" />
                      </Link>
                    </li>
                  ))}
                </ol>
              </Panel>
            </div>
          </div>
          </>
        )}
      </DataState>
    </div>
  );
}

const RING: { status: string; color: string }[] = [
  { status: 'PLACED', color: '#f2b705' },
  { status: 'PICKED', color: '#1756a9' },
  { status: 'QC_PASSED', color: '#8b6cf0' },
  { status: 'OUT_FOR_DELIVERY', color: '#2d9cdb' },
  { status: 'DELIVERED', color: '#16a34a' },
];

function OrderProgress({ d }: { d: OwnerDashboardDto }) {
  const { t, tx, locale } = useOwnerT();
  const parts = RING.map((r) => ({ label: tx(`status.${r.status}`), value: d.orderStatus[r.status as keyof typeof d.orderStatus] ?? 0, color: r.color }));
  const total = parts.reduce((n, p) => n + p.value, 0);
  return (
    <Panel title={t('dashboard.progressTitle')} icon="local_shipping">
      <div className="relative flex justify-center">
        <StatusRing parts={parts} total={total} label={t('dashboard.ordersCount')} />
      </div>
      <ul className="mt-4 space-y-1.5">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-2 rounded-xl bg-surface-container-low/80 px-3 py-2 text-[13px] dark:bg-white/[0.04]">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: p.color }} />
            <span className="flex-1 text-on-surface">{p.label}</span>
            <span className="font-bold tabular text-on-surface">{fmtNumber(p.value, locale)}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function Watchlist({ d }: { d: OwnerDashboardDto }) {
  const { t, locale } = useOwnerT();
  return (
    <Panel title={t('dashboard.watchTitle')} icon="inventory_2" className="xl:col-span-2" bodyClass="p-0" action={<Link href="/owner/inventory" className="text-[13px] font-semibold text-brand-blue">{t('common.viewAll')}</Link>}>
      {d.watchlist.length === 0 ? (
        <p className="flex items-center gap-2 px-5 py-8 text-[13.5px] text-on-surface-variant">
          <Icon name="verified" className="!text-[18px] text-success" /> {t('dashboard.watchEmpty')}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="owner-table min-w-[600px]">
            <thead>
              <tr>
                <th>{t('inventory.colProduct')}</th>
                <th className="text-right">{t('inventory.colAvailable')}</th>
                <th className="text-right">{t('inventory.colReserved')}</th>
                <th>{t('inventory.colFlags')}</th>
              </tr>
            </thead>
            <tbody>
              {d.watchlist.map((r) => (
                <tr key={r.variantId}>
                  <td>
                    <p className="font-semibold text-on-surface">{r.productName}</p>
                    <p className="text-[12px] text-on-surface-variant">{[r.brand, r.sku].filter(Boolean).join(' · ')}</p>
                  </td>
                  <td className={`text-right font-bold tabular ${r.available === 0 ? 'text-error' : 'text-[#b07d00] dark:text-gold'}`}>{fmtNumber(r.available, locale)}</td>
                  <td className="text-right tabular text-on-surface-variant">{fmtNumber(r.reserved, locale)}</td>
                  <td>
                    <div className="flex flex-wrap gap-1">
                      {r.flags.map((f) => (
                        <Pill key={f} tone={f === 'LOW_STOCK' ? 'gold' : f === 'NOT_TRACKED' ? 'grey' : 'red'}>
                          {t(`inventory.flag${f}` as OwnerKey)}
                        </Pill>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

function Activity({ d }: { d: OwnerDashboardDto }) {
  const { t, locale } = useOwnerT();
  return (
    <Panel title={t('dashboard.activityTitle')} icon="history">
      {d.activity.length === 0 ? (
        <p className="text-[13.5px] text-on-surface-variant">{t('dashboard.activityEmpty')}</p>
      ) : (
        <ul className="owner-timeline">
          {d.activity.map((a, i) => (
            <li key={`${a.orderId}-${i}`}>
              <Link href={`/owner/orders?order=${a.orderId}`} className="group block">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[13.5px] text-on-surface">
                    <span className="font-semibold text-brand-blue group-hover:underline">{a.orderNumber}</span> · {a.salon}
                  </p>
                  <StatusPill status={a.status} />
                </div>
                <p className="text-[12px] text-on-surface-variant">
                  LKR {fmtMoney(a.total, locale)} · {fmtDateTime(a.at, locale)}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function BusinessPanel({ d }: { d: OwnerDashboardDto }) {
  const { t, locale } = useOwnerT();
  const total = Math.max(1, d.business.orders);
  const rows = [
    ['dashboard.inProgress', d.business.processing, 'blue'],
    ['dashboard.delivered', d.business.delivered, 'green'],
    ['dashboard.cancelled', d.business.cancelled, 'grey'],
  ] as const;
  return (
    <Panel title={t('dashboard.businessTitle')} icon="storefront" action={<Link href="/owner/orders" className="text-[13px] font-semibold text-brand-blue">{t('common.viewAll')}</Link>}>
      <p className="font-display text-[32px] font-bold leading-none text-on-surface tabular">{fmtNumber(d.business.orders, locale)}</p>
      <p className="mt-1 text-[12.5px] text-on-surface-variant">{t('dashboard.ordersTotal')}</p>
      <div className="mt-4 space-y-3">
        {rows.map(([label, n, tone]) => (
          <div key={label}>
            <div className="mb-1 flex justify-between text-[13px]">
              <span className="text-on-surface-variant">{t(label)}</span>
              <span className="font-semibold text-on-surface tabular">{fmtNumber(n, locale)}</span>
            </div>
            <ProgressBar value={n} max={total} tone={tone} label={t(label)} />
          </div>
        ))}
      </div>
    </Panel>
  );
}

function StockPanel({ d }: { d: OwnerDashboardDto }) {
  const { t, locale } = useOwnerT();
  const s = d.stock;
  const total = Math.max(1, s.physical);
  const seg = [
    [s.available, 'bg-brand-blue', 'dashboard.available'],
    [s.reserved, 'bg-[#f2b705]', 'dashboard.reserved'],
    [s.damaged, 'bg-error', 'dashboard.damaged'],
    [s.quarantined, 'bg-[#8b6cf0]', 'dashboard.quarantined'],
  ] as const;
  return (
    <Panel title={t('dashboard.stockTitle')} icon="warehouse" action={<Link href="/owner/inventory" className="text-[13px] font-semibold text-brand-blue">{t('common.viewAll')}</Link>}>
      <div className="flex items-baseline gap-2">
        <p className="font-display text-[32px] font-bold leading-none text-on-surface tabular">{fmtNumber(s.physical, locale)}</p>
        <span className="text-[13px] text-on-surface-variant">{t('dashboard.physical')}</span>
      </div>
      <p className="mt-1 text-[12.5px] text-on-surface-variant">{t('dashboard.stockTracked', { count: s.tracked })}</p>
      <div className="owner-seg mt-4" aria-hidden>
        {seg.map(([n, c, k]) => (
          <span key={k} className={c} style={{ width: `${(n / total) * 100}%` }} />
        ))}
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[12.5px]">
        {seg.map(([n, c, k]) => (
          <li key={k} className="flex items-center gap-2">
            <span className={`h-2 w-2 rounded-full ${c}`} />
            <span className="text-on-surface-variant">{t(k)}</span>
            <span className="ml-auto font-semibold text-on-surface tabular">{fmtNumber(n, locale)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
        <Pill tone={s.lowStock > 0 ? 'gold' : 'green'}>
          {t('dashboard.lowStock')}: {s.lowStock}
        </Pill>
        <Pill tone={s.openExceptions > 0 ? 'red' : 'green'}>
          {t('dashboard.stockExceptions')}: {s.openExceptions}
        </Pill>
      </div>
    </Panel>
  );
}

function FinancePanel({ d }: { d: OwnerDashboardDto }) {
  const { t, locale } = useOwnerT();
  const f = d.finance;
  const tiles = [
    ['dashboard.paidOrders', fmtNumber(f.paidOrders, locale), 'check_circle', 'text-success'],
    ['dashboard.unpaidOrders', fmtNumber(f.unpaidOrders, locale), 'schedule', 'text-[#b07d00] dark:text-gold'],
    ['dashboard.onlineVerified', `LKR ${fmtMoney(f.onlineVerified, locale)}`, 'credit_card', 'text-brand-blue'],
    ['dashboard.codAwaiting', `LKR ${fmtMoney(f.codAwaiting, locale)}`, 'payments', 'text-on-surface'],
  ] as const;
  return (
    <Panel title={t('dashboard.financeTitle')} icon="account_balance" action={<Link href="/owner/operations" className="text-[13px] font-semibold text-brand-blue">{t('common.viewAll')}</Link>}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map(([label, value, icon, c]) => (
          <div key={label} className="rounded-2xl bg-surface-container-low/80 p-4 dark:bg-white/[0.04]">
            <Icon name={icon} className={`!text-[18px] ${c}`} />
            <p className="mt-2 font-display text-[19px] font-bold text-on-surface tabular">{value}</p>
            <p className="text-[12px] text-on-surface-variant">{t(label)}</p>
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2 text-[13px]">
        <span className="text-on-surface-variant">{t('dashboard.lastClosing')}:</span>
        {f.lastClosing ? (
          <>
            <span className="font-semibold text-on-surface">{fmtDate(f.lastClosing.date, locale)}</span>
            <StatusPill status={f.lastClosing.status === 'SUBMITTED' ? 'SUBMITTED' : 'DRAFT'} />
            <Pill tone={f.lastClosing.reviewed ? 'green' : 'grey'}>{f.lastClosing.reviewed ? t('dashboard.reviewed') : t('dashboard.notReviewed')}</Pill>
          </>
        ) : (
          <span className="text-on-surface-variant">{t('dashboard.noClosing')}</span>
        )}
        {f.openExceptions > 0 && (
          <Pill tone="red" className="ml-auto">
            {t('dashboard.financeExceptions')}: {f.openExceptions}
          </Pill>
        )}
      </div>
    </Panel>
  );
}

function HeroFigure({ label, value, icon }: { label: string; value: string; icon: string }) {
  return (
    <div className="owner-hero-figure">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/12 text-[#ffd45c]">
        <Icon name={icon} className="!text-[18px]" />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-white/60">{label}</p>
        <p className="truncate font-display text-[19px] font-bold tracking-[-0.01em] text-white tabular">{value}</p>
      </div>
    </div>
  );
}
