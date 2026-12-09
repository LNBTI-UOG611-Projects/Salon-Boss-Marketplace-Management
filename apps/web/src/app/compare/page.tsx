import type { Metadata } from 'next';
import { CompareView } from '@/components/views/compare-view';

export const metadata: Metadata = { title: 'Compare products' };

/** H16 - Product comparison. Open to guests; adding to the cart asks them to sign in. */
export default function ComparePage() {
  return <CompareView />;
}
