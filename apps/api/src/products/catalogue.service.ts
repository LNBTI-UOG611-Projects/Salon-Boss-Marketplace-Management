import { Injectable, NotFoundException } from '@nestjs/common';
import {
  brandLetter,
  brandMonogram,
  type BrandDetailDto,
  type BrandListDto,
  type BrandSummaryDto,
  type CategoryDetailDto,
  type CategorySummaryDto,
  type HomeDto,
} from '@bossone/shared';
import type { Brand, Category, Prisma } from '@prisma/client';
import { BRAND_FILES_BUCKET, PRODUCT_IMAGES_BUCKET, StorageService } from '../common/storage/storage.service';
import { PrismaService } from '../prisma/prisma.service';
import { ProductsService, VISIBLE } from './products.service';

/**
 * Read-only catalogue for guests and customers: home page, categories and brands.
 * All counts include only products customers can see (approved and priced).
 */
@Injectable()
export class CatalogueService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly products: ProductsService,
  ) {}

  async home(): Promise<HomeDto> {
    const [categories, brands, allBrands, featuredProducts, newArrivals] = await Promise.all([
      this.categories(),
      this.brands({ featuredOnly: true }),
      this.brands({}),
      this.products.featured(8),
      this.products.newest(8),
    ]);
    const withProducts = allBrands.items.filter((b) => b.productCount > 0);
    const stats = {
      products: withProducts.reduce((sum, b) => sum + b.productCount, 0),
      brands: withProducts.length,
    };
    return { categories, featuredBrands: brands.items.slice(0, 8), featuredProducts, newArrivals, stats };
  }

  /* ---------------- Categories ---------------- */

  /** Top-level categories with product counts (including subcategories) and their top brands. */
  async categories(): Promise<CategorySummaryDto[]> {
    const all = await this.prisma.category.findMany({ where: { customerVisible: true }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] });
    const stats = await this.categoryStats();
    return all.filter((c) => !c.parentId).map((c) => this.toCategorySummary(c, all, stats));
  }

  async category(slug: string): Promise<CategoryDetailDto> {
    const all = await this.prisma.category.findMany({ where: { customerVisible: true }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] });
    const category = all.find((c) => c.slug === slug);
    if (!category) throw new NotFoundException('Category not found');
    const stats = await this.categoryStats();
    const summary = this.toCategorySummary(category, all, stats);
    const ids = [category.id, ...all.filter((c) => c.parentId === category.id).map((c) => c.id)];

    const brandRows = await this.prisma.product.groupBy({
      by: ['brandId'],
      where: { ...VISIBLE, categoryId: { in: ids }, brandId: { not: null } },
      _count: { _all: true },
    });
    const brands = await this.prisma.brand.findMany({
      where: { id: { in: brandRows.map((b) => b.brandId!) } },
      select: { id: true, name: true, slug: true },
    });
    const parent = category.parentId ? all.find((c) => c.id === category.parentId) : null;

    return {
      ...summary,
      parent: parent ? { name: parent.name, slug: parent.slug } : null,
      subcategories: all
        .filter((c) => c.parentId === category.id)
        .map((c) => ({ name: c.name, slug: c.slug, icon: c.icon, productCount: stats.counts.get(c.id) ?? 0 })),
      brands: brands
        .map((b) => ({ name: b.name, slug: b.slug, productCount: brandRows.find((r) => r.brandId === b.id)?._count._all ?? 0 }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    };
  }

  /* ---------------- Brands ---------------- */

  async brands(
    opts: { q?: string; specialty?: string; letter?: string; category?: string; featuredOnly?: boolean } = {},
  ): Promise<BrandListDto> {
    const [all, counts, brandCats] = await Promise.all([
      this.prisma.brand.findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] }),
      this.brandCounts(),
      this.brandCategories(),
    ]);
    const q = opts.q?.trim().toLowerCase();

    const items = all
      .filter((b) => !opts.featuredOnly || b.featured)
      .filter((b) => !opts.specialty || b.specialty === opts.specialty)
      .filter((b) => !opts.letter || brandLetter(b.name) === opts.letter.toUpperCase())
      .filter((b) => !opts.category || (brandCats.byBrand.get(b.id) ?? []).some((c) => c.slug === opts.category))
      .filter(
        (b) =>
          !q ||
          [b.name, b.specialty, b.description, ...b.featureTags].some((t) => t?.toLowerCase().includes(q)),
      )
      .map((b) => this.toBrandSummary(b, counts.get(b.id) ?? 0, brandCats.byBrand.get(b.id)));

    return {
      items,
      letters: [...new Set<string>(all.map((b) => brandLetter(b.name)))].sort(),
      specialties: [...new Set<string>(all.map((b) => b.specialty).filter((s): s is string => !!s))],
      categories: brandCats.topLevel
        .map((c) => ({
          name: c.name,
          slug: c.slug,
          icon: c.icon,
          brandCount: all.filter((b) => (brandCats.byBrand.get(b.id) ?? []).some((x) => x.id === c.id)).length,
        }))
        .filter((c) => c.brandCount > 0),
      total: items.length,
    };
  }

  async brand(slug: string): Promise<BrandDetailDto> {
    const brand = await this.prisma.brand.findUnique({ where: { slug } });
    if (!brand) throw new NotFoundException('Brand not found');
    const [count, brandCats] = await Promise.all([
      this.prisma.product.count({ where: { ...VISIBLE, brandId: brand.id } }),
      this.brandCategories(),
    ]);
    return {
      ...this.toBrandSummary(brand, count, brandCats.byBrand.get(brand.id)),
      highlights: brand.highlights,
      partnerBadges: brand.partnerBadges,
      specSheetUrl: brand.specSheetPath ? this.storage.publicUrl(BRAND_FILES_BUCKET, brand.specSheetPath) : null,
      specSheetNote: brand.specSheetNote,
    };
  }

  /** Brand cards for the given brand ids, in the order given (personalised home). */
  async brandSummaries(ids: string[]): Promise<BrandSummaryDto[]> {
    if (ids.length === 0) return [];
    const [rows, counts, brandCats] = await Promise.all([
      this.prisma.brand.findMany({ where: { id: { in: ids } } }),
      this.brandCounts(),
      this.brandCategories(),
    ]);
    return ids
      .map((id) => rows.find((b) => b.id === id))
      .filter((b): b is Brand => !!b)
      .map((b) => this.toBrandSummary(b, counts.get(b.id) ?? 0, brandCats.byBrand.get(b.id)));
  }

  /* ---------------- Helpers ---------------- */

  private async categoryStats() {
    const [counts, pairs] = await Promise.all([
      this.prisma.product.groupBy({ by: ['categoryId'], where: VISIBLE, _count: { _all: true } }),
      this.prisma.product.groupBy({
        by: ['categoryId', 'brandId'],
        where: { ...VISIBLE, brandId: { not: null } },
        _count: { _all: true },
      }),
    ]);
    // Short names for the "L'ORÉAL • GOLDWELL • SCHWARZKOPF" line: the brand wordmark or its first word.
    const brandNames = new Map(
      (await this.prisma.brand.findMany({ select: { id: true, name: true, wordmark: true } })).map((b) => [
        b.id,
        b.wordmark ?? b.name.split(' ')[0],
      ]),
    );
    return {
      counts: new Map(counts.map((c) => [c.categoryId!, c._count._all])),
      pairs: pairs.map((p) => ({ categoryId: p.categoryId!, brand: brandNames.get(p.brandId!) ?? '', count: p._count._all })),
    };
  }

  private toCategorySummary(
    c: Category,
    all: Category[],
    stats: Awaited<ReturnType<CatalogueService['categoryStats']>>,
  ): CategorySummaryDto {
    const ids = new Set([c.id, ...all.filter((x) => x.parentId === c.id).map((x) => x.id)]);
    const productCount = [...ids].reduce((sum, id) => sum + (stats.counts.get(id) ?? 0), 0);
    const byBrand = new Map<string, number>();
    for (const p of stats.pairs) if (ids.has(p.categoryId)) byBrand.set(p.brand, (byBrand.get(p.brand) ?? 0) + p.count);
    const topBrands = [...byBrand.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 3).map(([n]) => n);
    return {
      id: c.id,
      name: c.name,
      slug: c.slug,
      groupName: c.groupName,
      icon: c.icon,
      shortDescription: c.shortDescription,
      description: c.description,
      badge: c.badge,
      imageUrl: c.imagePath ? this.storage.publicUrl(PRODUCT_IMAGES_BUCKET, c.imagePath) : null,
      productCount,
      topBrands,
    };
  }

  private async brandCounts(): Promise<Map<string, number>> {
    const rows = await this.prisma.product.groupBy({
      by: ['brandId'],
      where: { ...VISIBLE, brandId: { not: null } } satisfies Prisma.ProductWhereInput,
      _count: { _all: true },
    });
    return new Map(rows.map((r) => [r.brandId!, r._count._all]));
  }

  /** Top-level categories each brand has visible products in (a subcategory counts for its parent). */
  private async brandCategories() {
    const [cats, pairs] = await Promise.all([
      this.prisma.category.findMany({ where: { customerVisible: true }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] }),
      this.prisma.product.groupBy({
        by: ['brandId', 'categoryId'],
        where: { ...VISIBLE, brandId: { not: null } },
      }),
    ]);
    const topLevel = cats.filter((c) => !c.parentId);
    const topOf = (id: string | null) => {
      const c = cats.find((x) => x.id === id);
      if (!c) return null;
      return c.parentId ? (topLevel.find((t) => t.id === c.parentId) ?? null) : c;
    };
    const byBrand = new Map<string, Category[]>();
    for (const p of pairs) {
      const top = topOf(p.categoryId);
      if (!top || !p.brandId) continue;
      const list = byBrand.get(p.brandId) ?? [];
      if (!list.some((c) => c.id === top.id)) list.push(top);
      byBrand.set(p.brandId, list);
    }
    for (const list of byBrand.values()) list.sort((a, b) => a.sortOrder - b.sortOrder);
    return { topLevel, byBrand };
  }

  private toBrandSummary(b: Brand, productCount: number, categories: Category[] = []): BrandSummaryDto {
    return {
      id: b.id,
      name: b.name,
      slug: b.slug,
      monogram: brandMonogram(b.name),
      wordmark: b.wordmark ?? b.name.split(' ')[0].toUpperCase(),
      wordmarkSub: b.wordmarkSub ?? b.name,
      specialty: b.specialty,
      cardTag: b.cardTag,
      tagline: b.tagline,
      description: b.description,
      featureTags: b.featureTags,
      tileStyle: (['DARK', 'NAVY', 'LIGHT'].includes(b.tileStyle) ? b.tileStyle : 'DARK') as BrandSummaryDto['tileStyle'],
      featured: b.featured,
      productCount,
      logoUrl: b.logoPath ? this.storage.publicUrl(BRAND_FILES_BUCKET, b.logoPath) : null,
      partnerBadge: b.partnerBadges[0] ?? null,
      categories: categories.map((c) => c.name),
    };
  }
}
