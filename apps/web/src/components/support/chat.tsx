'use client';
/* eslint-disable @next/next/no-img-element */
import {
  ATTACHMENT_TYPES,
  MAX_ATTACHMENT_BYTES,
  MAX_MESSAGE_LENGTH,
  type AttachmentInput,
  type AttachmentUploadDto,
  type MessageDto,
  type OrderStatus,
  type ThreadDto,
  type ThreadKind,
  type ThreadListDto,
  type ThreadStatus,
  type ThreadSummaryDto,
} from '@bossone/shared';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useT } from '@/i18n/provider';
import type { TFunction, TKey } from '@/i18n/translate';
import { apiFetch } from '@/lib/api';
import { createClient } from '@/lib/supabase';
import { STATUS_KEY } from '../orders/order-bits';
import { Icon } from '../ui';
import { CompactSearch } from '../compact-search';

const BUCKET = 'support-attachments';
const LIST_POLL_MS = 15_000;
const THREAD_POLL_MS = 5_000;

export const THREAD_STATUS_KEY: Record<ThreadStatus, TKey> = {
  OPEN: 'support.statusOpen',
  WAITING_CUSTOMER: 'support.statusWaiting',
  RESOLVED: 'support.statusResolved',
};

/* ---------------- Data hooks ---------------- */

/** Runs `fn` now and every `ms` while the tab is visible (and once more when it becomes visible). */
function usePolling(fn: () => void, ms: number, enabled = true) {
  const saved = useRef(fn);
  saved.current = fn;
  useEffect(() => {
    if (!enabled) return;
    const tick = () => document.visibilityState === 'visible' && saved.current();
    const id = window.setInterval(tick, ms);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [ms, enabled]);
}

/** Conversation list for a customer (`/support/threads`) or the team (`/manage/support/threads`). */
export function useThreadList(base: string, query: string, initial: ThreadListDto | null = null) {
  const [data, setData] = useState<ThreadListDto | null>(initial);
  const [error, setError] = useState<string | null>(null);
  const request = useRef(0);
  const load = useCallback(async () => {
    const id = ++request.current;
    try {
      const d = await apiFetch<ThreadListDto>(`${base}?${query}`);
      if (id !== request.current) return;
      setData(d);
      setError(null);
    } catch (e) {
      if (id === request.current) setError((e as Error).message);
    }
  }, [base, query]);
  useEffect(() => {
    void load();
  }, [load]);
  usePolling(() => void load(), LIST_POLL_MS);
  return { data, error, reload: load, setData };
}

/** Tells the header (and any other listener) that unread counts changed. */
export function announceUnreadChanged() {
  window.dispatchEvent(new Event('bossone:unread-changed'));
}

/**
 * One conversation, refreshed every few seconds; marks it read when there is something new.
 * Only `base` and `id` decide when it reloads (callbacks are read through refs), so a parent that
 * re-renders often cannot make it refetch in a loop.
 */
export function useThread(base: string, id: string | null, onSeen?: (id: string) => void, initial: ThreadDto | null = null) {
  const [thread, setThread] = useState<ThreadDto | null>(initial);
  const [error, setError] = useState<string | null>(null);
  const current = useRef(id);
  current.current = id;
  const seen = useRef(onSeen);
  seen.current = onSeen;
  const marking = useRef(false);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const t = await apiFetch<ThreadDto>(`${base}/${id}`);
      if (current.current !== id) return; // the user moved to another conversation meanwhile
      setThread(t);
      setError(null);
      if (t.unread > 0 && !marking.current) {
        marking.current = true;
        apiFetch(`${base}/${t.id}/read`, { method: 'POST' })
          .then(() => {
            seen.current?.(t.id);
            announceUnreadChanged();
          })
          .catch(() => undefined) // the next refresh tries again
          .finally(() => {
            marking.current = false;
          });
      }
    } catch (e) {
      if (current.current === id) setError((e as Error).message);
    }
  }, [base, id]);

  useEffect(() => {
    // Keep the conversation already on screen when it is the one being opened (e.g. just created).
    setThread((t) => (t && t.id === id ? t : null));
    setError(null);
    void load();
  }, [load, id]);
  usePolling(() => void load(), THREAD_POLL_MS, !!id);

  return { thread, setThread, error, reload: load };
}

/* ---------------- Uploads ---------------- */

export function checkAttachment(t: TFunction, file: File): string | null {
  if (!(ATTACHMENT_TYPES as readonly string[]).includes(file.type)) return t('support.fileType');
  if (file.size > MAX_ATTACHMENT_BYTES) return t('support.fileSize');
  return null;
}

