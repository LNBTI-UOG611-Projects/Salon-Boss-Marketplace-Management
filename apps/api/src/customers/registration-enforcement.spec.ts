import { BadRequestException } from '@nestjs/common';
import type { AuthUser } from '../auth/auth-user';
import { RegistrationService } from './registration.service';

const user = { id: 'customer-1' } as AuthUser;

function makeService(nextStep: 'details' | 'contact' | 'identity' | 'preferences' | 'done') {
  const update = jest.fn().mockResolvedValue({});
  const ensureProfile = jest.fn().mockResolvedValue({});
  const service = new RegistrationService(
    { customerProfile: { update } } as never,
    { ensureProfile } as never,
    {} as never, {} as never, {} as never,
  );
  jest.spyOn(service, 'status').mockResolvedValue({ nextStep } as Awaited<ReturnType<RegistrationService['status']>>);
  return { service, update, ensureProfile };
}

describe('registration sequence enforcement', () => {
  it.each(['details', 'contact'] as const)('refuses identity completion at %s', async (step) => {
    const { service, ensureProfile } = makeService(step);
    await expect(service.completeIdentity(user)).rejects.toBeInstanceOf(BadRequestException);
    expect(ensureProfile).not.toHaveBeenCalled();
  });

  it.each(['details', 'contact', 'identity'] as const)('refuses preference completion at %s', async (step) => {
    const { service, update } = makeService(step);
    await expect(service.skipPreferences(user)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.savePreferences(user, { interests: [], brands: [], regularProducts: [] } as never)).rejects.toBeInstanceOf(BadRequestException);
    expect(update).not.toHaveBeenCalled();
  });

  it.each(['preferences', 'done'] as const)('allows optional preference skip at %s', async (step) => {
    const { service, update } = makeService(step);
    await service.skipPreferences(user);
    expect(update).toHaveBeenCalledWith({ where: { userId: user.id }, data: { onboardingCompletedAt: expect.any(Date) } });
  });
});
