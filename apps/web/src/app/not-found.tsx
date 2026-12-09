import Link from 'next/link';
import { Icon } from '@/components/ui';

export default function NotFound() {
  return (
    <div className="mx-auto max-w-[1280px] px-4 py-20 md:px-8">
      <div className="mx-auto max-w-lg rounded-lg bg-surface-container-lowest p-10 text-center shadow-card">
        <Icon name="travel_explore" className="!text-[44px] text-outline" />
        <h1 className="mt-3 text-headline-md text-primary">Page not found</h1>
        <p className="mt-2 text-body-md text-on-surface-variant">This page doesn&apos;t exist or the product is no longer available.</p>
        <div className="mt-6 flex justify-center gap-2">
          <Link href="/" className="rounded bg-secondary-container px-4 py-2 text-label-lg text-on-secondary-container">Home</Link>
          <Link href="/categories" className="rounded bg-surface-container px-4 py-2 text-label-lg text-primary">Browse categories</Link>
        </div>
      </div>
    </div>
  );
}
