import type { CategoryDetailDto, Paginated, ProductDto } from '@bossone/shared';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ListingView } from '@/components/views/listing-view';
import { LoadError } from '@/components/views/page-states';
import { LISTING_FILTERS, ServerApiError, pickParams, productsPath, serverGet } from '@/lib/server-api';

export const dynamic = 'force-dynamic';

type Params = Promise<{ slug: string }>;
type Search = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  try {
    const c = await serverGet<CategoryDetailDto>(`/catalogue/categories/${encodeURIComponent(slug)}`);
    return { title: `${c.name} Products`, description: c.description ?? undefined };
  } catch {
    return { title: 'Products' };
  }
}

/** Product listing for one category (and its subcategories). */
export default async function CategoryListingPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { slug } = await params;
  const search = await searchParams;
  const filters = pickParams(search, LISTING_FILTERS);
  filters.set('category', slug);
  const page = pickParams(search, ['page']).get('page');

  let category: CategoryDetailDto;
  let products: Paginated<ProductDto>;
  try {
    [category, products] = await Promise.all([
      serverGet<CategoryDetailDto>(`/catalogue/categories/${encodeURIComponent(slug)}`),
      serverGet<Paginated<ProductDto>>(productsPath(filters, page)),
    ]);
  } catch (e) {
    if (e instanceof ServerApiError && e.status === 404) notFound();
    return <LoadError message={(e as Error).message} />;
  }

  return (
    <ListingView
      category={category}
      products={products}
      query={filters.toString()}
      title={`${category.name} Products`}
      description={category.description ?? ''}
    />
  );
}
