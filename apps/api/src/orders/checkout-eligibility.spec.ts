import { ForbiddenException } from '@nestjs/common';
import type { AuthUser } from '../auth/auth-user';
import { checkoutEligibility } from './checkout-eligibility';
import { OrdersService } from './orders.service';

const user = { id: 'customer-1', authUserId: 'auth-1' } as AuthUser;
const profile = {
  username: 'customer', fullLegalName: 'Test Customer', nicNumber: '199012345678',
  termsAcceptedAt: new Date(), privacyAcceptedAt: new Date(), identityStatus: 'PENDING_REVIEW',
};
const account = {
  userType: 'CUSTOMER', status: 'ACTIVE', deletedAt: null,
  email: 'customer@example.invalid', phone: '+94770000000', phoneVerifiedAt: new Date(),
  customerProfile: profile,
};

function dbFor(record: unknown = account, salons: unknown[] = [{ id: 'salon-1', status: 'PENDING_REVIEW' }]) {
  return { user: { findUnique: jest.fn().mockResolvedValue(record) }, salon: { findMany: jest.fn().mockResolvedValue(salons) } };
}

describe('checkout eligibility', () => {
  it('allows pending-review identity and salon without waiting for staff approval', async () => {
    const db = dbFor();
    await expect(checkoutEligibility(db as never, user.id, true)).resolves.toEqual({ problem: null, salonIds: ['salon-1'] });
    expect(db.salon.findMany).toHaveBeenCalledWith({ where: { ownerId: user.id, archivedAt: null }, select: { id: true, status: true } });
  });

  it('blocks an unverified email', async () => {
    const db = dbFor();
    expect((await checkoutEligibility(db as never, user.id, false)).problem).toBeTruthy();
    expect(db.salon.findMany).not.toHaveBeenCalled();
  });

  it.each([null, { ...account, phoneVerifiedAt: null }, { ...account, status: 'DEACTIVATED' },
    { ...account, userType: 'STAFF' }, { ...account, deletedAt: new Date() },
    { ...account, customerProfile: null }, { ...account, customerProfile: { ...profile, privacyAcceptedAt: null } },
    { ...account, customerProfile: { ...profile, identityStatus: 'NOT_SUBMITTED' } },
    { ...account, customerProfile: { ...profile, identityStatus: 'REJECTED' } },
  ])('blocks an ineligible account: %p', async (record) => {
    expect((await checkoutEligibility(dbFor(record) as never, user.id, true)).problem).toBeTruthy();
  });

  it('allows only eligible salons and rejects clarification-required salons', async () => {
    const db = dbFor(account, [{ id: 'rejected', status: 'REJECTED' }, { id: 'clarify', status: 'CLARIFICATION_REQUIRED' }, { id: 'verified', status: 'VERIFIED' }]);
    await expect(checkoutEligibility(db as never, user.id, true)).resolves.toEqual({ problem: null, salonIds: ['verified'] });
    expect((await checkoutEligibility(dbFor(account, []) as never, user.id, true)).problem).toBeTruthy();
  });

  it('refuses direct order placement before reserving stock when registration is incomplete', async () => {
    const tx = { ...dbFor({ ...account, phoneVerifiedAt: null }), address: { findFirst: jest.fn() }, cart: { findUnique: jest.fn() }, productVariant: { updateMany: jest.fn() } };
    const prisma = {
      order: { findUnique: jest.fn().mockResolvedValue(null) },
      $transaction: jest.fn(async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
    };
    const service = new OrdersService(
      prisma as never, {} as never, {} as never,
      { get: async () => ({}) } as never, {} as never, {} as never,
      { discountFor: async () => null } as never, {} as never, {} as never, {} as never,
      { isEmailConfirmed: async () => true } as never,
    );
    await expect(service.place(user, { checkoutToken: 'test-token', addressId: 'address-1', paymentMethod: 'CASH_ON_DELIVERY' })).rejects.toBeInstanceOf(ForbiddenException);
    expect(tx.address.findFirst).not.toHaveBeenCalled();
    expect(tx.cart.findUnique).not.toHaveBeenCalled();
    expect(tx.productVariant.updateMany).not.toHaveBeenCalled();
  });
});
