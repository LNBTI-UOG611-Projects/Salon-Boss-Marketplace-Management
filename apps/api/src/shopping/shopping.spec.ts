import { isOrderable, orderVariant, suggestedQuantity, type BuyAgainItemDto, type ProductDto } from '@bossone/shared';
import type { AuthUser } from '../auth/auth-user';
import { inBuyAgainGroup, summarisePurchases } from './purchases';
import { ShoppingService, sortBuyAgain } from './shopping.service';

const day = 86_400_000;
const at = (daysAgo: number) => new Date(Date.now() - daysAgo * day);

function product(over: Partial<ProductDto> = {}, variant: Partial<ProductDto['variants'][number]> = {}): ProductDto {
  return {
    id: over.id ?? 'p1',
    sku: 'SKU-1',
    name: over.name ?? 'Keune Shampoo',
    summary: null,
    description: null,
    status: 'ACTIVE',
    typeLabel: null,
    dispatchNote: null,
    featured: false,
    brand: { id: 'b', name: 'Keune', slug: 'keune' },
    category: { id: 'c', name: 'Hair Care', slug: 'hair-care' },
    imageUrls: [],
    variants: [
      {
        id: 'v1',
        sku: 'SKU-1',
        name: '1L',
        price: '1200.00',
        attributes: {},
        moq: 2,
        packLabel: null,
        unitsPerPack: null,
        available: 50,
        inStock: true,
        restockNote: null,
        tiers: [],
        ...variant,
        orderIncrement: variant.orderIncrement ?? 1,
      },
    ],
    inStock: true,
    createdAt: '',
    updatedAt: '',
    ...over,
  };
}

describe('regular product rules', () => {
  it('never suggests less than the minimum order and never more than is in stock', () => {
    expect(suggestedQuantity(null, 3)).toBe(3);
    expect(suggestedQuantity(1, 3)).toBe(3);
    expect(suggestedQuantity(10, 3, 6)).toBe(6);
    expect(suggestedQuantity(10, 3, 2)).toBe(10);
  });

  it('marks products orderable only when approved, priced and stocked for the minimum order', () => {
    expect(isOrderable(product())).toBe(true);
    expect(isOrderable(product({ status: 'DISCONTINUED' }))).toBe(false);
    expect(isOrderable(product({}, { available: 1 }))).toBe(false);
    expect(isOrderable(product({}, { price: null }))).toBe(false);
  });

  it('adds with the first variant that is in stock', () => {
    const p = product();
    p.variants.unshift({ ...p.variants[0], id: 'v0', available: 0, inStock: false });
    expect(orderVariant(p)?.id).toBe('v1');
  });
});

describe('Buy Again', () => {
  it('summarises purchases per product: latest order, its quantity and the number of orders', () => {
    const s = summarisePurchases([
      { productId: 'a', orderId: 'o1', deliveredAt: at(40), quantity: 4, packLabel: '1L' },
      { productId: 'a', orderId: 'o2', deliveredAt: at(5), quantity: 6, packLabel: '1L' },
      { productId: 'a', orderId: 'o2', deliveredAt: at(5), quantity: 2, packLabel: '1L' },
      { productId: 'b', orderId: 'o1', deliveredAt: at(40), quantity: 1, packLabel: null },
    ]);

    const a = s.find((x) => x.productId === 'a')!;
    expect(a.orderCount).toBe(2);
    expect(a.lastQuantity).toBe(8);
    expect(s.find((x) => x.productId === 'b')!.orderCount).toBe(1);
  });

  it('splits purchases into recently and frequently bought', () => {
    expect(inBuyAgainGroup({ lastPurchasedAt: at(10), orderCount: 1 }, 'recent')).toBe(true);
    expect(inBuyAgainGroup({ lastPurchasedAt: at(45), orderCount: 1 }, 'recent')).toBe(false);
    expect(inBuyAgainGroup({ lastPurchasedAt: at(45), orderCount: 3 }, 'frequent')).toBe(true);
    expect(inBuyAgainGroup({ lastPurchasedAt: at(45), orderCount: 2 }, 'all')).toBe(true);
  });

  it('sorts by price with unpriced products last', () => {
    const item = (id: string, price: string | null): BuyAgainItemDto => ({
      product: product({ id, name: id }, { price }),
      lastPurchasedAt: at(1).toISOString(),
      lastQuantity: 1,
      lastPackLabel: null,
      orderCount: 1,
      available: true,
    });

    const list = [item('mid', '500.00'), item('none', null), item('low', '100.00')];

    sortBuyAgain(list, 'price_asc');
    expect(list.map((i) => i.product.id)).toEqual(['low', 'mid', 'none']);

    sortBuyAgain(list, 'price_desc');
    expect(list.map((i) => i.product.id)).toEqual(['mid', 'low', 'none']);
  });
});

describe('ShoppingService regular list', () => {
  const user = { id: 'u1' } as AuthUser;

  function setup(existing: string[], catalogue: string[]) {
    const rows = existing.map((productId) => ({ userId: 'u1', productId }));

    const prisma = {
      regularProduct: {
        findMany: async (args: { select?: unknown }) => (args.select ? rows : []),
        createMany: async ({ data }: { data: { productId: string }[] }) => {
          rows.push(...data.map((d) => ({ userId: 'u1', productId: d.productId })));
          return { count: data.length };
        },
      },
      product: {
        findMany: async ({ where }: { where: { id: { in: string[] } } }) =>
          where.id.in
            .filter((id) => catalogue.includes(id))
            .map((id) => ({ id })),
      },
    };

    const service = new ShoppingService(prisma as never, { toDto: () => product() } as never);

    return { service, rows };
  }

  it('adds only new catalogue products', async () => {
    const { service, rows } = setup(['a'], ['a', 'b']);

    await service.addRegular(user, ['a', 'b', 'b', 'zzz']);

    expect(rows.map((r) => r.productId)).toEqual(['a', 'b']);
  });

  it('refuses products that are not in the catalogue', async () => {
    const { service } = setup([], []);

    await expect(service.addRegular(user, ['x'])).rejects.toThrow('not in the catalogue');
  });
});