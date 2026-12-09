import { BadRequestException, Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { passwordProblem } from '@bossone/shared';
import type { AuthUser } from '../auth/auth-user';
import { AuditService } from '../audit/audit.service';
import { SupabaseAdminService } from '../common/supabase/supabase-admin.service';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Account security (H21). Password changes re-check the current password on the server, so a
 * stolen, still-open session can't take over the account.
 */
@Injectable()
export class SecurityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly supabase: SupabaseAdminService,
    private readonly audit: AuditService,
  ) {}

  /** Throws 401 unless `password` is the account's current password. */
  async reauthenticate(user: AuthUser, password: string): Promise<{ authUserId: string; email: string }> {
    const row = await this.prisma.user.findUnique({ where: { id: user.id }, select: { email: true, authUserId: true } });
    if (!row?.email || !row.authUserId) throw new ServiceUnavailableException('This account cannot be re-checked right now');
    if (!this.supabase.client) throw new ServiceUnavailableException('Account security is not configured on this server');
    if (!(await this.supabase.passwordIsCorrect(row.email, password))) {
      await this.audit.record({ actorId: user.id, action: 'security.reauth_failed', entityType: 'User', entityId: user.id });
      throw new UnauthorizedException('Your current password is not correct');
    }
    return { authUserId: row.authUserId, email: row.email };
  }

  async changePassword(user: AuthUser, currentPassword: string, newPassword: string): Promise<{ changed: true }> {
    const problem = passwordProblem(newPassword);
    if (problem) throw new BadRequestException(problem);
    if (currentPassword === newPassword) throw new BadRequestException('Choose a password you have not used here');
    const { authUserId } = await this.reauthenticate(user, currentPassword);
    const { error } = await this.supabase.require().auth.admin.updateUserById(authUserId, { password: newPassword });
    if (error) throw new BadRequestException(error.message || 'Could not change the password');
    await this.audit.record({ actorId: user.id, action: 'security.password_changed', entityType: 'User', entityId: user.id });
    return { changed: true };
  }
}
