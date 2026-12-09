import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { VERIFICATION_STATUSES, type VerificationStatus } from '@bossone/shared';
import type { AuthUser } from '../auth/auth-user';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { ReviewDecisionDto } from './dto';
import { SalonsService } from './salons.service';
import { VerificationService } from './verification.service';

/**
 * Staff review of customer verification (Owner/Admin and Accountant, Workflow 01 steps 5-7).
 * The staff screens are built in the Owner/Admin cycle; these endpoints let the team test the
 * customer flow end to end now (use Swagger as owner@bossone.test).
 */
@ApiTags('manage-verification')
@ApiBearerAuth()
@RequirePermissions('verification.review')
@Controller('manage/verification')
export class ManageVerificationController {
  constructor(
    private readonly verification: VerificationService,
    private readonly salons: SalonsService,
  ) {}

  @Get()
  @ApiQuery({ name: 'status', required: false, enum: VERIFICATION_STATUSES })
  queue(@Query('status') status?: VerificationStatus) {
    const valid = status && VERIFICATION_STATUSES.includes(status) ? status : 'PENDING_REVIEW';
    return this.verification.reviewQueue(valid);
  }

  @Get('customers/:userId')
  identity(@Param('userId', ParseUUIDPipe) userId: string) {
    return this.verification.identityForStaff(userId);
  }

  @Post('customers/:userId/decision')
  @HttpCode(200)
  decideIdentity(
    @CurrentUser() staff: AuthUser,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: ReviewDecisionDto,
  ) {
    return this.verification.decideIdentity(staff, userId, dto.decision, dto.message);
  }

  @Get('salons/:id')
  salon(@Param('id', ParseUUIDPipe) id: string) {
    return this.salons.getForStaff(id);
  }

  @Post('salons/:id/decision')
  @HttpCode(200)
  async decideSalon(
    @CurrentUser() staff: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewDecisionDto,
  ) {
    await this.verification.decideSalon(staff, id, dto.decision, dto.message);
    return this.salons.getForStaff(id);
  }
}
