import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { orderNumber, type CustomerHomeDto, type OrderStatus, type Paginated, type PaymentMethod, type ProductDto } from '@bossone/shared';
import type { AuthUser } from '../auth/auth-user';
import { PRODUCT_IMAGES_BUCKET, StorageService } from '../common/storage/storage.service';
import { PrismaService } from '../prisma/prisma.service';
import { CatalogueService } from '../products/catalogue.service';
import { ProductsService, VISIBLE, productInclude } from '../products/products.service';

const PICKS = 8;

/**
 * The signed-in home page (design H01), built from what the customer chose at registration:
 * interests (categories), preferred brands and regular products.
 */
@Injectable()
export class HomeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly products: ProductsService,
    private readonly catalogue: CatalogueService,
    private readonly storage: StorageService,
  ) {}

  async selectedProducts(
    user: AuthUser,
    requestedPage: number,
    query = '',
  ): Promise<Paginated<ProductDto>> {
    const page = Math.max(1, Math.min(requestedPage, 1_000_000));
    const pageSize = 24;
    const [brands, regular] = await Promise.all([
      this.prisma.customerPreferredBrand.findMany({
        where: { userId: user.id },
        select: { brandId: true },
      }),
      this.prisma.regularProduct.findMany({
        where: { userId: user.id },
        select: { productId: true },
      }),
    ]);
    const brandIds = brands.map((brand) => brand.brandId);
    const productIds = regular.map((product) => product.productId);
    if (!brandIds.length && !productIds.length) return { items: [], page, pageSize, total: 0 };

    const term = query.trim().slice(0, 160);
    const selection: Prisma.ProductWhereInput = {
      OR: [{ brandId: { in: brandIds } }, { id: { in: productIds } }],
    };
    const search: Prisma.ProductWhereInput = term
      ? {
          OR: [
            { name: { contains: term, mode: 'insensitive' } },
            { sku: { contains: term, mode: 'insensitive' } },
            { brand: { name: { contains: term, mode: 'insensitive' } } },
          ],
        }
      : {};
    const where: Prisma.ProductWhereInput = { AND: [VISIBLE, selection, search] };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where,
        include: productInclude,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return { items: rows.map((product) => this.products.toDto(product, true)), page, pageSize, total };
  }

  async home(user: AuthUser): Promise<CustomerHomeDto> {
    const [account, salon, interests, brands, regular, lastOrder] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: user.id }, select: { fullName: true } }),
      this.prisma.salon.findFirst({ where: { ownerId: user.id, archivedAt: null }, orderBy: { createdAt: 'asc' } }),
      this.prisma.customerInterest.findMany({ where: { userId: user.id }, include: { category: true } }),
      this.prisma.customerPreferredBrand.findMany({ where: { userId: user.id } }),
      this.prisma.regularProduct.findMany({ where: { userId: user.id, product: VISIBLE }, include: { product: { include: productInclude } } }),
      this.prisma.order.findFirst({ where: { userId: user.id }, orderBy: { placedAt: 'desc' }, include: { items: { take: 4 } } }),
    ]);

    const categoryIds = interests.map((i) => i.categoryId);
    // An interest in a main category also covers its subcategories.
    const children = categoryIds.length
      ? await this.prisma.category.findMany({ where: { parentId: { in: categoryIds } }, select: { id: true } })
      : [];
    const allCategories = [...categoryIds, ...children.map((c) => c.id)];
    const brandIds = brands.map((b) => b.brandId);
    const regularIds = regular.map((r) => r.productId);

    const interestFilter = [
      ...(allCategories.length ? [{ categoryId: { in: allCategories } }] : []),
      ...(brandIds.length ? [{ brandId: { in: brandIds } }] : []),
    ];
    const picks = await this.prisma.product.findMany({
      where: { AND: [VISIBLE, { id: { notIn: regularIds } }, interestFilter.length ? { OR: interestFilter } : {}] },
      include: productInclude,
      orderBy: [{ featured: 'desc' }, { updatedAt: 'desc' }],
      take: PICKS * 3,
    });
    // In-stock products first, then the rest.
    const sortedPicks = [...picks].sort((a, b) => Number(hasStock(b)) - Number(hasStock(a))).slice(0, PICKS);

    return {
      greetingName: salon?.tradeName ?? account?.fullName ?? '',
      city: salon?.city ?? null,
      interests: interests.map((i) => ({ name: i.category.name, slug: i.category.slug, icon: i.category.icon })),
      regularProducts: regular.map((r) => this.products.toDto(r.product, true)),
      picks: sortedPicks.map((p) => this.products.toDto(p, true)),
      favouriteBrands: await this.catalogue.brandSummaries(brandIds),
      lastOrder: lastOrder
        ? {
            id: lastOrder.id,
            number: orderNumber(lastOrder.number, lastOrder.placedAt),
            status: lastOrder.status as OrderStatus,
            paymentMethod: lastOrder.paymentMethod as PaymentMethod,
            paymentStatus: lastOrder.paymentStatus,
            total: lastOrder.total.toFixed(2),
            itemCount: lastOrder.itemCount,
            unitCount: lastOrder.unitCount,
            placedAt: lastOrder.placedAt.toISOString(),
            deliverTo: `${lastOrder.shipLabel}, ${lastOrder.shipCity}`,
            previewImages: lastOrder.items
              .map((i) => i.imagePath)
              .filter((p): p is string => !!p)
              .map((p) => this.storage.publicUrl(PRODUCT_IMAGES_BUCKET, p)),
          }
        : null,
    };
  }
}

function hasStock(p: { variants: { availableQty: number }[] }) {
  return p.variants.some((v) => v.availableQty > 0);
}
