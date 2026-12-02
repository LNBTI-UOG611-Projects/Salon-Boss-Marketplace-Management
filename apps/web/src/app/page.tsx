import Link from 'next/link';
import { getCatalogue } from '@/lib/catalogue';
import { ProductGrid } from '@/components/catalogue/product-grid';

export const dynamic = 'force-dynamic';

export default async function GuestHomePage() {
  const products = await getCatalogue().catch(() => null);

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b bg-white">
        <nav className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4">
          <Link href="/" className="text-xl font-bold text-blue-950">
            BOSSONE.LK
          </Link>
          <Link
            href="/login"
            className="rounded-lg bg-blue-950 px-5 py-2.5 text-sm font-semibold text-white"
          >
            Sign in
          </Link>
        </nav>
      </header>

      <section className="mx-auto max-w-7xl px-5 py-12">
        <p className="text-sm font-semibold uppercase tracking-widest text-blue-700">
          Professional Salon Marketplace
        </p>
        <h1 className="mt-3 text-3xl font-bold md:text-5xl">
          Discover professional hair products
        </h1>
        <p className="mt-4 max-w-xl text-slate-600">
          Explore salon essentials, professional brands and wholesale products.
        </p>
      </section>

      <section className="mx-auto max-w-7xl px-5 pb-12">
        <h2 className="text-2xl font-bold">Product catalogue</h2>
        <div className="mt-5">
          {products === null ? (
            <p className="rounded-xl border bg-white p-8 text-center text-slate-500">
              Catalogue temporarily unavailable. Please try again later.
            </p>
          ) : (
            <ProductGrid products={products} />
          )}
        </div>
      </section>
    </main>
  );
}
