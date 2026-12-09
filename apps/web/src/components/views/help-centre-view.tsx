'use client';

import { HELP_TOPICS, type HelpTopic, type PublicArticleDto } from '@bossone/shared';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '@/i18n/provider';
import { apiFetch } from '@/lib/api';
import { HELP_ARTICLES } from '@/lib/help-content';
import { SUPPORT, telHref } from '@/lib/support';
import { useShop } from '../shop-context';
import { Icon } from '../ui';
import { TOPIC_ICON, TOPIC_KEY } from './support-requests-view';

const SUGGESTED = ['reset-password', 'salon-locations', 'payment-methods', 'favourite-brands', 'track-order'];
const POPULAR_COUNT = 6;

/** A published Help Centre article in the reader's language. */
interface Article {
  id: string;
  topic: HelpTopic | null;
  title: string;
  body: string;
  /** In-site page the answer refers to, when there is one. */
  link?: { href: string; label: string };
}

/**
 * Customer Help Centre (design H09): search, six help topics, common questions with answers,
 * and the way to the team (support request, order chat, phone). The articles are the ones the
 * Service Manager wrote and the Owner published (GET /catalogue/help-articles), in the reader's
 * language; nothing here is sample content.
 */
export function HelpCentreView() {
  const { t, locale } = useT();
  const { isCustomer, me } = useShop();
  const lang = locale === 'si' ? 'si' : 'en';
  const [articles, setArticles] = useState<Article[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');
  const [topic, setTopic] = useState<HelpTopic | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const listRef = useRef<HTMLElement>(null);

  useEffect(() => {
    let live = true;
    setFailed(false);
    apiFetch<PublicArticleDto[]>(`/catalogue/help-articles?lang=${lang === 'si' ? 'SI' : 'EN'}`)
      .then((rows) => {
        if (!live) return;
        // Suggested answers first, then the newest; the API already orders by publish date.
        const rank = (slug: string) => {
          const i = SUGGESTED.indexOf(slug);
          return i < 0 ? SUGGESTED.length : i;
        };
        const list = [...rows]
          .sort((a, b) => rank(a.slug) - rank(b.slug))
          .map<Article>((r) => {
            const link = HELP_ARTICLES.find((x) => x.id === r.slug)?.link;
            return {
              id: r.slug,
              topic: (HELP_TOPICS as readonly string[]).includes(r.topic ?? '') ? (r.topic as HelpTopic) : null,
              title: r.title,
              body: r.body,
              link: link ? { href: link.href, label: link[lang] } : undefined,
            };
          });
        setArticles(list);
        setOpen((cur) => cur ?? list[0]?.id ?? null);
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [lang, attempt]);

  const all = useMemo(() => articles ?? [], [articles]);
  const q = query.trim().toLowerCase();
  const results = useMemo(() => {
    if (q) return all.filter((a) => q.split(/\s+/).every((w) => `${a.title} ${a.body}`.toLowerCase().includes(w)));
    if (topic) return all.filter((a) => a.topic === topic);
    return showAll ? all : all.slice(0, POPULAR_COUNT);
  }, [all, q, topic, showAll]);

  const countFor = (tp: HelpTopic) => all.filter((a) => a.topic === tp).length;
  const suggested = SUGGESTED.map((id) => all.find((a) => a.id === id)).filter((a): a is Article => !!a);
  const jump = () => window.setTimeout(() => listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30);
  const signedIn = !!me;
  const requestHref = signedIn ? '/support/requests?new=1' : '/login?next=%2Fsupport%2Frequests%3Fnew%3D1';
  const requestsHref = signedIn ? '/support/requests' : '/login?next=%2Fsupport%2Frequests';

  const heading = q ? t('help.resultsFor', { q: query.trim() }) : topic ? t(TOPIC_KEY[topic]) : showAll ? t('help.allQuestions') : t('help.popularTitle');

  return (
    <div className="mx-auto max-w-[1180px] px-4 pb-10 pt-4 sm:pb-14 sm:pt-6 md:px-6 md:pt-10">
      {/* Hero */}
      <section className="help-hero relative overflow-hidden rounded-[24px] p-4 sm:rounded-[32px] sm:p-6 md:p-10">
        <span aria-hidden className="help-hero-glow" />
        <div className="relative grid grid-cols-[minmax(0,1fr)] items-center gap-5 sm:gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div>
            <h1 className="page-title">{t('help.heroTitle')}</h1>
            <p className="mt-2 text-[15px] text-on-surface-variant sm:text-[17px]">{t('help.heroText')}</p>
            <form
              role="search"
              onSubmit={(e) => {
                e.preventDefault();
                jump();
              }}
              className="help-search mt-6 flex h-14 items-center gap-2 rounded-2xl pl-4 pr-2"
            >
              <Icon name="search" className="!text-[22px] text-brand-blue" />
              <input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setTopic(null);
                }}
                placeholder={t('help.searchPlaceholder')}
                aria-label={t('help.searchPlaceholder')}
                className="h-full min-w-0 flex-1 bg-transparent text-[16px] text-on-surface outline-none placeholder:text-on-surface-variant"
              />
              {query && (
                <button type="button" onClick={() => setQuery('')} className="rounded-full p-1 text-on-surface-variant hover:text-on-surface" aria-label={t('common.clear')}>
                  <Icon name="close" className="!text-[18px]" />
                </button>
              )}
              <button className="btn-press h-10 rounded-xl bg-brand-blue px-5 text-label-lg text-on-brand-blue">{t('help.search')}</button>
            </form>
            {/* Phones: one swipeable row of suggestions instead of five wrapped lines. */}
            <p className="no-scrollbar -mx-1 mt-3 flex items-center gap-2 overflow-x-auto px-1 text-[13px] sm:flex-wrap sm:overflow-visible">
              <span className="shrink-0 font-semibold text-on-surface-variant">{t('help.suggested')}</span>
              {suggested.map((a) => {
                const id = a.id;
                return (
                  <button
                    key={id}
                    onClick={() => {
                      setQuery('');
                      setTopic(null);
                      setShowAll(true);
                      setOpen(id);
                      window.setTimeout(() => document.getElementById(`faq-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 40);
                    }}
                    className="suggest-chip shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1 font-semibold"
                  >
                    {a.title.replace(/\?$/, '')}
                  </button>
                );
              })}
            </p>
          </div>

          {/* Phones: a compact row (icon beside the text); larger screens: the centred card. */}
          <div className="concierge grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 rounded-3xl p-4 text-left sm:block sm:p-6 sm:text-center">
            <span className="row-span-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-blue text-on-brand-blue shadow-[0_14px_28px_-12px_rgb(23_86_169/0.8)] sm:mx-auto sm:h-16 sm:w-16">
              <Icon name="support_agent" className="!text-[26px] sm:!text-[32px]" />
            </span>
            <p className="font-display text-[18px] font-bold tracking-[-0.02em] text-on-surface sm:mt-4 sm:text-[22px]">{t('help.deskTitle')}</p>
            <span className="mt-1 inline-flex w-fit items-center gap-1.5 rounded-full bg-gold/30 px-3 py-0.5 sm:mt-2 text-[12px] font-bold text-[#6b4d00] dark:text-gold">
              <span className="h-1.5 w-1.5 rounded-full bg-success pulse-dot" /> {t('help.deskOpen')}
            </span>
            {SUPPORT.hours && <p className="mt-1 text-[13px] text-on-surface-variant sm:mt-2 sm:text-[13.5px]">{SUPPORT.hours}</p>}
            {SUPPORT.phone ? (
              <a href={telHref(SUPPORT.phone)} className="mt-1 inline-flex items-center sm:mt-3 gap-1.5 text-[15px] font-semibold text-brand-blue hover:underline">
                <Icon name="call" className="!text-[17px]" /> {SUPPORT.phone}
              </a>
            ) : (
              <Link href={requestHref} className="mt-1 inline-flex items-center sm:mt-3 gap-1.5 text-[15px] font-semibold text-brand-blue hover:underline">
                <Icon name="chat" className="!text-[17px]" /> {t('help.contactSupport')}
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Topics */}
      <section className="mt-8 sm:mt-12" aria-labelledby="topics-title">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="topics-title" className="section-title">{t('help.topicsTitle')}</h2>
            <p className="mt-1 text-[15px] text-on-surface-variant">{t('help.topicsText')}</p>
          </div>
          <span className="text-[13.5px] font-semibold text-on-surface-variant">{t('help.topicCount', { count: HELP_TOPICS.length })}</span>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:mt-5 sm:gap-4 lg:grid-cols-3">
          {HELP_TOPICS.map((tp, i) => (
            <button
              key={tp}
              onClick={() => {
                setTopic(tp === topic ? null : tp);
                setQuery('');
                jump();
              }}
              aria-pressed={topic === tp}
              className={`topic-card rise-in group rounded-2xl p-3.5 text-left sm:rounded-3xl sm:p-6 ${topic === tp ? 'is-on' : ''}`}
              style={{ animationDelay: `${i * 50}ms` }}
            >
              <span className="topic-ic flex h-10 w-10 items-center justify-center rounded-xl sm:h-12 sm:w-12 sm:rounded-2xl">
                <Icon name={TOPIC_ICON[tp]} className="!text-[20px] sm:!text-[23px]" />
              </span>
              <span className="mt-2.5 block text-[14.5px] font-semibold leading-5 text-on-surface sm:mt-4 sm:text-[17px]">{t(TOPIC_KEY[tp])}</span>
              <span className="mt-1 hidden text-[14px] leading-6 text-on-surface-variant sm:block">{t(`help.topicText.${tp}` as const)}</span>
              <span className="mt-2 inline-flex items-center gap-1 text-[12.5px] font-semibold text-brand-blue sm:mt-4 sm:text-[13.5px]">
                {t('help.viewArticles', { count: countFor(tp) })}
                <Icon name="arrow_forward" className="!text-[16px] transition-transform group-hover:translate-x-1" />
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Questions */}
      <section ref={listRef} className="mt-8 scroll-mt-28 sm:mt-12" aria-labelledby="faq-title">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="faq-title" className="section-title">{heading}</h2>
            <p className="mt-1 text-[15px] text-on-surface-variant">{q ? t('help.resultCount', { count: results.length }) : t('help.popularText')}</p>
          </div>
          {(topic || q) && (
            <button
              onClick={() => {
                setTopic(null);
                setQuery('');
              }}
              className="text-[14px] font-semibold text-brand-blue hover:underline"
            >
              {t('help.clearTopic')}
            </button>
          )}
        </div>
        <div className="mt-5 space-y-3" aria-busy={articles === null && !failed}>
          {failed ? (
            <div className="surface-card rounded-3xl px-6 py-10 text-center" role="alert">
              <Icon name="cloud_off" className="!text-[34px] text-outline" />
              <p className="mt-3 text-title-md text-on-surface">{t('help.loadFailed')}</p>
              <button onClick={() => setAttempt((n) => n + 1)} className="btn-press mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-brand-blue px-5 text-label-lg text-on-brand-blue">
                <Icon name="refresh" className="!text-[18px]" /> {t('common.retry')}
              </button>
            </div>
          ) : articles === null ? (
            [0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-14 rounded-2xl" />)
          ) : results.length === 0 ? (
            <div className="surface-card rounded-3xl px-6 py-10 text-center">
              <Icon name="search_off" className="!text-[34px] text-outline" />
              <p className="mt-3 text-title-md text-on-surface">{t('help.noResults')}</p>
              <p className="mt-1 text-body-md text-on-surface-variant">{t('help.noResultsText')}</p>
              <Link href={requestHref} className="btn-press mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-brand-blue px-5 text-label-lg text-on-brand-blue">
                <Icon name="add" className="!text-[18px]" /> {t('help.contactSupport')}
              </Link>
            </div>
          ) : (
            results.map((a) => <FaqItem key={a.id} a={a} open={open === a.id} onToggle={() => setOpen(open === a.id ? null : a.id)} />)
          )}
        </div>
        {!q && !topic && !showAll && all.length > POPULAR_COUNT && (
          <button onClick={() => setShowAll(true)} className="mt-4 inline-flex items-center gap-1 text-[14.5px] font-semibold text-brand-blue hover:underline">
            {t('help.viewAll', { count: all.length })} <Icon name="arrow_forward" className="!text-[16px]" />
          </button>
        )}
      </section>

      {/* Still need help */}
      <section className="still-help mt-12 overflow-hidden rounded-[32px] p-6 md:p-9">
        <div className="relative flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[12px] font-bold uppercase tracking-[0.08em] text-white ring-1 ring-white/20">
              <Icon name="support_agent" className="!text-[14px]" /> {t('support.directSupport')}
            </span>
            <h2 className="mt-3 font-display text-[30px] font-extrabold tracking-[-0.03em] text-white">{t('help.stillTitle')}</h2>
            <p className="mt-1 text-[16px] text-white/80">{t('help.stillText')}</p>
            <p className="mt-3 flex flex-wrap items-center gap-1.5 text-[13.5px] text-white/75">
              <Icon name="info" className="!text-[16px]" /> {t('help.orderHint')}
              <Link href={isCustomer ? '/support/orders' : '/orders'} className="font-semibold text-gold hover:underline">
                {t('support.orderChat')}
              </Link>
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Link href={requestHref} className="welcome-cta inline-flex h-12 items-center justify-center gap-2 rounded-xl px-5 text-[15px]">
              <Icon name="add" className="!text-[18px]" /> {t('help.contactSupport')}
            </Link>
            <Link href={requestsHref} className="welcome-ghost inline-flex h-12 items-center justify-center gap-2 rounded-xl px-5 text-[15px] font-semibold">
              <Icon name="forum" className="!text-[18px]" /> {t('support.requestsTitle')}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

function FaqItem({ a, open, onToggle }: { a: Article; open: boolean; onToggle: () => void }) {
  return (
    <div id={`faq-${a.id}`} className={`faq-item scroll-mt-28 rounded-2xl ${open ? 'is-open' : ''}`}>
      <button onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-3 px-5 py-4 text-left">
        <span className={`h-2 w-2 shrink-0 rounded-full ${open ? 'bg-brand-blue' : 'bg-brand-blue/25'}`} />
        <span className="flex-1 text-[15.5px] font-semibold text-on-surface">{a.title}</span>
        <Icon name="expand_more" className={`!text-[20px] text-on-surface-variant transition-transform duration-300 ${open ? 'rotate-180' : ''}`} />
      </button>
      <div className="faq-body grid" data-open={open}>
        <div className="overflow-hidden">
          <div className="mx-4 mb-4 rounded-xl bg-brand-blue-soft/60 px-4 py-3.5 text-[14.5px] leading-7 text-on-surface dark:bg-surface-container">
            {a.body.split(/\n{2,}/).map((para, i) => (
              <p key={i} className={i ? 'mt-2 whitespace-pre-line' : 'whitespace-pre-line'}>
                {para}
              </p>
            ))}
            {a.link && (
              <Link href={a.link.href} className="mt-2 inline-flex items-center gap-1 text-[13.5px] font-semibold text-brand-blue hover:underline">
                {a.link.label} <Icon name="arrow_forward" className="!text-[15px]" />
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
