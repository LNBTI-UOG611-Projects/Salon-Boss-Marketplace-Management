import type { Metadata, Viewport } from 'next';
import { Inter, Noto_Sans_Sinhala, Playfair_Display, Plus_Jakarta_Sans, Space_Grotesk } from 'next/font/google';
import { ShopProvider } from '@/components/shop-context';
import { ShopDrawer } from '@/components/shop-drawer';
import { CompareTray } from '@/components/compare';
import { CustomerOnly, WorkspaceTypography } from '@/components/customer-chrome';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { SkipLink } from '@/components/skip-link';
import { MobileTabBar } from '@/components/mobile-tab-bar';
import { MotionLayer } from '@/components/motion';
import { Backdrop, themeScript } from '@/components/theme';
import { I18nProvider } from '@/i18n/provider';
import { getLocale } from '@/i18n/server';
import './globals.css';

const body = Plus_Jakarta_Sans({ subsets: ['latin'], variable: '--font-body', display: 'swap' });
const referenceBody = Inter({ subsets: ['latin'], variable: '--font-reference-body', display: 'swap' });
const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });
const referenceHeading = Playfair_Display({ subsets: ['latin'], weight: ['500', '600', '700'], variable: '--font-reference-heading', display: 'swap' });
const heading = Space_Grotesk({ subsets: ['latin'], weight: ['500', '600', '700'], variable: '--font-heading', display: 'swap' });
// Sinhala glyphs: used automatically for Sinhala characters (see --font-sans in globals.css).
const sinhala = Noto_Sans_Sinhala({ subsets: ['sinhala'], weight: ['400', '500', '600', '700'], variable: '--font-sinhala', display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'Bossඕනේ LK - Wholesale salon & spa supplies', template: '%s | Bossඕනේ LK' },
  description: 'B2B wholesale marketplace for salons, spas and beauty professionals in Sri Lanka.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // Lets the bottom tab bar sit above the iPhone home indicator (safe-area insets).
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f3f6ff' },
    { media: '(prefers-color-scheme: dark)', color: '#0b1220' },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  return (
    // suppressHydrationWarning: the theme script adds the "dark" class before React loads.
    <html
      lang={locale}
      className={`${body.variable} ${heading.variable} ${sinhala.variable} ${referenceBody.variable} ${inter.variable} ${referenceHeading.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="flex min-h-screen flex-col">
        <Backdrop />
        <MotionLayer />
        <I18nProvider initialLocale={locale}>
          <SkipLink />
          <ShopProvider>
            <WorkspaceTypography>
              <CustomerOnly>
                <SiteHeader />
              </CustomerOnly>
              {/* tabIndex -1: without it some browsers move the viewport but not focus. */}
              <main id="main" tabIndex={-1} className="flex-1">
                {children}
              </main>
              <CustomerOnly>
                <SiteFooter />
                <ShopDrawer />
                <CompareTray />
                <MobileTabBar />
              </CustomerOnly>
            </WorkspaceTypography>
          </ShopProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
