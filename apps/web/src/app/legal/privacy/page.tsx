import type { Metadata } from 'next';
import { LegalView } from '@/components/views/legal-view';

export const metadata: Metadata = { title: 'Privacy Policy' };

export default function PrivacyPage() {
  return <LegalView page="privacy" />;
}
