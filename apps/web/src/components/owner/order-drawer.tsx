'use client';

/**
 * Order detail drawer (read-only): overview, wholesale items with pack/MOQ, payment, delivery
 * inspection and the full timeline. Used wherever the Owner opens an order.
 */
import type { OwnerOrderDetailDto } from '@bossone/shared';
import Link from 'next/link';
import { useState } from 'react';
import { Icon } from '../icons';
import { fmtDateTime, fmtMoney, fmtNumber, useOwnerQuery } from './data';
import { useOwnerT } from './i18n';
import { DataState, KeyValues, Pill, PillTabs, SlideOver, StatusPill } from './ui';

type Tab = 'overview' | 'items' | 'payment' | 'delivery' | 'timeline';

export function OrderDrawer({ orderId, onClose }: { orderId: string | null; onClose: () => void }) {
  const { t } = useOwnerT();
  const q = useOwnerQuery<OwnerOrderDetailDto>(orderId ? `/owner/order-desk/${orderId}` : null);
  const [tab, setTab] = useState<Tab>('overview');
  const o = q.data && q.data.id === orderId ? q.data : null;
  return (
    <SlideOver
      open={!!orderId}
      onClose={() => {
        setTab('overview');
        onClose();
      }}
      wide
      icon="receipt_long"
      title={o?.number ?? t('common.loading')}
      subtitle={o ? `${o.customer.name ?? '—'} · ${o.ship.label}` : undefined}
      badge={o && <StatusPill status={o.status} />}
      footer={
        o && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-on-surface-variant">
            <span className="flex items-center gap-1.5">
              <Icon name="lock" className="!text-[15px]" /> {t('desk.readOnly')}
            </span>
            {o.chatId && (
              <Link href={`/owner/communications?thread=${o.chatId}`} className="owner-btn-soft btn-press inline-flex h-10 items-center gap-2 rounded-xl px-4 text-[13.5px] font-semibold">
                <Icon name="forum" className="!text-[17px]" /> {t('desk.openChat')}
              </Link>
            )}
          </div>
        )
      }
    >
      <DataState query={{ ...q, data: o }} rows={6}>
        {(d) => (
          <div className="space-y-5">
            <PillTabs
              value={tab}
              onChange={setTab}
              label={t('desk.detailTabs')}
              items={[
                { value: 'overview', label: t('desk.tabOverview') },
                { value: 'items', label: t('desk.tabItems'), count: d.items.length },
                { value: 'payment', label: t('desk.tabPayment') },
                { value: 'delivery', label: t('desk.tabDelivery') },
                { value: 'timeline', label: t('desk.tabTimeline') },
              ]}
            />
            {tab === 'overview' && <Overview d={d} />}
            {tab === 'items' && <Items d={d} />}
            {tab === 'payment' && <Payment d={d} />}
            {tab === 'delivery' && <Delivery d={d} />}
            {tab === 'timeline' && <Timeline d={d} />}
          </div>
        )}
      </DataState>
    </SlideOver>
  );
}

