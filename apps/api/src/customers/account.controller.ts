import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { AddressesService } from './addresses.service';
import {
  AddressDto,
  AttachDocumentDto,
  CreateSalonDto,
  DataRequestDto,
  SaveIdentityDto,
  SendPhoneOtpDto,
  SubmitDto,
  UpdateProfileDto,
  UpdateSalonDto,
  UploadUrlRequestDto,
  VerifyPhoneOtpDto,
} from './dto';
import { ProfileService } from './profile.service';
import { SalonsService } from './salons.service';
import { VerificationService } from './verification.service';

/** Section A - the signed-in customer's own account. Every route only touches the caller's data. */
@ApiTags('customer-account')
@ApiBearerAuth()
@RequirePermissions('account.self')
@Controller('account')
export class AccountController {
  constructor(
    private readonly profile: ProfileService,
    private readonly verification: VerificationService,
  ) {}

  // A9 / A10
  @Get('profile')
  getProfile(@CurrentUser() user: AuthUser) {
    return this.profile.get(user);
  }

  @Patch('profile')
  updateProfile(@CurrentUser() user: AuthUser, @Body() dto: UpdateProfileDto) {
    return this.profile.update(user, dto);
  }

  // A2 - phone verification
  @Post('phone/send-otp')
  @HttpCode(200)
  sendOtp(@CurrentUser() user: AuthUser, @Body() dto: SendPhoneOtpDto) {
    return this.profile.sendPhoneOtp(user, dto.phone);
  }

  @Post('phone/verify')
  @HttpCode(200)
  verifyOtp(@CurrentUser() user: AuthUser, @Body() dto: VerifyPhoneOtpDto) {
    return this.profile.verifyPhoneOtp(user, dto.phone, dto.code);
  }

  // A5 - identity verification
  @Get('verification')
  identity(@CurrentUser() user: AuthUser) {
    return this.verification.getIdentity(user.id);
  }

  @Patch('verification')
  saveIdentity(@CurrentUser() user: AuthUser, @Body() dto: SaveIdentityDto) {
    return this.verification.saveIdentity(user, dto);
  }

  @Post('verification/submit')
  @HttpCode(200)
  submitIdentity(@CurrentUser() user: AuthUser, @Body() dto: SubmitDto) {
    return this.verification.submitIdentity(user, dto);
  }

  // A5 / A6 - document uploads (identity or salon)
  @Post('documents/upload-url')
  @HttpCode(200)
  uploadUrl(@CurrentUser() user: AuthUser, @Body() dto: UploadUrlRequestDto) {
    return this.verification.createUploadUrl(user, dto);
  }

  @Post('documents')
  attach(@CurrentUser() user: AuthUser, @Body() dto: AttachDocumentDto) {
    return this.verification.attachDocument(user, dto);
  }

  // A12 - privacy requests
  @Get('data-requests')
  dataRequests(@CurrentUser() user: AuthUser) {
    return this.profile.dataRequests(user);
  }

  @Post('data-requests')
  createDataRequest(@CurrentUser() user: AuthUser, @Body() dto: DataRequestDto) {
    return this.profile.createDataRequest(user, dto);
  }
}

/** A6 / A7 - the customer's salons. */
@ApiTags('customer-salons')
@ApiBearerAuth()
@RequirePermissions('account.self')
@Controller('salons')
export class SalonsController {
  constructor(
    private readonly salons: SalonsService,
    private readonly verification: VerificationService,
  ) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.salons.list(user);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.salons.get(user, id);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateSalonDto) {
    return this.salons.create(user, dto);
  }

  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateSalonDto) {
    return this.salons.update(user, id, dto);
  }

  @Post(':id/submit')
  @HttpCode(200)
  async submit(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SubmitDto) {
    await this.verification.submitSalon(user, id, dto);
    return this.salons.get(user, id);
  }

  @Post(':id/activate')
  @HttpCode(200)
  activate(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.salons.setActive(user, id);
  }

  @Post(':id/archive')
  @HttpCode(200)
  archive(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.salons.archive(user, id);
  }

  @Post(':id/reactivate')
  @HttpCode(200)
  reactivate(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.salons.reactivate(user, id);
  }
}

/** A8 - delivery addresses. */
@ApiTags('customer-addresses')
@ApiBearerAuth()
@RequirePermissions('account.self')
@Controller('addresses')
export class AddressesController {
  constructor(private readonly addresses: AddressesService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.addresses.list(user);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: AddressDto) {
    return this.addresses.create(user, dto);
  }

  @Put(':id')
  update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AddressDto) {
    return this.addresses.update(user, id, dto);
  }

  @Post(':id/default')
  @HttpCode(200)
  setDefault(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.addresses.setDefault(user, id);
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.addresses.remove(user, id);
  }
}
