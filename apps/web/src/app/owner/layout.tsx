import type { Metadata } from 'next';
import { OwnerShell } from '@/components/owner/shell';

export const metadata: Metadata = {
  title: 'Owner workspace',
  // Internal tool: keep it out of search engines.
  robots: { index: false, follow: false },
};

export default function OwnerLayout({ children }: { children: React.ReactNode }) {
  return <OwnerShell>{children}</OwnerShell>;
}
