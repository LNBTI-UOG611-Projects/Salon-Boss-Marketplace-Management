import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  PRICE_BRACKETS,
  canEditProduct,
  nextProductStatus,
  LOW_STOCK_QTY,
  type Paginated,
  type ProductAction,
  type ProductFacetsDto,
  type ProductDto,
  type ProductStatus,
} from '@bossone/shared';
import { Prisma, ProductStatus as DbProductStatus } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { PRODUCT_IMAGES_BUCKET, StorageService } from '../common/storage/storage.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import type {
  CreateProductDto,
  ListProductsQuery,
  ManageProductsQuery,
  SetPriceDto,
  UpdateProductDto,
} from './dto';

export const productInclude = {
  brand: { select: { id: true, name: true, slug: true } },
  category: { select: { id: true, name: true, slug: true, customerVisible: true } },
  variants: { orderBy: { createdAt: 'asc' }, include: { priceTiers: { orderBy: { minQty: 'asc' } } } },
  images: { orderBy: { sortOrder: 'asc' } },
} satisfies Prisma.ProductInclude;

export type ProductRecord = Prisma.ProductGetPayload<{ include: typeof productInclude }>;

/**
 * What customers may see: active, priced, not hidden by the Owner, in a category shown to customers.
 * The storefront sells professional hair products only, so other categories stay hidden.
 */
export const VISIBLE: Prisma.ProductWhereInput = {
  status: DbProductStatus.ACTIVE,
  listPrice: { not: null },
  customerVisible: true,
  category: { customerVisible: true },
};

/** Same rule as VISIBLE for a loaded product (include its category's customerVisible flag). */
export function onStorefront(p: { status: string; customerVisible: boolean; category?: { customerVisible: boolean } | null }): boolean {
  return p.status === DbProductStatus.ACTIVE && p.customerVisible && !!p.category?.customerVisible;
}

