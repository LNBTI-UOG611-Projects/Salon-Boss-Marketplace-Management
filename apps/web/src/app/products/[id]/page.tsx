import type { Paginated, ProductDto } from '@bossone/shared';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LoadError } from '@/components/views/page-states';
import { ProductDetailView } from '@/components/views/product-detail-view';
import { ServerApiError, serverGet } from '@/lib/server-api';

export const dynamic = 'force-dynamic';

type Params = Promise<{ id: string }>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function load(id: string): Promise<ProductDto | null> {
  if (!UUID.test(id)) return null;
  try {
    return await serverGet<ProductDto>(`/products/${id}`);
  } catch (e) {
    if (e instanceof ServerApiError && (e.status === 404 || e.status === 400)) return null;
    throw e;
  }
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  const product = await load(id).catch(() => null);
  return { title: product ? `${product.name}${product.brand ? ` - ${product.brand.name}` : ''}` : 'Product' };
}

/** G06 - Product details: gallery, wholesale price, MOQ, volume tiers, quantity and related products. */
export default async function ProductPage({ params }: { params: Params }) {
  const { id } = await params;
  let product: ProductDto | null;
  try {
    product = await load(id);
  } catch (e) {
    return <LoadError message={(e as Error).message} />;
  }
  if (!product) notFound();

  let related: ProductDto[] = [];
  if (product.category) {
    try {
      const page = await serverGet<Paginated<ProductDto>>(`/products?category=${encodeURIComponent(product.category.slug)}&pageSize=5`);
      related = page.items.filter((p) => p.id !== product.id).slice(0, 4);
    } catch {
      // related products are optional
    }
  }
  return <ProductDetailView product={product} related={related} />;
}
