'use client';

import {
  HELP_TOPICS,
  MAX_MESSAGE_LENGTH,
  MAX_SUBJECT_LENGTH,
  type AttachmentInput,
  type HelpTopic,
  type ThreadDto,
  type ThreadListDto,
} from '@bossone/shared';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '@/i18n/provider';
import type { TKey } from '@/i18n/translate';
import { apiFetch } from '@/lib/api';
import { SUPPORT } from '@/lib/support';
import { useDebounced } from '../pager';
import { useShop } from '../shop-context';
import {
  ChatEmpty,
  checkAttachment,
  Composer,
  ListFilters,
  MessageList,
  ThreadListItem,
  ThreadStatusTag,
  uploadAttachment,
  useThread,
  useThreadList,
} from '../support/chat';
import { Portal, useOverlay } from '../overlay';
import { Icon } from '../ui';
import { Breadcrumbs } from './page-states';

type Filter = 'all' | 'unread' | 'open' | 'resolved';

export const TOPIC_KEY: Record<HelpTopic, TKey> = {
  ACCOUNT: 'help.topics.ACCOUNT',
  SHOPPING: 'help.topics.SHOPPING',
  PRODUCTS: 'help.topics.PRODUCTS',
  PAYMENTS: 'help.topics.PAYMENTS',
  WEBSITE: 'help.topics.WEBSITE',
  OTHER: 'help.topics.OTHER',
};

export const TOPIC_ICON: Record<HelpTopic, string> = {
  ACCOUNT: 'person',
  SHOPPING: 'tune',
  PRODUCTS: 'shopping_bag',
  PAYMENTS: 'credit_card',
  WEBSITE: 'devices',
  OTHER: 'chat',
};

/**
 * My Support Requests (design H10): the salon's general requests to the BOSSONE team,
 * one conversation each, plus the "Create a Support Request" panel (`?new=1&topic=PAYMENTS`).
 */
