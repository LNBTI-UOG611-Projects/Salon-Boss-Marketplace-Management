import type { BrandDetailDto, Paginated, ProductDto } from '@bossone/shared';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BrandStoreView } from '@/components/views/brand-store-view';
import { LoadError } from '@/components/views/page-states';
import { LISTING_FILTERS, ServerApiError, pickParams, productsPath, serverGet } from '@/lib/server-api';

export const dynamic = 'force-dynamic';

type Params = Promise<{ slug: string }>;
type Search = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  try {
    const b = await serverGet<BrandDetailDto>(`/catalogue/brands/${encodeURIComponent(slug)}`);
    return { title: `${b.name} Brand Store`, description: b.description ?? undefined };
  } catch {
    return { title: 'Brand store' };
  }
}

/** A brand's store page with its products. */
export default async function BrandStorePage({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { slug } = await params;
  const search = await searchParams;
  const filters = pickParams(search, LISTING_FILTERS.filter((k) => k !== 'brand'));
  filters.set('brand', slug);
  const page = pickParams(search, ['page']).get('page');

  let brand: BrandDetailDto;
  let products: Paginated<ProductDto>;
  try {
    [brand, products] = await Promise.all([
      serverGet<BrandDetailDto>(`/catalogue/brands/${encodeURIComponent(slug)}`),
      serverGet<Paginated<ProductDto>>(productsPath(filters, page)),
    ]);
  } catch (e) {
    if (e instanceof ServerApiError && e.status === 404) notFound();
    return <LoadError message={(e as Error).message} />;
  }

  return <BrandStoreView brand={brand} products={products} query={filters.toString()} />;
}
