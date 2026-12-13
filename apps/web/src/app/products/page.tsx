import type { Paginated, ProductDto, ProductFacetsDto } from '@bossone/shared';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoadError } from '@/components/views/page-states';
import { ShopAllView } from '@/components/views/shop-all-view';
import { shopApiQuery } from '@/lib/shop-query';
import { serverGet } from '@/lib/server-api';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Shop all products' };

type Search = Promise<Record<string, string | string[] | undefined>>;

const KEYS = ['q', 'cat', 'brand', 'min', 'max', 'stock', 'sort', 'page', 'per'];

/** Shop All Products (H15), also the results page for the header search box. */
export default async function ProductsPage({ searchParams }: { searchParams: Search }) {
  const search = await searchParams;
  const params = new URLSearchParams();
  for (const key of KEYS) {
    const v = search[key];
    const value = Array.isArray(v) ? v[0] : v;
    if (value) params.set(key, value.slice(0, 300));
  }
  // Old links used ?category= and ?inStock=true.
  const legacyCategory = typeof search.category === 'string' ? search.category : null;
  if (legacyCategory && !params.get('cat')) params.set('cat', legacyCategory);
  if (search.inStock === 'true' && !params.get('stock')) params.set('stock', 'in');

  const apiQuery = shopApiQuery(params);
  const facetQuery = new URLSearchParams(apiQuery);
  ['page', 'pageSize', 'sort'].forEach((k) => facetQuery.delete(k));

  let products: Paginated<ProductDto>;
  let facets: ProductFacetsDto;
  try {
    [products, facets] = await Promise.all([
      serverGet<Paginated<ProductDto>>(`/products?${apiQuery}`),
      serverGet<ProductFacetsDto>(`/products/facets?${facetQuery.toString()}`),
    ]);
  } catch (e) {
    return <LoadError message={(e as Error).message} />;
  }

  return (
    <Suspense>
      {/* Keyed by the query: a new search from the header loads fresh results. */}
      <ShopAllView key={apiQuery} initialProducts={products} initialFacets={facets} />
    </Suspense>
  );
}
