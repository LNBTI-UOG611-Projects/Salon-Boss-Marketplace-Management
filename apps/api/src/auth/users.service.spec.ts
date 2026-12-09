import { ForbiddenException } from '@nestjs/common';
import { RoleCode, UserStatus, UserType } from '@prisma/client';
import { SignJWT } from 'jose';
import { SupabaseJwtService } from './supabase-jwt.service';
import { UsersService } from './users.service';

jest.mock('../config/env', () => ({
  loadEnv: () => ({ SUPABASE_URL: 'https://campus-test.supabase.co', SUPABASE_JWT_SECRET: 'campus-unit-test-signing-secret' }),
}));

describe('UsersService identity linking', () => {
  const prisma = {
    user: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
    },
  } as any;
  const service = new UsersService(prisma);
  const claims = { sub: 'auth-uuid-1', email: 'staff@campus.test', app_metadata: { provider: 'email' } } as any;

  beforeEach(() => jest.clearAllMocks());

  it('rejects an unlinked identity matching an existing staff account', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.user.findFirst.mockResolvedValue({ id: 'staff-db-id' });
    await expect(service.resolve(claims)).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('allows a linked staff account by verified Auth UUID', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'staff-db-id', authUserId: claims.sub, email: claims.email,
      userType: UserType.STAFF, status: UserStatus.ACTIVE, roles: [{ role: RoleCode.ACCOUNTANT }] });
    await expect(service.resolve(claims)).resolves.toMatchObject({ id: 'staff-db-id', roles: ['ACCOUNTANT'] });
    expect(prisma.user.findFirst).not.toHaveBeenCalled();
  });

  it('registers an unknown email identity as a customer', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({ id: 'customer-db-id', authUserId: claims.sub, email: claims.email,
      userType: UserType.CUSTOMER, status: UserStatus.ACTIVE, roles: [{ role: RoleCode.CUSTOMER }] });
    await expect(service.resolve(claims)).resolves.toMatchObject({ id: 'customer-db-id', roles: ['CUSTOMER'] });
    expect(prisma.user.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      userType: UserType.CUSTOMER, roles: { create: { role: RoleCode.CUSTOMER } },
    }) }));
  });

  it('rejects a linked deactivated account', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'staff-db-id', authUserId: claims.sub, email: claims.email,
      userType: UserType.STAFF, status: UserStatus.DEACTIVATED, roles: [{ role: RoleCode.ACCOUNTANT }] });
    await expect(service.resolve(claims)).rejects.toThrow('This account has been deactivated');
    expect(prisma.user.findFirst).not.toHaveBeenCalled();
  });

  describe('Supabase JWT verification', () => {
    const jwt = new SupabaseJwtService();
    const secret = new TextEncoder().encode('campus-unit-test-signing-secret');

    async function signedToken(payload: Record<string, unknown>, expiration: number): Promise<string> {
      return new SignJWT(payload).setProtectedHeader({ alg: 'HS256' })
        .setIssuer('https://campus-test.supabase.co/auth/v1')
        .setAudience('authenticated')
        .setExpirationTime(expiration)
        .sign(secret);
    }

    it('rejects expired JWTs', async () => {
      const token = await signedToken({ sub: 'auth-id' }, Math.floor(Date.now() / 1000) - 60);
      await expect(jwt.verify(token)).rejects.toThrow('Invalid or expired access token');
    });

    it('rejects JWTs missing sub', async () => {
      const token = await signedToken({}, Math.floor(Date.now() / 1000) + 60);
      await expect(jwt.verify(token)).rejects.toThrow('Access token is missing a valid subject');
    });
  });
});
