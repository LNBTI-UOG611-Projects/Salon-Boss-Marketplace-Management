'use client';
import {
  formatLkr,
  LOYALTY_BENEFIT_CODES,
  LOYALTY_BENEFIT_ICONS,
  type LoyaltyCode,
  type LoyaltyDto,
  type OrderHistoryDto,
} from '@bossone/shared';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useT } from '@/i18n/provider';
import type { TKey } from '@/i18n/translate';
import { apiFetch } from '@/lib/api';
import { Breadcrumbs } from '../account/shopping-bits';
import { PageSkeleton } from '../customer-gate';
import { formatDateTime } from '../orders/order-bits';
import { Icon } from '../ui';
import { LoadFailed } from './orders-view';

const pts = (n: number, locale: string) => n.toLocaleString(locale === 'si' ? 'si-LK' : 'en-LK');

/**
 * My Loyalty & Rewards (production brief H18). Six agreed levels reached by POINTS. The earning rule,
 * level points and benefits come from the business settings on the server: until they are set the
 * page says "Not configured" instead of inventing numbers. Points are earned only when an order is
 * delivered and paid; a level discount (if configured) applies to new orders only.
 */
export function LoyaltyView({ initial = null }: { initial?: LoyaltyDto | null } = {}) {
  const { t, locale } = useT();
  const [data, setData] = useState<LoyaltyDto | null>(initial);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [picked, setPicked] = useState<LoyaltyCode | null>(null);
  const [bar, setBar] = useState(0);
  const [qualifyingOrders, setQualifyingOrders] = useState<OrderHistoryDto['items']>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersError, setOrdersError] = useState(false);

  useEffect(() => {
    if (initial && reload === 0) return;
    apiFetch<LoyaltyDto>('/account/loyalty')
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch((e: Error) => setError(e.message));
  }, [reload, initial]);

  const loadQualifyingOrders = useCallback(async () => {
    setOrdersLoading(true);
    setOrdersError(false);
    try {
      const history = await apiFetch<OrderHistoryDto>('/orders/history?group=completed&paymentStatus=PAID&pageSize=10');
      setQualifyingOrders(
        history.items.filter((order) => order.status === 'DELIVERED' && order.paymentStatus === 'PAID'),
      );
    } catch {
      setOrdersError(true);
    } finally {
      setOrdersLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadQualifyingOrders();
  }, [loadQualifyingOrders, reload]);

  useEffect(() => {
    if (!data) return;
    const id = window.setTimeout(() => setBar(data.progress), 250);
    return () => window.clearTimeout(id);
  }, [data]);

  if (!data) {
    if (error) return <LoadFailed message={error} onRetry={() => setReload((n) => n + 1)} />;
    return <PageSkeleton rows={4} />;
  }

  const name = (code: LoyaltyCode) => t(`loyalty.levels.${code}.name` as TKey);
  const notSet = t('loyalty.notConfigured');
  const current = data.level ? data.levels.findIndex((l) => l.code === data.level) : -1;
  const level = current >= 0 ? data.levels[current] : null;
  const next = data.next ? data.levels.find((l) => l.code === data.next) ?? null : null;
  const shown = picked ? data.levels.findIndex((l) => l.code === picked) : Math.max(0, current);
  const benefitLevel = (code: string) => data.levels.findIndex((l) => l.benefits.includes(code as never));

  return (
    <div className="pb-14">
      <Breadcrumbs current={t('loyalty.title')} />
      <header className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="page-title">{t('loyalty.title')}</h1>
          <p className="mt-2 text-[15.5px] text-on-surface-variant">{t('loyalty.subtitle')}</p>
        </div>
        <span className="chip-in inline-flex items-center gap-1.5 self-start rounded-full bg-brand-blue-soft px-3 py-1.5 text-[12.5px] font-semibold text-brand-blue lg:self-auto">
          <span className="h-2 w-2 rounded-full bg-gold" /> {t('loyalty.memberSince', { date: new Date(data.memberSince).toLocaleDateString(locale === 'si' ? 'si-LK' : 'en-LK', { month: 'short', year: 'numeric' }) })}
        </span>
      </header>

      {/* Current level / points */}
      <section className="loyalty-hero rise-in relative mt-6 overflow-hidden rounded-[28px] p-6 md:p-8">
        <span className="loyalty-orb" aria-hidden="true" />
        <div className="relative grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-center">
          <div className="flex items-center gap-5">
            <span className="level-medal relative flex h-24 w-24 shrink-0 items-center justify-center rounded-full">
              <Icon name={level?.icon ?? 'hourglass_empty'} className="!text-[40px] text-gold" />
              {level && <span className="absolute -bottom-2 rounded-full bg-gold px-2.5 py-0.5 text-[11px] font-extrabold text-navy">{t('loyalty.lvl', { n: current + 1 })}</span>}
            </span>
            <div className="min-w-0">
              <p className="text-[11.5px] font-bold uppercase tracking-[0.12em] text-gold">{t('loyalty.currentLevel')}</p>
              <p className="mt-1 font-display text-[28px] font-bold uppercase leading-tight tracking-[0.01em] text-white md:text-[32px]">{level ? name(level.code) : notSet}</p>
              <p className="mt-1 text-[14px] italic text-white/80">{level ? `“${t(`loyalty.levels.${level.code}.tagline` as TKey)}”` : t('loyalty.notConfiguredText')}</p>
            </div>
          </div>
          <div className="glass-panel rounded-2xl p-5">
            <p className="text-[12px] font-bold uppercase tracking-[0.08em] text-white/80">{t('loyalty.pointsBalance')}</p>
            <p className="mt-1 text-white">
              <span className="font-display text-[34px] font-bold text-gold tabular">{pts(data.points, locale)}</span>
              <span className="text-[14px] text-white/70"> {t('loyalty.pointsUnit')}</span>
            </p>
            {data.configured && next ? (
              <>
                <div className="mt-2 flex items-center justify-between gap-3 text-[13px] text-white">
                  <span className="flex items-center gap-1.5"><Icon name={next.icon} className="!text-[17px] text-gold" /> {t('loyalty.nextLevel', { name: name(next.code) })}</span>
                  <span className="font-bold text-gold">{t('loyalty.completed', { pct: data.progress })}</span>
                </div>
                <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={data.progress} aria-label={t('loyalty.progressLabel')}>
                  <div className="loyalty-bar h-full rounded-full" style={{ width: `${bar}%` }} />
                </div>
                <p className="mt-3 text-[14px] text-white/85">
                  <strong className="text-gold">{t('loyalty.pointsNeeded', { points: pts(data.remaining ?? 0, locale) })}</strong> {t('loyalty.toReach', { name: name(next.code) })}
                </p>
              </>
            ) : data.configured ? (
              <p className="mt-2 flex items-center gap-2 text-[15px] font-semibold text-white">
                <Icon name="check_circle" className="text-gold" /> {t('loyalty.topLevel')}
              </p>
            ) : (
              <p className="mt-2 flex items-start gap-2 text-[14px] text-white/85">
                <Icon name="info" className="!text-[18px] text-gold" /> {t('loyalty.notConfiguredHelp')}
              </p>
            )}
            {data.discountPercent && (
              <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-gold px-3 py-1 text-[12.5px] font-bold text-navy">
                <Icon name="sell" className="!text-[15px]" /> {t('loyalty.discountNow', { pct: data.discountPercent })}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* How points work */}
      <section className="surface-card rise-in mt-6 grid gap-3 rounded-3xl p-5 md:grid-cols-3 md:p-6" aria-label={t('loyalty.howTitle')}>
        <HowBox icon="paid" title={t('loyalty.earnTitle')} text={data.pointsPerLkr ? t('loyalty.earnRule', { points: pts(Math.round(data.pointsPerLkr * 1000 * 100) / 100, locale) }) : notSet} />
        <HowBox icon="local_shipping" title={t('loyalty.whenTitle')} text={t('loyalty.whenText')} />
        <HowBox icon="sell" title={t('loyalty.useTitle')} text={t('loyalty.useText')} />
      </section>

      {/* Levels */}
      <section className="mt-8" aria-labelledby="loyalty-levels">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <h2 id="loyalty-levels" className="font-display text-[22px] font-bold text-on-surface">
            {t('loyalty.levelsTitle')} <span className="text-[13px] font-medium text-on-surface-variant">({t('loyalty.milestones', { count: data.levels.length })})</span>
          </h2>
          <p className="text-[13px] text-on-surface-variant">{t('loyalty.levelsHint')}</p>
        </div>
        <ol className="no-scrollbar mt-4 grid auto-cols-[minmax(150px,1fr)] grid-flow-col gap-3 overflow-x-auto pb-1 lg:grid-flow-row lg:grid-cols-6">
          {data.levels.map((l, i) => {
            const state = !data.configured ? 'locked' : i < current ? 'done' : i === current ? 'current' : i === current + 1 ? 'next' : 'locked';
            return (
              <li key={l.code}>
                <button
                  type="button"
                  onClick={() => setPicked(picked === l.code ? null : l.code)}
                  aria-pressed={shown === i}
                  className={`level-card rise-in flex h-full w-full flex-col items-center rounded-2xl p-4 text-center is-${state} ${shown === i ? 'is-picked' : ''}`}
                  style={{ animationDelay: `${i * 60}ms` }}
                >
                  <span className="flex w-full items-center justify-between text-[10.5px] font-bold uppercase tracking-[0.08em] text-on-surface-variant">
                    {t('loyalty.levelN', { n: i + 1 })}
                    {state === 'done' && <span className="inline-flex items-center gap-0.5 rounded-full bg-brand-blue-soft px-1.5 py-0.5 text-brand-blue"><Icon name="check" className="!text-[12px]" />{t('loyalty.achieved')}</span>}
                    {state === 'current' && <span className="rounded-full bg-gold px-1.5 py-0.5 text-navy">{t('loyalty.current')}</span>}
                    {state === 'next' && <span className="rounded-full bg-brand-blue-soft px-1.5 py-0.5 text-brand-blue">{data.progress}%</span>}
                    {state === 'locked' && <Icon name="lock" className="!text-[14px]" />}
                  </span>
                  <span className={`level-ic mt-3 flex h-12 w-12 items-center justify-center rounded-2xl ${state === 'locked' ? 'opacity-50' : ''}`}>
                    <Icon name={l.icon} className="!text-[26px]" />
                  </span>
                  <span className={`mt-2 text-[13.5px] font-extrabold uppercase tracking-[0.03em] ${state === 'current' ? 'text-brand-blue' : 'text-on-surface'}`}>{name(l.code)}</span>
                  <span className="mt-auto pt-2 text-[12px] font-semibold text-on-surface-variant">
                    {l.minPoints === null ? notSet : t('loyalty.fromPoints', { points: pts(l.minPoints, locale) })}
                  </span>
                  {l.discountPercent && <span className="mt-1 rounded-full bg-gold/25 px-2 py-0.5 text-[11.5px] font-bold text-[#7a5200] dark:text-gold">{t('loyalty.discountShort', { pct: l.discountPercent })}</span>}
                </button>
              </li>
            );
          })}
        </ol>
        <p className="mt-3 rounded-2xl bg-surface-container px-4 py-3 text-[13.5px] text-on-surface" aria-live="polite">
          <strong>{name(data.levels[shown].code)}:</strong>{' '}
          {!data.configured || data.levels[shown].minPoints === null
            ? t('loyalty.levelNotSet')
            : shown <= current
              ? t('loyalty.levelReachedNote')
              : t('loyalty.levelNeedPoints', { points: pts(Math.max(0, (data.levels[shown].minPoints as number) - data.points), locale) })}
        </p>
      </section>

      {/* Benefits */}
      <section className="mt-8" aria-labelledby="loyalty-benefits">
        <h2 id="loyalty-benefits" className="font-display text-[22px] font-bold text-on-surface">{t('loyalty.benefitsTitle')}</h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {LOYALTY_BENEFIT_CODES.map((code, i) => {
            const at = benefitLevel(code);
            const active = data.configured && at >= 0 && at <= current;
            return (
              <li key={code} className={`benefit-card surface-card rise-in flex gap-3 rounded-2xl p-4 ${active ? '' : 'is-locked'}`} style={{ animationDelay: `${i * 60}ms` }}>
                <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${active ? 'gold-chip' : 'bg-surface-container text-on-surface-variant'}`}>
                  <Icon name={LOYALTY_BENEFIT_ICONS[code]} />
                </span>
                <span className="min-w-0">
                  <span className="block text-[15px] font-bold leading-snug text-on-surface">{t(`loyalty.benefits.${code}.title` as TKey)}</span>
                  <span className="mt-1 block text-[13px] leading-5 text-on-surface-variant">{t(`loyalty.benefits.${code}.text` as TKey)}</span>
                  <span className={`mt-1.5 inline-flex items-center gap-1 text-[12px] font-semibold ${active ? 'text-brand-blue' : 'text-on-surface-variant'}`}>
                    {at < 0 ? (
                      <><Icon name="schedule" className="!text-[13px]" /> {notSet}</>
                    ) : active ? (
                      <><span className="h-1.5 w-1.5 rounded-full bg-gold" /> {t('loyalty.activeFrom', { name: name(data.levels[at].code) })}</>
                    ) : (
                      <><Icon name="lock" className="!text-[13px]" /> {t('loyalty.unlocksAtLevel', { name: name(data.levels[at].code) })}</>
                    )}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-[12.5px] text-on-surface-variant">{t('loyalty.benefitsNote')}</p>
      </section>

      {data.configured && (
      <section className="surface-card rise-in mt-6 rounded-3xl p-4 sm:p-5 md:p-6" aria-labelledby="loyalty-purchases">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 id="loyalty-purchases" className="font-display text-[19px] font-bold text-on-surface sm:text-[22px]">
              {t('loyalty.qualifyingPurchases')}
            </h2>
            <p className="text-[13px] text-on-surface-variant">{t('loyalty.qualifying', { count: data.qualifyingOrders })}</p>
          </div>
          <Link href="/orders" className="inline-flex items-center gap-1 text-[14px] font-semibold text-brand-blue hover:underline">
            {t('loyalty.fullLedger')} <Icon name="arrow_forward" className="!text-[17px]" />
          </Link>
        </div>
        {ordersLoading ? (
          <p className="mt-4 rounded-2xl bg-surface-container px-4 py-6 text-center text-[14px] text-on-surface-variant">
            {t('common.loading')}
          </p>
        ) : ordersError ? (
          <div className="mt-4 rounded-2xl bg-error-container px-4 py-5 text-center text-[14px] text-on-error-container">
            <p>{t('loyalty.qualifyingOrdersLoadFailed')}</p>
            <button type="button" onClick={() => void loadQualifyingOrders()} className="mt-2 font-semibold underline">
              {t('common.retry')}
            </button>
          </div>
        ) : qualifyingOrders.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-surface-container px-4 py-6 text-center text-[14px] text-on-surface-variant">
            {t('loyalty.noQualifyingPurchases')}
          </p>
        ) : (
          <ul className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {qualifyingOrders.map((order) => (
              <li key={order.id}>
                <Link href={`/orders/${order.id}`} className="flex h-full items-center gap-3 rounded-2xl bg-surface-container-low p-4 transition-colors hover:bg-surface-container">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-blue-soft text-brand-blue">
                    <Icon name="local_shipping" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-bold text-on-surface">#{order.number}</span>
                    <span className="block text-[12px] text-on-surface-variant">
                      {formatDateTime(order.deliveredAt ?? order.placedAt, locale, false)} · {order.itemCount} {t('loyalty.items')}
                    </span>
                  </span>
                  <span className="shrink-0 text-right text-[13px] font-bold tabular text-on-surface">
                    {formatLkr(order.total)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-[12.5px] text-on-surface-variant">{t('loyalty.qualifyingRule')}</p>
      </section>
      )}

      {/* Activity */}
      <section className="surface-card rise-in mt-6 rounded-3xl p-4 sm:mt-8 sm:p-5 md:p-6" aria-labelledby="loyalty-activity">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 id="loyalty-activity" className="font-display text-[19px] font-bold text-on-surface sm:text-[22px]">{t('loyalty.activityTitle')}</h2>
            <p className="text-[13px] text-on-surface-variant">{t('loyalty.qualifying', { count: data.qualifyingOrders })}</p>
          </div>
          <Link href="/orders" className="inline-flex items-center gap-1 text-[14px] font-semibold text-brand-blue hover:underline">
            {t('loyalty.fullLedger')} <Icon name="arrow_forward" className="!text-[17px]" />
          </Link>
        </div>
        {data.activity.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-surface-container px-4 py-6 text-center text-[14px] text-on-surface-variant">{data.configured ? t('loyalty.noActivity') : t('loyalty.noActivityNotSet')}</p>
        ) : (
          <div className="mt-4 sm:overflow-x-auto">
            <table className="w-full text-left text-[14px] sm:min-w-[560px]">
              <thead>
                <tr className="bg-brand-blue-soft/60 text-[11.5px] font-bold uppercase tracking-[0.08em] text-on-surface-variant">
                  <th scope="col" className="hidden rounded-l-xl px-4 py-3 sm:table-cell">{t('loyalty.colDate')}</th>
                  <th scope="col" className="rounded-l-xl px-3 py-3 sm:rounded-none sm:px-4">{t('loyalty.colActivity')}</th>
                  <th scope="col" className="hidden px-4 py-3 sm:table-cell">{t('loyalty.colOrder')}</th>
                  <th scope="col" className="rounded-r-xl px-3 py-3 text-right sm:px-4">{t('loyalty.colPoints')}</th>
                </tr>
              </thead>
              <tbody>
                {data.activity.map((a) => (
                  <tr key={a.id} className="border-b border-border last:border-0">
                    <td className="hidden whitespace-nowrap px-4 py-3.5 text-on-surface sm:table-cell">{formatDateTime(a.date, locale, false)}</td>
                    <td className="px-3 py-3 font-semibold text-on-surface sm:px-4 sm:py-3.5">
                      {t(`loyalty.kind.${a.kind}` as TKey)}
                      {a.note && <span className="block text-[12.5px] font-normal text-on-surface-variant">{a.note}</span>}
                      {/* Phones: date and order sit under the activity instead of their own columns. */}
                      <span className="mt-0.5 flex flex-wrap gap-x-2 text-[12px] font-normal text-on-surface-variant sm:hidden">
                        {formatDateTime(a.date, locale, false)}
                        {a.orderId && <Link href={`/orders/${a.orderId}`} className="font-semibold text-brand-blue">#{a.orderNumber}</Link>}
                      </span>
                    </td>
                    <td className="hidden px-4 py-3.5 sm:table-cell">
                      {a.orderId ? (
                        <Link href={`/orders/${a.orderId}`} className="font-semibold text-brand-blue hover:underline">#{a.orderNumber}</Link>
                      ) : (
                        <span className="text-on-surface-variant">—</span>
                      )}
                    </td>
                    <td className={`whitespace-nowrap px-3 py-3 text-right font-bold tabular sm:px-4 sm:py-3.5 ${a.points < 0 ? 'text-error' : 'text-[#7a5200] dark:text-gold'}`}>
                      {a.points > 0 ? '+' : ''}
                      {pts(a.points, locale)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="next-cta rise-in mt-6 flex flex-col gap-4 rounded-3xl p-5 sm:flex-row sm:items-center md:p-6">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-navy text-gold dark:bg-gold dark:text-navy"><Icon name="shopping_bag" /></span>
        <div className="min-w-0 flex-1">
          <p className="font-display text-[20px] font-bold text-on-surface">{next ? t('loyalty.ctaTitle') : t('loyalty.ctaTitleAny')}</p>
          <p className="text-[14px] text-on-surface-variant">{next ? t('loyalty.ctaText', { name: name(next.code) }) : t('loyalty.ctaTextAny')}</p>
        </div>
        <Link href="/products" className="btn-press bg-gold inline-flex h-12 items-center gap-2 self-start rounded-xl px-5 text-label-lg text-on-gold sm:self-auto">
          {t('loyalty.ctaButton')} <Icon name="arrow_forward" className="!text-[18px]" />
        </Link>
      </section>
    </div>
  );
}

function HowBox({ icon, title, text }: { icon: string; title: string; text: string }) {
  return (
    <div className="flex gap-3 rounded-2xl bg-surface-container-low p-4">
      <span className="gold-chip flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"><Icon name={icon} className="!text-[20px]" /></span>
      <div className="min-w-0">
        <p className="text-[14.5px] font-bold text-on-surface">{title}</p>
        <p className="text-[13px] leading-5 text-on-surface-variant">{text}</p>
      </div>
    </div>
  );
}
