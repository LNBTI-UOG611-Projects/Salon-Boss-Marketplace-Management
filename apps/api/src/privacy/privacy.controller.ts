import { Body, Controller, Get, HttpCode, Post, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { RateLimit } from '../common/rate-limit/rate-limit';
import { ChangePasswordDto, DeleteAccountDto } from './dto';
import { PrivacyService } from './privacy.service';
import { SecurityService } from './security.service';

interface FileResponse {
  setHeader(name: string, value: string): void;
  send(body: string): void;
}

/** Account security (H21) and privacy (H22). Sign-out of other devices is done by Supabase Auth in the browser. */
@ApiTags('account-security')
@ApiBearerAuth()
@RequirePermissions('account.self')
@Controller('account')
export class PrivacyController {
  constructor(
    private readonly security: SecurityService,
    private readonly privacy: PrivacyService,
  ) {}

  /** Re-checks the current password on the server before changing it. */
  @Post('security/password')
  @HttpCode(200)
  @RateLimit(5, 15 * 60_000)
  changePassword(@CurrentUser() user: AuthUser, @Body() dto: ChangePasswordDto) {
    return this.security.changePassword(user, dto.currentPassword, dto.newPassword);
  }

  /** A JSON file of the customer's own data. */
  @Get('privacy/export')
  @RateLimit(5, 60 * 60_000)
  async export(@CurrentUser() user: AuthUser, @Res() res: FileResponse) {
    const data = await this.privacy.export(user);
    const day = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="bossone-my-data-${day}.json"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(JSON.stringify(data, null, 2));
  }

  /** What must be finished before the account can be deleted. */
  @Get('privacy/deletion-check')
  deletionCheck(@CurrentUser() user: AuthUser) {
    return this.privacy.blockers(user.id);
  }

  /** Deletes the account: password re-check + typed DELETE. Financial and order records are kept. */
  @Post('privacy/delete-account')
  @HttpCode(200)
  @RateLimit(5, 60 * 60_000)
  deleteAccount(@CurrentUser() user: AuthUser, @Body() dto: DeleteAccountDto) {
    return this.privacy.deleteAccount(user, dto.password);
  }
}