/** Uploads straight to the private bucket through a signed URL the API creates (only in the sender's folder). */
export async function uploadAttachment(file: File, staff = false): Promise<AttachmentInput> {
  const target = await apiFetch<AttachmentUploadDto>(staff ? '/manage/support/attachments/upload-url' : '/support/attachments/upload-url', {
    method: 'POST',
    body: JSON.stringify({ contentType: file.type }),
  });
  const { error } = await createClient().storage.from(BUCKET).uploadToSignedUrl(target.path, target.token, file, { contentType: file.type });
  if (error) throw new Error(error.message);
  return { path: target.path, name: file.name.slice(0, 160), contentType: file.type, size: file.size };
}

/* ---------------- Thread list ---------------- */

export function ThreadListItem({
  thread: t,
  active,
  onSelect,
  showCustomer = false,
}: {
  thread: ThreadSummaryDto;
  active: boolean;
  onSelect: () => void;
  showCustomer?: boolean;
}) {
  const { t: tr, locale } = useT();
  return (
    <button onClick={onSelect} aria-pressed={active} className={`thread-item w-full rounded-2xl p-3.5 text-left ${active ? 'is-active' : ''}`}>
      <span className="flex items-center justify-between gap-2">
        <span className="truncate text-[12.5px] font-bold text-brand-blue tabular">{t.kind === 'ORDER' ? tr('support.orderNo', { number: t.number }) : `#${t.number}`}</span>
        <span className="shrink-0 text-[11.5px] text-on-surface-variant">{shortWhen(t.lastMessageAt, locale, tr)}</span>
      </span>
      <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
        {t.order ? <OrderStatusTag status={t.order.status} /> : <ThreadStatusTag status={t.status} />}
        {showCustomer && <span className="truncate text-[12px] font-semibold text-on-surface-variant">{t.salonName ?? t.customerName}</span>}
        {!showCustomer && t.order && <span className="truncate text-[12px] font-semibold text-on-surface-variant">{t.order.deliverTo.split(',')[0]}</span>}
      </span>
      <span className="mt-1.5 block truncate text-[14px] font-semibold text-on-surface">{t.kind === 'ORDER' ? (t.order?.productNames.join(', ') ?? t.subject) : t.subject}</span>
      <span className="mt-1 flex items-center gap-2">
        <span className={`line-clamp-1 min-w-0 flex-1 text-[13px] ${t.unread ? 'font-semibold text-on-surface' : 'text-on-surface-variant'}`}>{previewText(t, tr)}</span>
        {t.unread > 0 ? (
          <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-brand-blue px-1.5 text-[11px] font-bold text-on-brand-blue">{t.unread}</span>
        ) : (
          t.lastMessage?.author !== 'CUSTOMER' && <Icon name="done_all" className="!text-[15px] shrink-0 text-brand-blue/70" />
        )}
      </span>
    </button>
  );
}

function previewText(t: ThreadSummaryDto, tr: TFunction): string {
  const m = t.lastMessage;
  if (!m) return '';
  if (m.event) return eventText(tr, m.event, m.body, null);
  const who = m.author === 'STAFF' ? `${t.assignedTo?.split(' ')[0] ?? tr('support.team')}: ` : '';
  return `${who}${m.body || (m.hasAttachment ? tr('support.sentFile') : '')}`;
}

export function ThreadStatusTag({ status }: { status: ThreadStatus }) {
  const { t } = useT();
  const tone = status === 'RESOLVED' ? 'bg-surface-container text-on-surface-variant' : status === 'WAITING_CUSTOMER' ? 'bg-gold/30 text-[#6b4d00] dark:text-gold' : 'bg-brand-blue-soft text-brand-blue';
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-[0.04em] ${tone}`}>
      {status === 'WAITING_CUSTOMER' && <span className="h-1.5 w-1.5 rounded-full bg-current pulse-dot" />}
      {t(THREAD_STATUS_KEY[status])}
    </span>
  );
}

function OrderStatusTag({ status }: { status: OrderStatus }) {
  const { t } = useT();
  const tone = status === 'DELIVERED' ? 'bg-success/15 text-success' : status === 'CANCELLED' ? 'bg-surface-container text-on-surface-variant' : 'bg-gold/30 text-[#6b4d00] dark:text-gold';
  return <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-[0.04em] ${tone}`}>{t(STATUS_KEY[status])}</span>;
}

/* ---------------- Messages ---------------- */

