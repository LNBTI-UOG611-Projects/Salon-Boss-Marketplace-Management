import type { Paginated, ProductDto } from '@bossone/shared';
import type { AuthUser } from '../auth/auth-user';
import type { PrismaService } from '../prisma/prisma.service';
import { VISIBLE, type ProductsService } from '../products/products.service';
import { HomeService } from './home.service';

const user = { id: 'customer-account-1' } as AuthUser;

function makeService() {
  const rows: ProductDto[] = [
    { id: 'regular-product', name: 'Regular Product' } as ProductDto,
    { id: 'brand-product', name: 'Brand Product' } as ProductDto,
  ];
  const prisma = {
    customerPreferredBrand: { findMany: jest.fn().mockResolvedValue([{ brandId: 'brand-1' }]) },
    regularProduct: { findMany: jest.fn().mockResolvedValue([{ productId: 'regular-product' }]) },
    product: {
      count: jest.fn().mockResolvedValue(61),
      findMany: jest.fn().mockResolvedValue(rows),
    },
    $transaction: jest.fn((queries: Promise<unknown>[]) => Promise.all(queries)),
  };
  const products = { toDto: jest.fn((row: ProductDto) => row) };
  const service = new HomeService(prisma as unknown as PrismaService, products as unknown as ProductsService, {} as never, {} as never);
  return { service, prisma, products };
}

describe('HomeService.selectedProducts', () => {
  it('returns no products and does not fall back when the account has no saved selections', async () => {
    const { service, prisma } = makeService();
    prisma.customerPreferredBrand.findMany.mockResolvedValue([]);
    prisma.regularProduct.findMany.mockResolvedValue([]);

    await expect(service.selectedProducts(user, 1)).resolves.toEqual({ items: [], page: 1, pageSize: 24, total: 0 });
    expect(prisma.product.count).not.toHaveBeenCalled();
    expect(prisma.product.findMany).not.toHaveBeenCalled();
  });

  it('unions saved products and all products from preferred brands without category-only expansion', async () => {
    const { service, prisma } = makeService();
    const result = await service.selectedProducts(user, 1, 'repair');
    const call = prisma.product.findMany.mock.calls[0]?.[0];
    const clauses = call?.where.AND;

    expect(result.items.map(({ id }) => id)).toEqual(['regular-product', 'brand-product']);
    expect(prisma.customerPreferredBrand.findMany).toHaveBeenCalledWith({ where: { userId: user.id }, select: { brandId: true } });
    expect(prisma.regularProduct.findMany).toHaveBeenCalledWith({ where: { userId: user.id }, select: { productId: true } });
    expect(clauses?.[0]).toEqual(VISIBLE);
    expect(clauses?.[1]?.OR).toEqual([{ brandId: { in: ['brand-1'] } }, { id: { in: ['regular-product'] } }]);
    expect(clauses?.[2]?.OR).toEqual([
      { name: { contains: 'repair', mode: 'insensitive' } },
      { sku: { contains: 'repair', mode: 'insensitive' } },
      { brand: { name: { contains: 'repair', mode: 'insensitive' } } },
    ]);
  });

  it('uses backend totals and page metadata for complete pagination', async () => {
    const { service, prisma } = makeService();
    const page = 2;
    const result: Paginated<ProductDto> = await service.selectedProducts(user, page);
    const request = prisma.product.findMany.mock.calls[0]?.[0];

    expect(result).toMatchObject({ page, pageSize: 24, total: 61 });
    expect(request).toMatchObject({ skip: 24, take: 24, orderBy: [{ name: 'asc' }, { id: 'asc' }] });
  });
});
