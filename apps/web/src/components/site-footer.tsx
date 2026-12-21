'use client';

import Link from 'next/link';
import { useT } from '@/i18n/provider';
import type { TKey } from '@/i18n/translate';
import { COMPANY } from '@/lib/company';
import { SUPPORT, telHref } from '@/lib/support';
import { Logo } from './logo';
import { Icon } from './ui';

const TRUST: { icon: string; title: TKey; body: TKey }[] = [
  { icon: 'verified', title: 'footer.trust1Title', body: 'footer.trust1Body' },
  { icon: 'local_shipping', title: 'footer.trust2Title', body: 'footer.trust2Body' },
  { icon: 'receipt_long', title: 'footer.trust3Title', body: 'footer.trust3Body' },
];

const LINKS: [string, TKey][] = [
  ['/legal/terms', 'footer.terms'],
  ['/legal/privacy', 'footer.privacy'],
  ['/help-desk', 'footer.helpCentre'],
  ['/account/verification', 'footer.salonVerification'],
];

/** Verified B2B partner footer (design "Footer 6"), used on every page. */
export function SiteFooter() {
  const { t } = useT();
  const details: { label: TKey; value: string; href?: string; icon: string }[] = [];
  if (COMPANY.svat) details.push({ label: 'footer.svat', value: COMPANY.svat, icon: 'verified' });
  if (COMPANY.vat) details.push({ label: 'footer.vat', value: COMPANY.vat, icon: 'receipt_long' });
  if (COMPANY.regNo) details.push({ label: 'footer.companyReg', value: COMPANY.regNo, icon: 'domain' });
  if (SUPPORT.phone) details.push({ label: 'footer.desk', value: SUPPORT.phone, href: telHref(SUPPORT.phone), icon: 'support_agent' });

  return (
    <footer className="site-footer mt-10 md:mt-20">
      <div className="mx-auto max-w-[1280px] px-4 md:px-6">
        <div className="footer-card rounded-[24px] px-5 py-5 md:rounded-[28px] md:px-9 md:py-8">
          <div className="flex flex-col gap-4 md:gap-7 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-[520px]">
              <div className="flex flex-wrap items-center gap-3">
                <Logo className="h-10 w-auto md:h-12" />
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-blue-soft px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.08em] text-brand-blue">
                  <Icon name="verified" filled className="!text-[14px]" /> {t('footer.certified')}
                </span>
              </div>
              <p className="mt-3 hidden text-[14px] leading-6 text-on-surface-variant sm:block">{t('footer.b2bTagline')}</p>
            </div>
            {details.length > 0 && (
              <dl className="grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-4 lg:flex lg:gap-10">
                {details.map((d) => (
                  <div key={d.label}>
                    <dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-on-surface-variant">{t(d.label)}</dt>
                    <dd className="mt-1 text-[14px] font-semibold text-on-surface tabular">
                      {d.href ? <a href={d.href} className="hover:text-brand-blue">{d.value}</a> : d.value}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </div>

          {/* Trust points: full cards from tablet up; on phones they would add a screen of scrolling. */}
          <ul className="mt-7 hidden gap-3 sm:grid sm:grid-cols-3">
            {TRUST.map((item) => (
              <li key={item.icon} className="footer-trust flex items-center gap-3 rounded-2xl px-3.5 py-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-blue-soft text-brand-blue">
                  <Icon name={item.icon} className="!text-[19px]" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[13.5px] font-semibold text-on-surface">{t(item.title)}</span>
                  <span className="block truncate text-[12.5px] text-on-surface-variant">{t(item.body)}</span>
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-4 flex flex-col-reverse gap-3 border-t border-border pt-4 md:mt-7 md:flex-row md:gap-4 md:pt-5 md:items-center md:justify-between">
            <p className="text-[12px] text-on-surface-variant md:text-[13px]">{t('footer.rights', { year: new Date().getFullYear(), company: COMPANY.name })}</p>
            <nav aria-label={t('footer.linksLabel')}>
              <ul className="flex flex-wrap gap-x-5 gap-y-2 text-[13px] md:gap-x-6 md:text-[13.5px] font-medium text-on-surface-variant">
                {LINKS.map(([href, key]) => (
                  <li key={href}>
                    <Link href={href} className="footer-link hover:text-brand-blue">{t(key)}</Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        </div>
      </div>
      {/* Room for the phone tab bar (and the iPhone home indicator). */}
      <div className="h-6 md:h-8" />
      <div className="tabbar-spacer md:hidden" aria-hidden="true" />
    </footer>
  );
}