function Overview({ d }: { d: OwnerOrderDetailDto }) {
  const { t, locale } = useOwnerT();
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="owner-dept">
          <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-on-surface-variant">{t('desk.units')}</p>
          <p className="mt-1 font-display text-[22px] font-bold text-on-surface">{fmtNumber(d.units, locale)}</p>
          <p className="text-[12px] text-on-surface-variant">{t('desk.lines', { count: d.items.length })}</p>
        </div>
        <div className="owner-dept">
          <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-on-surface-variant">{t('desk.payment')}</p>
          <p className="mt-1 font-display text-[16px] font-bold text-on-surface">{t(d.payment.method === 'ONLINE_CARD' ? 'desk.online' : 'desk.cod')}</p>
          <StatusPill status={d.payment.status === 'PAID' ? 'PAID' : d.payment.status} />
        </div>
        <div className="owner-dept">
          <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-on-surface-variant">{t('desk.total')}</p>
          <p className="mt-1 font-display text-[22px] font-bold text-brand-blue">LKR {fmtMoney(d.money.total, locale)}</p>
          <p className="text-[12px] text-on-surface-variant">{fmtDateTime(d.placedAt, locale)}</p>
        </div>
      </div>
      <KeyValues
        rows={[
          [t('desk.customer'), `${d.customer.name ?? '—'}${d.customer.phone ? ` · ${d.customer.phone}` : ''}`],
          [t('desk.deliverTo'), `${d.ship.label} · ${d.ship.address}`],
          [t('desk.receiver'), `${d.ship.name} · ${d.ship.phone}`],
          [t('desk.picker'), d.people.picker ?? '—'],
          [t('desk.qc'), d.people.qc ?? '—'],
          [t('desk.deliverer'), d.people.deliverer ?? '—'],
        ]}
      />
      <KeyValues
        rows={[
          [t('desk.subtotal'), `LKR ${fmtMoney(d.money.subtotal, locale)}`],
          [d.money.discountLabel ?? t('desk.discount'), `− LKR ${fmtMoney(d.money.discount, locale)}`],
          [t('desk.deliveryFee'), `LKR ${fmtMoney(d.money.deliveryFee, locale)}`],
          [<b key="t">{t('desk.total')}</b>, <b key="v">LKR {fmtMoney(d.money.total, locale)}</b>],
          ...(Number(d.money.credited) > 0 ? ([[t('desk.credited'), `LKR ${fmtMoney(d.money.credited, locale)}`]] as [string, string][]) : []),
        ]}
      />
    </div>
  );
}

