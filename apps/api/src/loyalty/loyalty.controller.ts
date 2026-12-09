import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { LoyaltyConfigDto } from './dto';
import { LoyaltyService } from './loyalty.service';

/** Staff contract: the Owner sets the earning rule, level points and benefits. No staff screen is built here. */
@ApiTags('staff-loyalty')
@ApiBearerAuth()
@RequirePermissions('loyalty.manage')
@Controller('staff/loyalty')
export class LoyaltyController {
  constructor(private readonly loyalty: LoyaltyService) {}

  @Get('config')
  config() {
    return this.loyalty.config();
  }

  @Put('config')
  save(@CurrentUser() user: AuthUser, @Body() body: LoyaltyConfigDto) {
    return this.loyalty.saveConfig(user, body);
  }
}
