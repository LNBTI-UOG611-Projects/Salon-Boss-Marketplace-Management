'use client';

import { formatLkr, ORDER_GROUP_STATUSES, type AttachmentInput, type ThreadDto, type ThreadListDto } from '@bossone/shared';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '@/i18n/provider';
import { apiFetch } from '@/lib/api';
import { SUPPORT, telHref } from '@/lib/support';
import { STATUS_KEY } from '../orders/order-bits';
import { useDebounced } from '../pager';
import { useShop } from '../shop-context';
import { ChatEmpty, Composer, ListFilters, MessageList, ThreadListItem, useThread, useThreadList } from '../support/chat';
import { Icon } from '../ui';

type Filter = 'all' | 'unread' | 'active';

/**
 * Order Chats (design H08): every conversation about the salon's orders, with the order summary
 * pinned above the messages. `?order=<id>` opens (or starts) the chat for that order.
 */
export function OrderChatsView({ initial }: { initial?: { list: ThreadListDto; thread: ThreadDto | null } } = {}) {
  const { t } = useT();
  const { toast } = useShop();
  const pathname = usePathname();
  const params = useSearchParams();
  const [selected, setSelected] = useState<string | null>(params.get('t') ?? initial?.thread?.id ?? null);
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim(), 350);
  const [opening, setOpening] = useState(false);
  const chatMain = useRef<HTMLDivElement>(null);
  const conversationsTitle = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('customer-chat-mode', Boolean(selected));
    return () => document.documentElement.classList.remove('customer-chat-mode');
  }, [selected]);

  const query = useMemo(() => {
    const p = new URLSearchParams({ kind: 'ORDER' });
    if (q) p.set('q', q);
    return p.toString();
  }, [q]);
  const list = useThreadList('/support/threads', query, initial?.list ?? null);
  const { setData: setList } = list;
  const markSeen = useCallback(
    (id: string) => setList((d) => (d ? { ...d, items: d.items.map((x) => (x.id === id ? { ...x, unread: 0 } : x)) } : d)),
    [setList],
  );
  const chat = useThread('/support/threads', selected, markSeen, initial?.thread ?? null);

  const select = useCallback(
    (id: string | null) => {
      setSelected(id);
      window.requestAnimationFrame(() => {
        if (id && window.matchMedia('(max-width: 1023px)').matches) chatMain.current?.focus({ preventScroll: true });
        if (!id) conversationsTitle.current?.focus({ preventScroll: true });
      });
      const p = new URLSearchParams(window.location.search);
      p.delete('order');
      if (id) p.set('t', id);
      else p.delete('t');
      window.history.replaceState(null, '', p.toString() ? `${pathname}?${p}` : pathname);
    },
    [pathname],
  );

  // Coming from an order: open its chat (the API starts one if needed).
  const orderId = params.get('order');
  useEffect(() => {
    if (!orderId) return;
    setOpening(true);
    apiFetch<ThreadDto>(`/orders/${orderId}/chat`, { method: 'POST' })
      .then((th) => {
        select(th.id);
        void list.reload();
      })
      .catch((e: Error) => toast(e.message, 'error'))
      .finally(() => setOpening(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId]);

  // On a wide screen, open the newest conversation by default.
  useEffect(() => {
    if (!selected && !orderId && list.data?.items.length && window.matchMedia('(min-width: 1024px)').matches) select(list.data.items[0].id);
  }, [list.data, selected, orderId, select]);

  const items = (list.data?.items ?? []).filter(
    (x) => filter === 'all' || (filter === 'unread' ? x.unread > 0 : !!x.order && ORDER_GROUP_STATUSES.active.includes(x.order.status)),
  );
  const totalUnread = (list.data?.items ?? []).reduce((n, x) => n + x.unread, 0);
  const counts = list.data?.counts;

  async function send(body: string, attachment?: AttachmentInput) {
    if (!chat.thread) return false;
    try {
      const updated = await apiFetch<ThreadDto>(`/support/threads/${chat.thread.id}/messages`, { method: 'POST', body: JSON.stringify({ body, attachment }) });
      chat.setThread(updated);
      void list.reload();
      return true;
    } catch (e) {
      toast((e as Error).message, 'error');
      return false;
    }
  }

  return (
    <div className="customer-chat-page mx-auto max-w-[1280px] px-4 pb-12 pt-6 md:px-6 md:pt-10">
      <header className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="page-title">{t('support.orderChatsTitle')}</h1>
            {totalUnread > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-blue-soft px-3 py-1 text-[13px] font-semibold text-brand-blue">
                <span className="h-2 w-2 rounded-full bg-brand-blue pulse-dot" /> {t('support.unreadCount', { count: totalUnread })}
              </span>
            )}
          </div>
          <p className="mt-2 text-[16px] text-on-surface-variant">{t('support.orderChatsSubtitle')}</p>
        </div>
        <Link href="/help-desk" className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-brand-blue hover:underline">
          {t('support.needGeneral')} <Icon name="arrow_forward" className="!text-[16px]" />
        </Link>
      </header>

      <section className="chat-shell mt-6 grid h-[clamp(520px,calc(100dvh-230px),820px)] grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] overflow-hidden rounded-3xl lg:grid-cols-[340px_minmax(0,1fr)]">
        {/* Conversations */}
        <div className={`chat-side flex min-h-0 flex-col ${selected ? 'hidden lg:flex' : 'flex'}`}>
          <div className="flex items-center justify-between px-4 pb-3 pt-5">
            <h2 ref={conversationsTitle} tabIndex={-1} className="font-display text-[20px] font-bold tracking-[-0.02em] text-on-surface">{t('support.yourConversations')}</h2>
            <span className="rounded-full bg-surface-container px-2.5 py-0.5 text-[12px] font-semibold text-on-surface-variant">{t('support.threads', { count: counts?.all ?? 0 })}</span>
          </div>
          <ListFilters
            search={search}
            onSearch={setSearch}
            placeholder={t('support.searchOrders')}
            value={filter}
            onChange={setFilter}
            filters={[
              { value: 'all', label: t('support.filterAll'), count: counts?.all ?? 0 },
              { value: 'unread', label: t('support.filterUnread'), count: counts?.unread ?? 0 },
              { value: 'active', label: t('support.filterInTransit'), count: counts?.active ?? 0 },
            ]}
          />
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-3 pb-3">
            {!list.data && !list.error && [0, 1, 2].map((i) => <div key={i} className="skeleton h-28 rounded-2xl" />)}
            {list.error && !list.data && <p className="px-2 py-6 text-center text-body-md text-error">{list.error}</p>}
            {list.data && items.length === 0 && (
              <p className="px-3 py-8 text-center text-[14px] text-on-surface-variant">{list.data.items.length === 0 ? t('support.noOrderChats') : t('support.noneInFilter')}</p>
            )}
            {items.map((x) => (
              <ThreadListItem key={x.id} thread={x} active={x.id === selected} onSelect={() => select(x.id)} />
            ))}
          </div>
          {SUPPORT.hours && (
            <p className="flex items-center justify-between border-t border-border/60 px-4 py-3 text-[12.5px] font-semibold text-on-surface-variant">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-success" /> {t('support.hours', { hours: SUPPORT.hours })}
              </span>
            </p>
          )}
        </div>

        {/* Conversation */}
        <div ref={chatMain} tabIndex={selected ? -1 : undefined} className={`chat-main flex min-h-0 flex-col ${selected ? 'flex' : 'hidden lg:flex'}`}>
          {opening || (selected && !chat.thread && !chat.error) ? (
            <div className="flex flex-1 items-center justify-center">
              <Icon name="progress_activity" className="!text-[28px] animate-spin text-brand-blue" />
            </div>
          ) : chat.error && !chat.thread ? (
            <ChatEmpty icon="cloud_off" title={chat.error} text={t('support.tryAgainText')}>
              <button onClick={() => void chat.reload()} className="btn-press mt-4 h-11 rounded-xl bg-brand-blue px-5 text-label-lg text-on-brand-blue">
                {t('common.retry')}
              </button>
            </ChatEmpty>
          ) : chat.thread ? (
            <>
              <OrderChatHeader thread={chat.thread} onBack={() => select(null)} />
              <MessageList thread={chat.thread} />
              <Composer placeholder={t('support.typeMessage')} onSend={send} />
              <p className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 px-5 py-2.5 text-[12px] text-on-surface-variant">
                <span className="inline-flex items-center gap-1">
                  <Icon name="history" className="!text-[14px]" /> {t('support.keptWithOrder')}
                </span>
                {SUPPORT.phone && (
                  <span>
                    {t('support.urgent')}{' '}
                    <a href={telHref(SUPPORT.phone)} className="font-semibold text-brand-blue">
                      {SUPPORT.phone}
                    </a>
                  </span>
                )}
              </p>
            </>
          ) : (
            <ChatEmpty icon="forum" title={t('support.pickOrderChat')} text={t('support.pickOrderChatText')}>
              <Link href="/orders" className="btn-press mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-brand-blue px-5 text-label-lg text-on-brand-blue">
                <Icon name="receipt_long" className="!text-[18px]" /> {t('nav.myOrders')}
              </Link>
            </ChatEmpty>
          )}
        </div>
      </section>

      <section className="surface-card mt-6 flex flex-col gap-4 rounded-3xl p-5 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-blue-soft text-brand-blue">
            <Icon name="help" />
          </span>
          <div>
            <p className="text-title-md text-on-surface">{t('support.generalTitle')}</p>
            <p className="text-body-md text-on-surface-variant">{t('support.generalText')}</p>
          </div>
        </div>
        <Link href="/help-desk" className="ghost-btn inline-flex h-11 shrink-0 items-center gap-2 rounded-xl px-4 text-label-lg">
          {t('support.goHelpCentre')} <Icon name="open_in_new" className="!text-[17px]" />
        </Link>
      </section>
    </div>
  );
}

