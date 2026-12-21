import type { CategorySummaryDto } from '@bossone/shared';
import type { Metadata } from 'next';
import { CategoriesView } from '@/components/views/categories-view';
import { LoadError } from '@/components/views/page-states';
import { serverGet } from '@/lib/server-api';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Shop by Category' };

export default async function CategoriesPage() {
  let categories: CategorySummaryDto[];
  try {
    categories = await serverGet<CategorySummaryDto[]>('/catalogue/categories');
  } catch (e) {
    return <LoadError message={(e as Error).message} />;
  }
  return <CategoriesView categories={categories} />;
}