export function SupportRequestsView({ initial }: { initial?: { list: ThreadListDto; thread: ThreadDto | null } } = {}) {
  const { t } = useT();
  const { toast } = useShop();
  const pathname = usePathname();
  const params = useSearchParams();
  const [selected, setSelected] = useState<string | null>(params.get('t') ?? initial?.thread?.id ?? null);
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim(), 350);
  const [creating, setCreating] = useState(params.get('new') === '1');
  const [busy, setBusy] = useState(false);
  const chatMain = useRef<HTMLDivElement>(null);
  const requestsTitle = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('customer-chat-mode', Boolean(selected));
    return () => document.documentElement.classList.remove('customer-chat-mode');
  }, [selected]);

  const query = useMemo(() => {
    const p = new URLSearchParams({ kind: 'SUPPORT' });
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
        if (!id) requestsTitle.current?.focus({ preventScroll: true });
      });
      const p = new URLSearchParams(window.location.search);
      p.delete('new');
      p.delete('topic');
      if (id) p.set('t', id);
      else p.delete('t');
      window.history.replaceState(null, '', p.toString() ? `${pathname}?${p}` : pathname);
    },
    [pathname],
  );

  useEffect(() => {
    if (!selected && list.data?.items.length && window.matchMedia('(min-width: 1024px)').matches) select(list.data.items[0].id);
  }, [list.data, selected, select]);

  const all = list.data?.items ?? [];
  const items = all.filter(
    (x) => filter === 'all' || (filter === 'unread' ? x.unread > 0 : filter === 'open' ? x.status !== 'RESOLVED' : x.status === 'RESOLVED'),
  );
  const counts = list.data?.counts;

  async function send(body: string, attachment?: AttachmentInput) {
    if (!chat.thread) return false;
    try {
      chat.setThread(await apiFetch<ThreadDto>(`/support/threads/${chat.thread.id}/messages`, { method: 'POST', body: JSON.stringify({ body, attachment }) }));
      void list.reload();
      return true;
    } catch (e) {
      toast((e as Error).message, 'error');
      return false;
    }
  }

  async function resolve() {
    if (!chat.thread) return;
    setBusy(true);
    try {
      chat.setThread(await apiFetch<ThreadDto>(`/support/threads/${chat.thread.id}/resolve`, { method: 'POST' }));
      toast(t('support.resolvedToast'), 'success');
      void list.reload();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="customer-chat-page mx-auto max-w-[1280px] px-4 pb-12 pt-6 md:px-6 md:pt-8">
      <Breadcrumbs items={[{ label: t('nav.customerHelp'), href: '/help-desk' }, { label: t('support.requestsTitle') }]} />
      <header className="mt-3 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="page-title">{t('support.requestsTitle')}</h1>
          <p className="mt-2 max-w-[560px] text-[16px] leading-7 text-on-surface-variant">{t('support.requestsSubtitle')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/help-desk" className="ghost-btn inline-flex h-11 items-center gap-2 rounded-xl px-4 text-label-lg">
            <Icon name="arrow_back" className="!text-[18px]" /> {t('support.backToHelp')}
          </Link>
          <button onClick={() => setCreating(true)} className="btn-press inline-flex h-11 items-center gap-2 rounded-xl bg-brand-blue px-5 text-label-lg text-on-brand-blue">
            <Icon name="add" className="!text-[18px]" /> {t('support.newRequest')}
          </button>
        </div>
      </header>

      <section className="chat-shell mt-6 grid h-[clamp(520px,calc(100dvh-230px),820px)] grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] overflow-hidden rounded-3xl lg:grid-cols-[340px_minmax(0,1fr)]">
        <div className={`chat-side flex min-h-0 flex-col ${selected ? 'hidden lg:flex' : 'flex'}`}>
          <div className="flex items-center justify-between px-4 pb-3 pt-5">
            <h2 className="flex items-center gap-2 font-display text-[20px] font-bold tracking-[-0.02em] text-on-surface">
              <span ref={requestsTitle} tabIndex={-1}>{t('support.yourRequests')}</span>
              {(counts?.open ?? 0) > 0 && <span className="rounded-full bg-brand-blue-soft px-2 py-0.5 text-[12px] font-semibold text-brand-blue">{t('support.activeCount', { count: counts?.open ?? 0 })}</span>}
            </h2>
            <button onClick={() => void list.reload()} className="hdr-btn flex h-9 w-9 items-center justify-center rounded-xl text-on-surface-variant" aria-label={t('support.refresh')}>
              <Icon name="refresh" className="!text-[18px]" />
            </button>
          </div>
          <ListFilters
            search={search}
            onSearch={setSearch}
            placeholder={t('support.searchRequests')}
            value={filter}
            onChange={setFilter}
            filters={[
              { value: 'all', label: t('support.filterAll'), count: counts?.all ?? 0 },
              { value: 'unread', label: t('support.filterUnread'), count: counts?.unread ?? 0 },
              { value: 'open', label: t('support.filterOpen'), count: counts?.open ?? 0 },
              { value: 'resolved', label: t('support.filterResolved'), count: counts?.resolved ?? 0 },
            ]}
          />
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-3 pb-3">
            {!list.data && !list.error && [0, 1, 2].map((i) => <div key={i} className="skeleton h-28 rounded-2xl" />)}
            {list.error && !list.data && <p className="px-2 py-6 text-center text-body-md text-error">{list.error}</p>}
            {list.data && items.length === 0 && (
              <p className="px-3 py-8 text-center text-[14px] text-on-surface-variant">{all.length === 0 ? t('support.noRequests') : t('support.noneInFilter')}</p>
            )}
            {items.map((x) => (
              <ThreadListItem key={x.id} thread={x} active={x.id === selected} onSelect={() => select(x.id)} />
            ))}
          </div>
          {SUPPORT.hours && (
            <p className="flex items-center gap-1.5 border-t border-border/60 px-4 py-3 text-[12.5px] font-semibold text-on-surface-variant">
              <Icon name="schedule" className="!text-[15px] text-brand-blue" /> {t('support.hours', { hours: SUPPORT.hours })}
            </p>
          )}
        </div>

        <div ref={chatMain} tabIndex={selected ? -1 : undefined} className={`chat-main flex min-h-0 flex-col ${selected ? 'flex' : 'hidden lg:flex'}`}>
          {selected && !chat.thread && !chat.error ? (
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
              <div className="flex flex-wrap items-start gap-3 border-b border-border/60 px-4 py-4 md:px-5">
                <button onClick={() => select(null)} className="hdr-btn flex h-10 w-10 items-center justify-center rounded-xl lg:hidden" aria-label={t('support.backToList')}>
                  <Icon name="arrow_back" />
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-[20px] font-bold tracking-[-0.02em] text-on-surface">{chat.thread.subject}</h2>
                    <ThreadStatusTag status={chat.thread.status} />
                  </div>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[13px] text-on-surface-variant">
                    <span className="font-bold text-brand-blue">#{chat.thread.number}</span>
                    {chat.thread.topic && (
                      <span className="inline-flex items-center gap-1">
                        · <Icon name={TOPIC_ICON[chat.thread.topic]} className="!text-[14px]" /> {t(TOPIC_KEY[chat.thread.topic])}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      · <Icon name="support_agent" className="!text-[14px]" />
                      {chat.thread.assignedTo ? t('support.handledBy', { name: chat.thread.assignedTo }) : t('support.teamWillReply')}
                    </span>
                  </p>
                </div>
                {chat.thread.canResolve && (
                  <button onClick={resolve} disabled={busy} className="ghost-btn order-last inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl px-3 text-[13.5px] font-semibold disabled:opacity-60 sm:order-none sm:w-auto">
                    <Icon name={busy ? 'progress_activity' : 'mark_chat_read'} className={`!text-[17px] ${busy ? 'animate-spin' : ''}`} /> {t('support.markResolved')}
                  </button>
                )}
              </div>
              <MessageList thread={chat.thread} />
              <Composer
                placeholder={t('support.typeMessage')}
                onSend={send}
              />
            </>
          ) : (
            <ChatEmpty icon="contact_support" title={t('support.pickRequest')} text={t('support.pickRequestText')}>
              <button onClick={() => setCreating(true)} className="btn-press mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-brand-blue px-5 text-label-lg text-on-brand-blue">
                <Icon name="add" className="!text-[18px]" /> {t('support.newRequest')}
              </button>
            </ChatEmpty>
          )}
        </div>
      </section>

      <div className="mt-6 grid gap-4 md:grid-cols-3">
        <InfoCard icon="credit_card" title={t('support.infoPaymentsTitle')} text={t('support.infoPaymentsText')} />
        <InfoCard icon="shield" title={t('support.infoPrivateTitle')} text={t('support.infoPrivateText')} />
        <InfoCard icon="local_shipping" title={t('support.infoOrdersTitle')} text={t('support.infoOrdersText')} tone="gold">
          <Link href="/support/orders" className="mt-2 inline-flex items-center gap-1 text-[14px] font-semibold text-brand-blue hover:underline">
            {t('support.orderChatsTitle')} <Icon name="arrow_forward" className="!text-[15px]" />
          </Link>
        </InfoCard>
      </div>

      {creating && (
        <CreateRequestPanel
          initialTopic={(params.get('topic') as HelpTopic | null) ?? null}
          onClose={() => {
            setCreating(false);
            const p = new URLSearchParams(window.location.search);
            p.delete('new');
            p.delete('topic');
            window.history.replaceState(null, '', p.toString() ? `${pathname}?${p}` : pathname);
          }}
          onCreated={(th) => {
            setCreating(false);
            chat.setThread(th);
            select(th.id);
            void list.reload();
            toast(t('support.createdToast', { number: th.number }), 'success');
          }}
        />
      )}
    </div>
  );
}

function InfoCard({ icon, title, text, tone = 'blue', children }: { icon: string; title: string; text: string; tone?: 'blue' | 'gold'; children?: React.ReactNode }) {
  return (
    <div className="surface-card flex gap-3 rounded-2xl p-5">
      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${tone === 'gold' ? 'bg-gold/25 text-[#8a6100] dark:text-gold' : 'bg-brand-blue-soft text-brand-blue'}`}>
        <Icon name={icon} />
      </span>
      <div>
        <p className="text-title-sm font-semibold text-on-surface">{title}</p>
        <p className="mt-1 text-[14px] leading-6 text-on-surface-variant">{text}</p>
        {children}
      </div>
    </div>
  );
}

/* ---------------- Create a request ---------------- */

function CreateRequestPanel({ initialTopic, onClose, onCreated }: { initialTopic: HelpTopic | null; onClose: () => void; onCreated: (t: ThreadDto) => void }) {
  const { t } = useT();
  const [subject, setSubject] = useState('');
  const [topic, setTopic] = useState<HelpTopic | ''>(initialTopic && HELP_TOPICS.includes(initialTopic) ? initialTopic : '');
  const [message, setMessage] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const first = useRef<HTMLInputElement>(null);

  // Escape closes (unless sending); focus the subject once when the panel opens. The page behind
  // keeps refreshing the conversations, so this must not run again on every refresh.
  useOverlay(true, () => !busy && onClose());
  useEffect(() => {
    first.current?.focus();
  }, []);

  function pick(f: File | undefined) {
    if (!f) return;
    const problem = checkAttachment(t, f);
    setErrors((x) => ({ ...x, file: problem ?? '' }));
    if (!problem) setFile(f);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (subject.trim().length < 3) next.subject = t('support.errSubject');
    if (!topic) next.topic = t('support.errTopic');
    if (message.trim().length < 5) next.message = t('support.errMessage');
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const attachment = file ? await uploadAttachment(file) : undefined;
      const created = await apiFetch<ThreadDto>('/support/requests', {
        method: 'POST',
        body: JSON.stringify({ subject: subject.trim(), topic, message: message.trim(), attachment }),
      });
      onCreated(created);
    } catch (err) {
      setErrors({ form: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  const fieldClass = (key: string) => `field-well w-full rounded-xl px-3.5 text-[15px] text-on-surface outline-none ${errors[key] ? 'ring-2 ring-error/60' : ''}`;

  return (
    <Portal>
    <div className="fixed inset-0 z-[90]" role="dialog" aria-modal="true" aria-labelledby="new-request-title">
      <button className="overlay-in scrim absolute inset-0 " aria-label={t('common.close')} onClick={() => !busy && onClose()} />
      <form onSubmit={submit} className="panel-in absolute inset-y-0 right-0 flex w-[min(100vw,460px)] flex-col bg-surface-container-lowest shadow-2xl">
        <div className="panel-head relative px-6 pb-5 pt-6">
          <button type="button" onClick={onClose} disabled={busy} className="hdr-btn absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-xl" aria-label={t('common.close')}>
            <Icon name="close" />
          </button>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-blue px-2.5 py-0.5 text-[11.5px] font-bold uppercase tracking-[0.08em] text-on-brand-blue">
            <Icon name="support_agent" className="!text-[13px]" /> {t('support.directSupport')}
          </span>
          <h2 id="new-request-title" className="mt-3 font-display text-[26px] font-extrabold tracking-[-0.03em] text-on-surface">
            {t('support.createTitle')}
          </h2>
          <p className="mt-1 text-[14.5px] text-on-surface-variant">{t('support.createText')}</p>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          <p className="flex gap-2 rounded-2xl bg-gold/20 px-4 py-3 text-[13.5px] text-on-surface">
            <Icon name="info" className="!text-[18px] shrink-0 text-[#8a6100] dark:text-gold" />
            <span>
              {t('support.orderHint')}{' '}
              <Link href="/support/orders" className="font-semibold text-brand-blue underline">
                {t('support.orderChatsTitle')}
              </Link>
            </span>
          </p>

          <label className="block">
            <span className="text-label-lg text-on-surface">
              {t('support.subject')} <span className="text-error">*</span>
            </span>
            <input
              ref={first}
              value={subject}
              maxLength={MAX_SUBJECT_LENGTH}
              onChange={(e) => setSubject(e.target.value)}
              placeholder={t('support.subjectPlaceholder')}
              aria-invalid={!!errors.subject}
              className={`${fieldClass('subject')} mt-1.5 h-12`}
            />
            {errors.subject && <span className="mt-1 block text-[13px] text-error">{errors.subject}</span>}
          </label>

          <div>
            <p className="text-label-lg text-on-surface">
              {t('support.topic')} <span className="text-error">*</span>
            </p>
            <div className="mt-1.5 grid grid-cols-2 gap-2" role="radiogroup" aria-label={t('support.topic')}>
              {HELP_TOPICS.map((tp) => (
                <button
                  type="button"
                  key={tp}
                  role="radio"
                  aria-checked={topic === tp}
                  onClick={() => setTopic(tp)}
                  className={`topic-pick flex items-center gap-2 rounded-xl px-3 py-2.5 text-left text-[13.5px] font-semibold ${topic === tp ? 'is-on' : ''}`}
                >
                  <Icon name={TOPIC_ICON[tp]} className="!text-[17px]" /> {t(TOPIC_KEY[tp])}
                </button>
              ))}
            </div>
            {errors.topic && <span className="mt-1 block text-[13px] text-error">{errors.topic}</span>}
          </div>

          <label className="block">
            <span className="text-label-lg text-on-surface">
              {t('support.message')} <span className="text-error">*</span>
            </span>
            <textarea
              value={message}
              maxLength={MAX_MESSAGE_LENGTH}
              onChange={(e) => setMessage(e.target.value)}
              rows={5}
              placeholder={t('support.messagePlaceholder')}
              aria-invalid={!!errors.message}
              className={`${fieldClass('message')} mt-1.5 resize-y py-3 leading-6`}
            />
            {errors.message && <span className="mt-1 block text-[13px] text-error">{errors.message}</span>}
          </label>

          <div>
            <p className="text-label-lg text-on-surface">
              {t('support.addFile')} <span className="font-normal text-on-surface-variant">({t('common.optional')})</span>
            </p>
            <input ref={fileInput} type="file" className="sr-only" accept=".pdf,.jpg,.jpeg,.png,.webp,.docx" onChange={(e) => pick(e.target.files?.[0])} />
            {file ? (
              <p className="mt-1.5 flex items-center gap-3 rounded-2xl bg-brand-blue-soft px-4 py-3 text-[14px] text-brand-blue">
                <Icon name="attach_file" className="!text-[18px]" />
                <span className="min-w-0 flex-1 truncate font-semibold">{file.name}</span>
                <button type="button" onClick={() => setFile(null)} className="rounded-full p-1 hover:bg-brand-blue/15" aria-label={t('common.remove')}>
                  <Icon name="close" className="!text-[16px]" />
                </button>
              </p>
            ) : (
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  pick(e.dataTransfer.files?.[0]);
                }}
                className={`drop-zone mt-1.5 flex w-full flex-col items-center rounded-2xl px-4 py-7 text-center ${dragging ? 'is-over' : ''}`}
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-surface-container-lowest text-brand-blue shadow-card">
                  <Icon name="upload" />
                </span>
                <span className="mt-2 text-[14px] font-semibold text-on-surface">{t('support.dropHere')}</span>
                <span className="text-[12.5px] text-on-surface-variant">{t('support.fileRules')}</span>
              </button>
            )}
            {errors.file && <span className="mt-1 block text-[13px] text-error">{errors.file}</span>}
          </div>
          {errors.form && (
            <p role="alert" className="rounded-xl bg-error-container px-4 py-3 text-[14px] text-on-error-container">
              {errors.form}
            </p>
          )}
        </div>

        <div className="border-t border-border/60 px-6 py-4">
          <button type="submit" disabled={busy} className="btn-press flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-blue text-label-lg text-on-brand-blue disabled:opacity-60">
            {busy ? <Icon name="progress_activity" className="!text-[18px] animate-spin" /> : <Icon name="send" className="!text-[18px]" />}
            {t('support.sendRequest')}
          </button>
        </div>
      </form>
    </div>
    </Portal>
  );
}