/** In stock, but at least one sellable variant is running low. */
const LOW_STOCK: Prisma.ProductWhereInput = {
  inStock: true,
  variants: { some: { isActive: true, price: { not: null }, availableQty: { gt: 0, lte: LOW_STOCK_QTY } } },
};

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly storage: StorageService,
    private readonly notifications: NotificationsService,
  ) {}

  /* ---------------- Customer-facing catalogue ---------------- */

  async listForCustomers(query: ListProductsQuery): Promise<Paginated<ProductDto>> {
    const where: Prisma.ProductWhereInput = { AND: [VISIBLE, await this.filters(query)] };
    return this.paginate(where, query, true);
  }

  async getForCustomers(id: string): Promise<ProductDto> {
    const product = await this.prisma.product.findFirst({ where: { id, ...VISIBLE }, include: productInclude });
    if (!product) throw new NotFoundException('Product not found');
    return this.toDto(product, true);
  }

  async featured(limit = 4): Promise<ProductDto[]> {
    const rows = await this.prisma.product.findMany({
      where: { ...VISIBLE, featured: true },
      include: productInclude,
      orderBy: [{ inStock: 'desc' }, { createdAt: 'asc' }],
      take: limit,
    });
    return rows.map((r) => this.toDto(r, true));
  }

  /** Newest approved, priced products (home "New arrivals"). */
  async newest(limit = 8): Promise<ProductDto[]> {
    const rows = await this.prisma.product.findMany({
      where: VISIBLE,
      include: productInclude,
      orderBy: [{ createdAt: 'desc' }],
      take: limit,
    });
    return rows.map((p) => this.toDto(p, true));
  }

  /* ---------------- Staff management ---------------- */

  async listForStaff(query: ManageProductsQuery): Promise<Paginated<ProductDto>> {
    const where: Prisma.ProductWhereInput = {
      AND: [await this.filters(query), query.status ? { status: query.status as DbProductStatus } : {}],
    };
    return this.paginate(where, query, false);
  }

  async getForStaff(id: string): Promise<ProductDto> {
    return this.toDto(await this.findOrThrow(id), false);
  }

  async create(dto: CreateProductDto, actorId: string): Promise<ProductDto> {
    const skus = dto.variants.map((v) => v.sku);
    if (new Set(skus).size !== skus.length) {
      throw new BadRequestException('Variant SKUs must be unique');
    }
    try {
      const product = await this.prisma.$transaction(async (tx) => {
        const created = await tx.product.create({
          data: {
            sku: dto.sku,
            name: dto.name,
            description: dto.description,
            brandId: dto.brandId,
            categoryId: dto.categoryId,
            createdById: actorId,
            variants: {
              create: dto.variants.map((v) => ({ sku: v.sku, name: v.name, attributes: v.attributes ?? {} })),
            },
          },
          include: productInclude,
        });
        await this.audit.record(
          {
            actorId,
            action: 'product.create',
            entityType: 'Product',
            entityId: created.id,
            newValues: { sku: created.sku, name: created.name, status: created.status },
          },
          tx,
        );
        return created;
      });
      return this.toDto(product, false);
    } catch (err) {
      throw translateUniqueError(err, 'A product or variant with this SKU already exists');
    }
  }

  async update(id: string, dto: UpdateProductDto, actorId: string): Promise<ProductDto> {
    const existing = await this.findOrThrow(id);
    if (!canEditProduct(existing.status as ProductStatus)) {
      throw new ConflictException(`A ${existing.status} product cannot be edited`);
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      const product = await tx.product.update({ where: { id }, data: dto, include: productInclude });
      await this.audit.record(
        {
          actorId,
          action: 'product.update',
          entityType: 'Product',
          entityId: id,
          oldValues: pick(existing, Object.keys(dto)),
          newValues: { ...dto },
        },
        tx,
      );
      return product;
    });
    return this.toDto(updated, false);
  }

  /** submit / approve / reject / discontinue (Workflow 02). */
  async transition(
    id: string,
    action: Exclude<ProductAction, 'edit'>,
    actorId: string,
    reason?: string,
  ): Promise<ProductDto> {
    const existing = await this.findOrThrow(id);
    const from = existing.status as ProductStatus;
    const to = nextProductStatus(from, action);
    if (!to) throw new ConflictException(`Cannot ${action} a product that is ${from}`);

    const isReview = action === 'approve' || action === 'reject';
    const updated = await this.prisma.$transaction(async (tx) => {
      // Conditional update: fails if someone else changed the status in the meantime.
      const result = await tx.product.updateMany({
        where: { id, status: from as DbProductStatus },
        data: {
          status: to as DbProductStatus,
          ...(isReview ? { reviewedById: actorId, reviewedAt: new Date() } : {}),
          ...(action === 'reject' ? { rejectionReason: reason } : {}),
          ...(action === 'approve' ? { rejectionReason: null } : {}),
        },
      });
      if (result.count === 0) throw new ConflictException('The product status changed. Reload and try again.');
      await this.audit.record(
        {
          actorId,
          action: `product.${action}`,
          entityType: 'Product',
          entityId: id,
          oldValues: { status: from },
          newValues: { status: to, ...(reason ? { reason } : {}) },
        },
        tx,
      );
      return tx.product.findUniqueOrThrow({ where: { id }, include: productInclude });
    });
    return this.toDto(updated, false);
  }

  /** Accountant sets the selling price. Every change is kept in price_history. */
  async setPrice(productId: string, variantId: string, dto: SetPriceDto, actorId: string): Promise<ProductDto> {
    const product = await this.findOrThrow(productId);
    if (product.status === DbProductStatus.DISCONTINUED) {
      throw new ConflictException('Cannot price a discontinued product');
    }
    const variant = product.variants.find((v) => v.id === variantId);
    if (!variant) throw new NotFoundException('Variant not found');

    const newPrice = new Prisma.Decimal(dto.price);
    if (newPrice.lte(0)) throw new BadRequestException('Price must be greater than zero');

    await this.prisma.$transaction(async (tx) => {
      await tx.productVariant.update({ where: { id: variantId }, data: { price: newPrice } });
      await tx.priceHistory.create({
        data: { variantId, oldPrice: variant.price, newPrice, changedById: actorId, reason: dto.reason },
      });
      await this.audit.record(
        {
          actorId,
          action: 'pricing.set',
          entityType: 'ProductVariant',
          entityId: variantId,
          oldValues: { price: variant.price?.toFixed(2) ?? null },
          newValues: { price: newPrice.toFixed(2) },
        },
        tx,
      );
      await this.refreshSummary(productId, tx);
    });
    return this.getForStaff(productId);
  }

  /**
   * Recalculates the product's listPrice / minMoq / inStock from its active variants.
   * Call this whenever a variant's price, MOQ, availability or active flag changes
   * (pricing, inventory and availability modules).
   */
  async refreshSummary(productId: string, tx: Prisma.TransactionClient = this.prisma) {
    const variants = await tx.productVariant.findMany({ where: { productId, isActive: true } });
    const priced = variants.filter((v) => v.price !== null);
    const listPrice = priced.length
      ? priced.reduce((min, v) => (v.price!.lt(min) ? v.price! : min), priced[0].price!)
      : null;
    const inStock = priced.some((v) => v.availableQty > 0);
    const before = await tx.product.findUnique({ where: { id: productId }, select: { inStock: true, status: true, name: true } });
    await tx.product.update({
      where: { id: productId },
      data: {
        listPrice,
        minMoq: priced.length ? Math.min(...priced.map((v) => v.moq)) : 1,
        inStock,
      },
    });
    // Back in stock: tell the customers who asked on their wishlist (once each).
    if (before && !before.inStock && inStock && before.status === DbProductStatus.ACTIVE && listPrice) {
      const watchers = await tx.wishlistItem.findMany({ where: { productId, notifyRestock: true }, select: { userId: true } });
      for (const w of watchers) {
        await this.notifications.notify(w.userId, 'PRODUCT_BACK_IN_STOCK', { productId, productName: before.name, price: listPrice.toFixed(2) }, tx);
      }
      if (watchers.length) await tx.wishlistItem.updateMany({ where: { productId, notifyRestock: true }, data: { notifyRestock: false } });
    }
  }

  /* ---------------- Helpers ---------------- */

  /**
   * Builds the WHERE clause for search, categories (with subcategories), brands, price and stock filters.
   * `omit` leaves one filter out, so the Shop All sidebar can count what each option would give.
   */
  private async filters(query: ListProductsQuery, omit?: 'categories' | 'brands' | 'stock'): Promise<Prisma.ProductWhereInput> {
    const and: Prisma.ProductWhereInput[] = [];
    if (query.q?.trim()) {
      const q = query.q.trim();
      and.push({
        OR: [
          { name: { contains: q, mode: 'insensitive' } },
          { sku: { contains: q, mode: 'insensitive' } },
          { summary: { contains: q, mode: 'insensitive' } },
          { brand: { name: { contains: q, mode: 'insensitive' } } },
          { variants: { some: { sku: { contains: q, mode: 'insensitive' } } } },
        ],
      });
    }
    const categorySlugs = omit === 'categories' ? [] : [...(query.category ? [query.category] : []), ...(query.categories ?? [])];
    if (categorySlugs.length) {
      const found = await this.prisma.category.findMany({
        where: { slug: { in: categorySlugs } },
        select: { id: true, children: { select: { id: true } } },
      });
      // Unknown slugs -> no results (rather than ignoring the filter).
      const ids = found.flatMap((c) => [c.id, ...c.children.map((x) => x.id)]);
      and.push({ categoryId: { in: ids } });
    }
    const brandSlugs = omit === 'brands' ? [] : [...(query.brand ? [query.brand] : []), ...(query.brands ?? [])];
    if (brandSlugs.length) and.push({ brand: { slug: { in: brandSlugs } } });
    if (omit !== 'stock') {
      if (query.inStock || query.stock === 'in') and.push({ inStock: true });
      if (query.stock === 'low') and.push(LOW_STOCK);
      if (query.stock === 'out') and.push({ inStock: false });
    }
    if (query.price) {
      const bracket = PRICE_BRACKETS.find((b) => b.value === query.price)!;
      and.push({ listPrice: { gte: bracket.min, ...(bracket.max !== null ? { lt: bracket.max } : {}) } });
    }
    if (query.minPrice !== undefined) and.push({ listPrice: { gte: query.minPrice } });
    if (query.maxPrice !== undefined) and.push({ listPrice: { lte: query.maxPrice } });
    return and.length ? { AND: and } : {};
  }

  /** Counts for the Shop All sidebar (H15). Each group's counts apply every other active filter. */
  async facets(query: ListProductsQuery): Promise<ProductFacetsDto> {
    const [withoutCategories, withoutBrands, withoutStock] = await Promise.all([
      this.filters(query, 'categories'),
      this.filters(query, 'brands'),
      this.filters(query, 'stock'),
    ]);
    const [categoryRows, allCategories, brandRows, all, inStock, low, out, price] = await Promise.all([
      this.prisma.product.groupBy({ by: ['categoryId'], where: { AND: [VISIBLE, withoutCategories] }, _count: { _all: true } }),
      this.prisma.category.findMany({ where: { customerVisible: true }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], select: { id: true, parentId: true, slug: true, name: true, icon: true } }),
      this.prisma.product.groupBy({ by: ['brandId'], where: { AND: [VISIBLE, withoutBrands, { brandId: { not: null } }] }, _count: { _all: true } }),
      this.prisma.product.count({ where: { AND: [VISIBLE, withoutStock] } }),
      this.prisma.product.count({ where: { AND: [VISIBLE, withoutStock, { inStock: true }] } }),
      this.prisma.product.count({ where: { AND: [VISIBLE, withoutStock, LOW_STOCK] } }),
      this.prisma.product.count({ where: { AND: [VISIBLE, withoutStock, { inStock: false }] } }),
      this.prisma.product.aggregate({ where: VISIBLE, _min: { listPrice: true }, _max: { listPrice: true } }),
    ]);

    // Roll subcategory counts up into their top-level category.
    const topOf = new Map(allCategories.map((c) => [c.id, c.parentId ?? c.id]));
    const perTop = new Map<string, number>();
    for (const row of categoryRows) {
      if (!row.categoryId) continue;
      const top = topOf.get(row.categoryId) ?? row.categoryId;
      perTop.set(top, (perTop.get(top) ?? 0) + row._count._all);
    }
    const selected = new Set([...(query.categories ?? []), ...(query.category ? [query.category] : [])]);
    const categories = allCategories
      .filter((c) => !c.parentId && ((perTop.get(c.id) ?? 0) > 0 || selected.has(c.slug)))
      .map((c) => ({ slug: c.slug, name: c.name, icon: c.icon, count: perTop.get(c.id) ?? 0 }));

    const brandInfo = await this.prisma.brand.findMany({
      where: { id: { in: brandRows.map((b) => b.brandId as string) } },
      select: { id: true, slug: true, name: true },
    });
    const brandCount = new Map(brandRows.map((b) => [b.brandId as string, b._count._all]));
    const brands = brandInfo
      .map((b) => ({ slug: b.slug, name: b.name, count: brandCount.get(b.id) ?? 0 }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

    return {
      categories,
      brands,
      stock: { all, in: inStock, low, out },
      price: {
        min: Math.floor(Number(price._min.listPrice ?? 0)),
        max: Math.ceil(Number(price._max.listPrice ?? 0)),
      },
    };
  }

  private orderBy(sort: ListProductsQuery['sort']): Prisma.ProductOrderByWithRelationInput[] {
    switch (sort) {
      case 'price_asc':
        return [{ listPrice: 'asc' }, { name: 'asc' }];
      case 'price_desc':
        return [{ listPrice: 'desc' }, { name: 'asc' }];
      case 'moq_asc':
        return [{ minMoq: 'asc' }, { name: 'asc' }];
      case 'newest':
        return [{ createdAt: 'desc' }];
      default:
        // Featured: in-stock first, then featured, then name.
        return [{ inStock: 'desc' }, { featured: 'desc' }, { createdAt: 'asc' }];
    }
  }

  private async paginate(
    where: Prisma.ProductWhereInput,
    query: ListProductsQuery,
    customerView: boolean,
  ): Promise<Paginated<ProductDto>> {
    const [total, records] = await this.prisma.$transaction([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where,
        include: productInclude,
        orderBy: this.orderBy(query.sort),
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);
    return {
      items: records.map((r) => this.toDto(r, customerView)),
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  }

  private async findOrThrow(id: string): Promise<ProductRecord> {
    const product = await this.prisma.product.findUnique({ where: { id }, include: productInclude });
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }

  toDto(p: ProductRecord, customerView: boolean): ProductDto {
    const variants = p.variants
      .filter((v) => !customerView || (v.isActive && v.price !== null))
      .map((v) => ({
        id: v.id,
        sku: v.sku,
        name: v.name,
        price: v.price ? v.price.toFixed(2) : null,
        attributes: (v.attributes ?? {}) as unknown as Record<string, string>,
        moq: v.moq,
        orderIncrement: v.orderIncrement ?? 1,
        packLabel: v.packLabel,
        unitsPerPack: v.unitsPerPack ?? null,
        available: v.availableQty,
        inStock: v.availableQty > 0,
        restockNote: v.restockNote,
        tiers: v.priceTiers.map((t) => ({ minQty: t.minQty, unitPrice: t.unitPrice.toFixed(2), label: t.label })),
      }));
    return {
      id: p.id,
      sku: p.sku,
      name: p.name,
      summary: p.summary,
      description: p.description,
      status: p.status as ProductStatus,
      typeLabel: p.typeLabel,
      dispatchNote: p.dispatchNote,
      featured: p.featured,
      brand: p.brand,
      category: p.category,
      imageUrls: p.images.map((i) => this.storage.publicUrl(PRODUCT_IMAGES_BUCKET, i.storagePath)),
      variants,
      inStock: variants.some((v) => v.inStock),
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
    };
  }
}

function pick(obj: object, keys: string[]): Record<string, unknown> {
  const source = obj as Record<string, unknown>;
  return Object.fromEntries(keys.map((k) => [k, source[k] ?? null]));
}

function translateUniqueError(err: unknown, message: string): unknown {
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
    return new ConflictException(message);
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003') {
    return new BadRequestException('Unknown brand or category');
  }
  return err;
}