function Items({ d }: { d: OwnerOrderDetailDto }) {
  const { t, locale } = useOwnerT();
  return (
    <ul className="space-y-3">
      {d.items.map((i) => (
        <li key={i.id} className="owner-dept">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-semibold text-on-surface">{i.name}</p>
              <p className="text-[12px] text-on-surface-variant">
                {i.sku}
                {i.brand ? ` · ${i.brand}` : ''}
              </p>
            </div>
            <p className="shrink-0 text-right font-display text-[16px] font-bold text-on-surface">LKR {fmtMoney(i.lineTotal, locale)}</p>
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-2 text-[12.5px] sm:grid-cols-4">
            <Fact label={t('desk.unitPrice')} value={`LKR ${fmtMoney(i.unitPrice, locale)}`} />
            <Fact label={t('desk.pack')} value={i.pack ?? (i.unitsPerPack ? t('desk.unitsPerPack', { n: i.unitsPerPack }) : t('desk.singleUnits'))} />
            <Fact label={t('desk.moq')} value={i.moq ? `${i.moq}${i.orderIncrement && i.orderIncrement > 1 ? ` · +${i.orderIncrement}` : ''}` : '—'} />
            <Fact label={t('desk.ordered')} value={fmtNumber(i.quantity, locale)} strong />
          </dl>
          {i.inspection && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              <Pill tone="green">{t('desk.accepted', { n: i.inspection.accepted })}</Pill>
              {i.inspection.damaged > 0 && <Pill tone="red">{t('desk.damaged', { n: i.inspection.damaged })}</Pill>}
              {i.inspection.missing > 0 && <Pill tone="gold">{t('desk.missing', { n: i.inspection.missing })}</Pill>}
              {i.inspection.incorrect + i.inspection.rejected > 0 && <Pill tone="violet">{t('desk.rejected', { n: i.inspection.incorrect + i.inspection.rejected })}</Pill>}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

function Fact({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="rounded-xl bg-surface-container-lowest/80 px-2.5 py-2 text-center dark:bg-white/[0.04]">
      <dt className="text-[10.5px] font-bold uppercase tracking-[0.06em] text-on-surface-variant">{label}</dt>
      <dd className={`mt-0.5 text-on-surface ${strong ? 'font-bold text-brand-blue' : 'font-semibold'}`}>{value}</dd>
    </div>
  );
}

function Payment({ d }: { d: OwnerOrderDetailDto }) {
  const { t, locale } = useOwnerT();
  const online = d.payment.method === 'ONLINE_CARD';
  return (
    <div className="space-y-4">
      <KeyValues
        rows={[
          [t('desk.method'), t(online ? 'desk.online' : 'desk.cod')],
          [t('desk.paymentStatus'), <StatusPill key="s" status={d.payment.status} />],
          ...(online ? ([[t('desk.reference'), d.payment.reference ?? '—'], [t('desk.paidAt'), fmtDateTime(d.payment.paidAt, locale)]] as [string, string][]) : []),
          ...(!online ? ([[t('desk.codCollected'), `LKR ${fmtMoney(d.money.codCollected, locale)} / ${fmtMoney(d.money.total, locale)}`]] as [string, string][]) : []),
        ]}
      />
      {!online && d.payment.collections.length > 0 && (
        <ul className="space-y-2">
          {d.payment.collections.map((c, i) => (
            <li key={i} className="flex items-center justify-between rounded-xl bg-surface-container-low/70 px-3.5 py-2.5 text-[13.5px] dark:bg-white/[0.03]">
              <span className="text-on-surface-variant">
                {fmtDateTime(c.at, locale)} · {c.by ?? '—'}
              </span>
              <b className="text-on-surface">LKR {fmtMoney(c.amount, locale)}</b>
            </li>
          ))}
        </ul>
      )}
      <p className="flex items-start gap-2 rounded-2xl bg-brand-blue/6 px-4 py-3 text-[13px] text-on-surface-variant dark:bg-white/[0.04]">
        <Icon name="verified_user" className="mt-0.5 !text-[17px] text-brand-blue" />
        {t(online ? 'desk.onlineRule' : 'desk.codRule')}
      </p>
      {d.creditNotes.length > 0 && (
        <div>
          <p className="mb-2 text-[12px] font-bold uppercase tracking-[0.08em] text-on-surface-variant">{t('desk.creditNotes')}</p>
          <ul className="space-y-2">
            {d.creditNotes.map((c) => (
              <li key={c.number} className="flex items-center justify-between rounded-xl bg-surface-container-low/70 px-3.5 py-2.5 text-[13.5px] dark:bg-white/[0.03]">
                <span>
                  <b className="text-on-surface">{c.number}</b> · <span className="text-on-surface-variant">{c.reason}</span>
                </span>
                <b>LKR {fmtMoney(c.amount, locale)}</b>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Delivery({ d }: { d: OwnerOrderDetailDto }) {
  const { t, locale } = useOwnerT();
  return (
    <div className="space-y-4">
      <KeyValues
        rows={[
          [t('desk.deliverer'), d.people.deliverer ?? '—'],
          [t('desk.deliveredAt'), fmtDateTime(d.deliveredAt, locale)],
          [t('desk.inspection'), d.inspection ? <StatusPill key="i" status={d.inspection.status} /> : t('desk.noInspection')],
          ...(d.inspection ? ([[t('desk.evidence'), t('desk.evidenceCount', { n: d.inspection.evidence })]] as [string, string][]) : []),
        ]}
      />
      {d.inspection?.note && <p className="rounded-2xl bg-surface-container-low/70 px-4 py-3 text-[13.5px] italic text-on-surface dark:bg-white/[0.03]">“{d.inspection.note}”</p>}
      {d.cancellations.length > 0 && (
        <div>
          <p className="mb-2 text-[12px] font-bold uppercase tracking-[0.08em] text-on-surface-variant">{t('desk.cancellations')}</p>
          <ul className="space-y-2">
            {d.cancellations.map((c, i) => (
              <li key={i} className="rounded-xl bg-surface-container-low/70 px-3.5 py-2.5 text-[13.5px] dark:bg-white/[0.03]">
                <div className="flex items-center justify-between gap-2">
                  <StatusPill status={c.status} />
                  <span className="text-[12px] text-on-surface-variant">{fmtDateTime(c.createdAt, locale)}</span>
                </div>
                <p className="mt-1 text-on-surface">{c.reason}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Timeline({ d }: { d: OwnerOrderDetailDto }) {
  const { tx, locale } = useOwnerT();
  return (
    <ol className="owner-timeline">
      {d.timeline.map((e, i) => (
        <li key={i}>
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill status={e.status} />
            <span className="text-[12px] text-on-surface-variant">{fmtDateTime(e.at, locale)}</span>
          </div>
          <p className="mt-1 text-[13.5px] text-on-surface">
            {e.actor ?? '—'}
            {e.actorRole && <span className="text-on-surface-variant"> · {tx(`roles.${e.actorRole}`, e.actorRole)}</span>}
          </p>
          {e.note && <p className="text-[13px] text-on-surface-variant">{e.note}</p>}
        </li>
      ))}
    </ol>
  );
}