function eventText(t: TFunction, event: string, body: string, name: string | null): string {
  switch (event) {
    case 'CHAT_STARTED':
      return t('support.evChatStarted', { name: name ?? t('support.you') });
    case 'REQUEST_CREATED':
      return t('support.evRequestCreated');
    case 'RESOLVED':
      return t('support.evResolved');
    case 'REOPENED':
      return t('support.evReopened');
    case 'ORDER_STATUS':
      return t('support.evOrderStatus', { status: t(STATUS_KEY[body as keyof typeof STATUS_KEY] ?? 'orders.status.PLACED') });
    default:
      return body;
  }
}

const dayKey = (iso: string) => new Date(iso).toDateString();

function dayLabel(iso: string, locale: string, t: TFunction): string {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86_400_000);
  if (d.toDateString() === today.toDateString()) return t('support.today', { date: d.toLocaleDateString(locale === 'si' ? 'si-LK' : 'en-LK', { day: 'numeric', month: 'long', year: 'numeric' }) });
  if (d.toDateString() === yesterday.toDateString()) return t('support.yesterday');
  return d.toLocaleDateString(locale === 'si' ? 'si-LK' : 'en-LK', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

const timeOf = (iso: string, locale: string) => new Date(iso).toLocaleTimeString(locale === 'si' ? 'si-LK' : 'en-LK', { hour: 'numeric', minute: '2-digit' });

function shortWhen(iso: string, locale: string, t: TFunction): string {
  const d = new Date(iso);
  if (d.toDateString() === new Date().toDateString()) return timeOf(iso, locale);
  if (d.toDateString() === new Date(Date.now() - 86_400_000).toDateString()) return t('support.yesterday');
  return d.toLocaleDateString(locale === 'si' ? 'si-LK' : 'en-LK', { day: 'numeric', month: 'short' });
}

function fileSize(n: number): string {
  return n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}

export function MessageList({ thread, staffView = false }: { thread: ThreadDto; staffView?: boolean }) {
  const { t, locale } = useT();
  const box = useRef<HTMLDivElement>(null);
  const lastId = thread.messages[thread.messages.length - 1]?.id;
  const nearBottom = useRef(true);
  const shownThread = useRef<string | null>(null);
  const [newCount, setNewCount] = useState(0);

  // Open each conversation at its newest message, and keep the newest message in view when one
  // arrives, unless the reader scrolled up to read older ones.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    if (shownThread.current !== thread.id) {
      shownThread.current = thread.id;
      nearBottom.current = true;
    }
    if (nearBottom.current) {
      el.scrollTop = el.scrollHeight;
      setNewCount(0);
    } else if (shownThread.current === thread.id) {
      setNewCount((count) => count + 1);
    }
  }, [lastId, thread.id]);

  let lastDay = '';
  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={box}
        onScroll={(e) => {
          const el = e.currentTarget;
          nearBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
          if (nearBottom.current) setNewCount(0);
        }}
        className="chat-scroll h-full overflow-y-auto px-4 py-5 md:px-6"
        tabIndex={0}
        aria-label={t('support.messageHistory')}
      >
        {thread.messages.map((m) => {
          const day = dayKey(m.at);
          const showDay = day !== lastDay;
          lastDay = day;
          return (
            <div key={m.id}>
              {showDay && (
                <p className="my-4 flex justify-center">
                  <span className="rounded-full bg-surface-container-lowest px-3.5 py-1 text-[12px] font-semibold text-on-surface-variant shadow-[0_1px_2px_rgb(15_33_66/0.08)]">{dayLabel(m.at, locale, t)}</span>
                </p>
              )}
              <Message m={m} staffView={staffView} />
            </div>
          );
        })}
        <span className="sr-only" aria-live="polite" aria-atomic="true">
          {newCount > 0 ? t('support.newMessages', { count: newCount }) : ''}
        </span>
      </div>
      {newCount > 0 && (
        <button
          type="button"
          onClick={() => {
            const el = box.current;
            if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
            nearBottom.current = true;
            setNewCount(0);
          }}
          className="absolute bottom-3 left-1/2 flex min-h-10 -translate-x-1/2 items-center gap-2 rounded-full bg-brand-blue px-4 text-label-sm font-semibold text-on-brand-blue shadow-card"
          aria-label={t('support.newMessages', { count: newCount })}
        >
          <Icon name="south" className="!text-[17px]" /> {t('support.newMessages', { count: newCount })}
        </button>
      )}
    </div>
  );
}

