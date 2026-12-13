import type { AuthUser } from '../auth/auth-user';
import { OrdersService } from './orders.service';

const user = { id: 'customer-1' } as AuthUser;
const token = 'ec5a29b0-e431-4ee4-80aa-2cd65c435122';

describe('checkout recovery', () => {
  it.each([{ id: 'order-1' }, null])('scopes lookup to the caller: %p', async (record) => {
    const findFirst = jest.fn().mockResolvedValue(record);
    const service = new OrdersService(
      { order: { findFirst } } as never,
      {} as never, {} as never, {} as never, {} as never,
      {} as never, {} as never, {} as never, {} as never, {} as never,
      { isEmailConfirmed: async () => true } as never,
    );
    await expect(service.recoverCheckout(user, token)).resolves.toEqual({ orderId: record?.id ?? null });
    expect(findFirst).toHaveBeenCalledWith({ where: { checkoutToken: token, userId: user.id }, select: { id: true } });
  });
});
