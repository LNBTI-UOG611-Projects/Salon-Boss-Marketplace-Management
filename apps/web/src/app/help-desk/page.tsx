import type { Metadata } from 'next';
import { PublishedArticles } from '@/components/published-content';
import { HelpCentreView } from '@/components/views/help-centre-view';

export const metadata: Metadata = { title: 'Customer Help Centre' };

/** Customer Help Centre (H09). Open to everyone; contacting the team needs a customer account. */
export default function HelpDeskPage() {
  return (
    <>
      <HelpCentreView />
      {/* Articles the Owner approved and published (nothing shows until one is published). */}
      <PublishedArticles />
    </>
  );
}