function Message({ m, staffView }: { m: MessageDto; staffView: boolean }) {
  const { t, locale } = useT();
  if (m.author === 'SYSTEM') {
    const status = m.event === 'ORDER_STATUS';
    return (
      <p className="msg-in my-3 flex justify-center">
        <span className={`inline-flex max-w-[92%] items-center gap-2 rounded-xl px-3.5 py-1.5 text-center text-[12.5px] font-medium ${status ? 'bg-brand-blue-soft text-brand-blue' : 'bg-surface-container-lowest text-on-surface-variant shadow-[0_1px_2px_rgb(15_33_66/0.08)]'}`}>
          <Icon name={status ? 'local_shipping' : m.event === 'RESOLVED' ? 'check_circle' : 'chat'} className="!text-[15px] shrink-0" />
          {eventText(t, m.event ?? '', m.body, m.authorName)}
          <span className="text-[11px] opacity-70">{timeOf(m.at, locale)}</span>
        </span>
      </p>
    );
  }
  const mine = m.mine;
  const team = m.author === 'STAFF';
  const name = mine ? t('support.you') : team ? `${m.authorName ?? t('support.team')} · ${t('support.teamLabel')}` : (m.authorName ?? t('support.customer'));
  return (
    <div className={`msg-in my-3 flex gap-2.5 ${mine ? 'justify-end' : 'justify-start'}`}>
      {!mine && (
        <span className={`mt-6 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${team ? 'bg-brand-blue text-on-brand-blue' : 'bg-gold text-[#3d2c00]'}`}>
          <Icon name={team ? 'support_agent' : 'storefront'} className="!text-[18px]" />
        </span>
      )}
      <div className={`flex max-w-[min(78%,620px)] flex-col ${mine ? 'items-end' : 'items-start'}`}>
        <p className="mb-1 px-1 text-[12px] font-semibold text-on-surface-variant">
          {name} <span className="font-normal">· {timeOf(m.at, locale)}</span>
        </p>
        <div className={`bubble rounded-2xl px-4 py-3 text-[15px] leading-6 ${mine ? 'bubble-mine rounded-br-md' : 'bubble-other rounded-bl-md'}`}>
          {m.body && <p className="whitespace-pre-wrap break-words">{m.body}</p>}
          {m.attachment && <AttachmentCard a={m.attachment} mine={mine} />}
        </div>
        {mine && !staffView && <p className="mt-1 flex items-center gap-1 px-1 text-[11.5px] text-on-surface-variant"><Icon name="done_all" className="!text-[13px] text-brand-blue" /> {t('support.sent')}</p>}
      </div>
    </div>
  );
}

function AttachmentCard({ a, mine }: { a: NonNullable<MessageDto['attachment']>; mine: boolean }) {
  const { t } = useT();
  const image = a.contentType.startsWith('image/');
  if (image && a.url) {
    return (
      <a href={a.url} target="_blank" rel="noreferrer" className="mt-2 block overflow-hidden rounded-xl">
        <img src={a.url} alt={a.name} className="max-h-64 w-auto max-w-full object-cover" loading="lazy" />
      </a>
    );
  }
  return (
    <a
      href={a.url ?? undefined}
      target="_blank"
      rel="noreferrer"
      className={`mt-2 flex items-center gap-3 rounded-xl px-3 py-2.5 ${mine ? 'bg-white/15' : 'bg-surface-container'} ${a.url ? '' : 'pointer-events-none opacity-60'}`}
    >
      <Icon name={a.contentType === 'application/pdf' ? 'picture_as_pdf' : 'upload_file'} className="!text-[22px]" />
      <span className="min-w-0">
        <span className="block truncate text-[13.5px] font-semibold">{a.name}</span>
        <span className="block text-[12px] opacity-75">{a.url ? `${fileSize(a.size)} · ${t('support.open')}` : t('support.fileUnavailable')}</span>
      </span>
    </a>
  );
}

/* ---------------- Composer ---------------- */

