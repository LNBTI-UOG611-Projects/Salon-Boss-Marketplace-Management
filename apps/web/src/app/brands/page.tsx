import type { BrandListDto } from '@bossone/shared';
import type { Metadata } from 'next';
import { BrandsView } from '@/components/views/brands-view';
import { LoadError } from '@/components/views/page-states';
import { serverGet } from '@/lib/server-api';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Explore Professional Brands' };

export default async function BrandsPage() {
  let data: BrandListDto;
  try {
    data = await serverGet<BrandListDto>('/catalogue/brands');
  } catch (e) {
    return <LoadError message={(e as Error).message} />;
  }
  return <BrandsView data={data} />;
}
