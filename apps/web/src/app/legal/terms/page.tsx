import type { Metadata } from 'next';
import { LegalView } from '@/components/views/legal-view';

export const metadata: Metadata = { title: 'Terms of Supply' };

export default function TermsPage() {
  return <LegalView page="terms" />;
}