export function Composer({
  placeholder,
  staff = false,
  onSend,
  disabledReason,
}: {
  placeholder: string;
  staff?: boolean;
  onSend: (body: string, attachment?: AttachmentInput) => Promise<boolean>;
  disabledReason?: string | null;
}) {
  const { t } = useT();
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);

  // Grow the box with the text, up to a limit.
  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [text]);

  async function send() {
    if (busy || (!text.trim() && !file)) return;
    setBusy(true);
    setError(null);
    try {
      const attachment = file ? await uploadAttachment(file, staff) : undefined;
      const ok = await onSend(text.trim(), attachment);
      if (ok) {
        setText('');
        setFile(null);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      area.current?.focus();
    }
  }

  if (disabledReason) {
    return <p className="border-t border-border/60 px-5 py-4 text-center text-[13.5px] text-on-surface-variant">{disabledReason}</p>;
  }

  return (
    <div className="composer border-t border-border/60 px-3 py-3 md:px-4">
      {file && (
        <p className="mb-2 flex items-center gap-2 rounded-xl bg-brand-blue-soft px-3 py-2 text-[13px] text-brand-blue">
          <Icon name="attach_file" className="!text-[16px]" />
          <span className="min-w-0 flex-1 truncate font-semibold">{file.name}</span>
          <span>{fileSize(file.size)}</span>
          <button onClick={() => setFile(null)} aria-label={t('common.remove')} className="rounded-full p-0.5 hover:bg-brand-blue/15">
            <Icon name="close" className="!text-[15px]" />
          </button>
        </p>
      )}
      {error && <p role="alert" className="mb-2 text-[13px] text-error">{error}</p>}
      <div className="flex items-end gap-2">
        <input
          ref={input}
          type="file"
          aria-label={t('support.attach')}
          tabIndex={-1}
          accept={ATTACHMENT_TYPES.join(',')}
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            const problem = checkAttachment(t, f);
            if (problem) setError(problem);
            else {
              setError(null);
              setFile(f);
            }
          }}
        />
        <button onClick={() => input.current?.click()} className="hdr-btn flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-on-surface-variant" aria-label={t('support.attach')} title={t('support.attachHint')}>
          <Icon name="attach_file" />
        </button>
        <label className="field-well flex min-h-11 flex-1 items-center rounded-2xl px-4 py-2">
          <span className="sr-only">{placeholder}</span>
          <textarea
            ref={area}
            rows={1}
            value={text}
            maxLength={MAX_MESSAGE_LENGTH}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void send();
              }
            }}
            placeholder={placeholder}
            className="max-h-[180px] w-full resize-none bg-transparent text-[15px] leading-6 text-on-surface outline-none placeholder:text-on-surface-variant"
          />
        </label>
        <button
          onClick={() => void send()}
          disabled={busy || (!text.trim() && !file)}
          className="btn-press flex h-11 shrink-0 items-center gap-2 rounded-xl bg-brand-blue px-4 text-label-lg text-on-brand-blue disabled:opacity-50"
        >
          {busy ? <Icon name="progress_activity" className="!text-[18px] animate-spin" /> : <Icon name="send" className="!text-[18px]" />}
          <span className="hidden sm:inline">{t('support.send')}</span>
        </button>
      </div>
      <p className="mt-1.5 hidden px-1 text-[11.5px] text-on-surface-variant md:block">{t('support.enterHint')}</p>
    </div>
  );
}

/* ---------------- Layout pieces ---------------- */

/** Search + filter chips above a conversation list. */
export function ListFilters<F extends string>({
  search,
  onSearch,
  placeholder,
  filters,
  value,
  onChange,
}: {
  search: string;
  onSearch: (v: string) => void;
  placeholder: string;
  filters: { value: F; label: string; count: number }[];
  value: F;
  onChange: (v: F) => void;
}) {
  const { t } = useT();
  return (
    <div className="flex items-center gap-2 px-4 pb-3">
      <CompactSearch value={search} onChange={onSearch} label={placeholder} placeholder={placeholder} closeLabel={t('common.close')} clearLabel={t('common.clear')} />
      <label className="field-well relative flex h-10 min-w-0 flex-1 items-center rounded-xl pl-3 pr-7">
        <select aria-label={t('support.filterConversations')} value={value} onChange={(event) => onChange(event.target.value as F)} className="h-full min-w-0 flex-1 appearance-none bg-transparent text-label-sm text-on-surface outline-none">
          {filters.map((f) => <option key={f.value} value={f.value}>{f.label} ({f.count})</option>)}
        </select>
        <Icon name="expand_more" className="pointer-events-none absolute right-2 !text-[18px] text-on-surface-variant" />
      </label>
    </div>
  );
}

export function ChatEmpty({ icon, title, text, children }: { icon: string; title: string; text: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-3xl bg-brand-blue-soft text-brand-blue">
        <Icon name={icon} className="!text-[30px]" />
      </span>
      <p className="mt-4 text-title-lg text-on-surface">{title}</p>
      <p className="mt-1 max-w-sm text-body-md text-on-surface-variant">{text}</p>
      {children}
    </div>
  );
}

export const kindLabel = (t: TFunction, kind: ThreadKind) => (kind === 'ORDER' ? t('support.orderChat') : t('support.request'));
