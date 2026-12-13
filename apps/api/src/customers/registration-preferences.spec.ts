import type { AuthUser } from '../auth/auth-user';
import { VISIBLE } from '../products/products.service';
import { RegistrationService } from './registration.service';

const user = { id: 'customer-account-1' } as AuthUser;

describe('RegistrationService.savePreferences', () => {
  it('maps selected brand slugs and regular product IDs to rows owned by the current account', async () => {
    const brandRows = [{ id: 'brand-id' }];
    const productRows = [{ id: 'regular-product-id' }];
    const createBrands = jest.fn().mockResolvedValue({ count: 1 });
    const createProducts = jest.fn().mockResolvedValue({ count: 1 });
    const tx = {
      customerInterest: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }), createMany: jest.fn() },
      customerPreferredBrand: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }), createMany: createBrands },
      regularProduct: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }), createMany: createProducts },
      customerProfile: { update: jest.fn().mockResolvedValue({}) },
    };
    const prisma = {
      category: { findMany: jest.fn().mockResolvedValue([]) },
      brand: { findMany: jest.fn().mockResolvedValue(brandRows) },
      product: { findMany: jest.fn().mockResolvedValue(productRows) },
      $transaction: jest.fn(async (callback: (transaction: typeof tx) => Promise<void>) => callback(tx)),
    };
    const service = new RegistrationService(
      prisma as never,
      { ensureProfile: jest.fn().mockResolvedValue({}) } as never,
      {} as never,
      {} as never,
      {} as never,
    );
    jest.spyOn(service, 'status').mockResolvedValue({ nextStep: 'preferences' } as Awaited<ReturnType<RegistrationService['status']>>);
    jest.spyOn(service, 'preferences').mockResolvedValue({} as Awaited<ReturnType<RegistrationService['preferences']>>);

    await service.savePreferences(user, {
      interests: [],
      brands: ['selected-brand'],
      regularProducts: ['regular-product-id'],
    });

    expect(prisma.brand.findMany).toHaveBeenCalledWith({ where: { slug: { in: ['selected-brand'] } }, select: { id: true } });
    expect(prisma.product.findMany).toHaveBeenCalledWith({
      where: { id: { in: ['regular-product-id'] }, ...VISIBLE },
      select: { id: true },
    });
    expect(createBrands).toHaveBeenCalledWith({ data: [{ userId: user.id, brandId: 'brand-id' }] });
    expect(createProducts).toHaveBeenCalledWith({ data: [{ userId: user.id, productId: 'regular-product-id' }] });
  });
});
