import { Body, Controller, Get, HttpCode, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user';
import { CurrentUser, Public, RequirePermissions } from '../auth/decorators';
import { LanguageDto, PreferencesBodyDto, RegistrationDetailsDto, ShoppingPreferencesDto } from './dto';
import { RegistrationService } from './registration.service';

/** Customer sign-up journey (R01-R05), shopping preferences and interface language. */
@ApiTags('customer-registration')
@ApiBearerAuth()
@RequirePermissions('account.self')
@Controller('account')
export class RegistrationController {
  constructor(private readonly registration: RegistrationService) {}

  @Get('registration')
  status(@CurrentUser() user: AuthUser) {
    return this.registration.status(user);
  }

  /** R01 details, saved once the email is verified and the account exists. */
  @Put('registration/details')
  saveDetails(@CurrentUser() user: AuthUser, @Body() dto: RegistrationDetailsDto) {
    return this.registration.saveDetails(user, dto);
  }

  /** R03: submit NIC + selfie (and the salon) for background review. No waiting for approval. */
  @Post('registration/identity/complete')
  @HttpCode(200)
  completeIdentity(@CurrentUser() user: AuthUser) {
    return this.registration.completeIdentity(user);
  }

  /** R04 "Skip for now". */
  @Post('registration/preferences/skip')
  @HttpCode(200)
  skipPreferences(@CurrentUser() user: AuthUser) {
    return this.registration.skipPreferences(user);
  }

  @Get('preferences')
  preferences(@CurrentUser() user: AuthUser) {
    return this.registration.preferences(user);
  }

  @Put('preferences')
  savePreferences(@CurrentUser() user: AuthUser, @Body() dto: PreferencesBodyDto) {
    return this.registration.savePreferences(user, dto);
  }

  /** Username check for the profile editor: the customer's own current username counts as free. */
  @Get('username-available')
  @ApiQuery({ name: 'username', required: true })
  myUsernameAvailable(@CurrentUser() user: AuthUser, @Query('username') username = '') {
    return this.registration.usernameAvailable(username.slice(0, 40), user.id);
  }

  /** My Shopping Preferences page (H12): interests, favourite brands, restock frequency. */
  @Put('shopping-preferences')
  saveShoppingPreferences(@CurrentUser() user: AuthUser, @Body() dto: ShoppingPreferencesDto) {
    return this.registration.saveShoppingPreferences(user, dto);
  }

  @Patch('language')
  setLanguage(@CurrentUser() user: AuthUser, @Body() dto: LanguageDto) {
    return this.registration.setLanguage(user, dto.preferredLanguage);
  }
}

/** Public helpers for the registration form (no login). */
@ApiTags('customer-registration')
@Public()
@Controller('public/registration')
export class PublicRegistrationController {
  constructor(private readonly registration: RegistrationService) {}

  @Get('username-available')
  @ApiQuery({ name: 'username', required: true })
  usernameAvailable(@Query('username') username = '') {
    return this.registration.usernameAvailable(username.slice(0, 40));
  }

  @Get('preference-options')
  preferenceOptions() {
    return this.registration.preferenceOptions();
  }
}