function OrderChatHeader({ thread, onBack }: { thread: ThreadDto; onBack: () => void }) {
  const { t } = useT();
  const o = thread.order;
  return (
    <div className="border-b border-border/60">
      <div className="flex flex-wrap items-center gap-3 px-4 py-3.5 md:px-5">
        <button onClick={onBack} className="hdr-btn flex h-10 w-10 items-center justify-center rounded-xl lg:hidden" aria-label={t('support.backToList')}>
          <Icon name="arrow_back" />
        </button>
        <span className="relative hidden h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-blue text-on-brand-blue sm:flex">
          <Icon name="local_shipping" />
          <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-gold text-[#3d2c00] ring-2 ring-surface-container-lowest">
            <Icon name="check" className="!text-[12px]" />
          </span>
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-[20px] font-bold tracking-[-0.02em] text-on-surface">{t('support.orderNo', { number: thread.number })}</h2>
          <p className="truncate text-[13px] text-on-surface-variant">
            {[o?.deliverTo.split(',')[0], o ? t(STATUS_KEY[o.status]) : null, thread.assignedTo ? t('support.handledBy', { name: thread.assignedTo }) : t('support.teamWillReply')]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          {SUPPORT.phone && (
            <a href={telHref(SUPPORT.phone)} className="ghost-btn hidden h-10 items-center gap-1.5 rounded-xl px-3 text-[13.5px] font-semibold sm:inline-flex">
              <Icon name="call" className="!text-[17px]" /> {SUPPORT.phone}
            </a>
          )}
          {o && (
            <Link href={`/orders/${o.id}`} className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-brand-blue-soft px-3 text-[13.5px] font-semibold text-brand-blue hover:brightness-95">
              {t('support.viewOrder')} <Icon name="open_in_new" className="!text-[16px]" />
            </Link>
          )}
        </div>
      </div>
      {o && (
        <p className="order-strip flex items-center gap-x-3 overflow-hidden whitespace-nowrap px-5 py-2.5 text-[13px] text-on-surface">
          <span className="inline-flex shrink-0 items-center gap-1 font-bold text-brand-blue">
            <Icon name="receipt_long" className="!text-[15px]" /> #{o.number}
          </span>
          <span className="shrink-0">{t('support.orderLine', { products: o.itemCount, units: o.unitCount })}</span>
          <span className="shrink-0 font-semibold">
            {formatLkr(o.total)} · {t(`orders.payment.${o.paymentStatus}` as const)}
          </span>
          <span className="hidden min-w-0 truncate text-on-surface-variant md:inline" title={o.productNames.join(', ')}>
            {o.productNames.join(', ')}
          </span>
        </p>
      )}
    </div>
  );
}
