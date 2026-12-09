import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type {
  DeliveryAssignmentDto,
  DeliveryTrackingDto,
  GpsUpdateResultDto,
  MapProviderStatusDto,
} from '@bossone/shared';
import type { AuthUser } from '../../auth/auth-user';
import { CurrentUser, RequirePermissions } from '../../auth/decorators';
import { RateLimit } from '../../common/rate-limit/rate-limit';
import { BranchLocationService } from './branch-location.service';
import { DeliveryTrackingService } from './delivery-tracking.service';
import {
  AssignDelivererDto,
  AutocompleteQueryDto,
  BranchCoordinatesDto,
  GeocodeQueryDto,
  GpsUpdateDto,
  ReverseGeocodeQueryDto,
  StopTrackingDto,
} from './dto';
import { LocationService } from './location.service';

const uuid = () => new ParseUUIDPipe({ version: '4' });

/* ============================================================
 * Customer-facing location routes
 * ============================================================ */

/**
 * Saved-address coordinates live on the existing /addresses routes
 * (CustomersModule). Nothing here duplicates them.
 */
@ApiTags('location')
@RequirePermissions('account.self')
@Controller('location')
export class CustomerLocationController {
  constructor(
    private readonly location: LocationService,
    private readonly branches: BranchLocationService,
    private readonly tracking: DeliveryTrackingService,
  ) {}

  /** Tells the website and the apps whether to offer a map picker or the manual form. */
  @Get('provider')
  provider(): MapProviderStatusDto {
    return this.location.providerStatus();
  }

  /** 503 until a provider is configured. Wired now so the UI contract is final. */
  @Get('autocomplete')
  @RateLimit(60, 60_000)
  autocomplete(@Query() query: AutocompleteQueryDto) {
    return this.location.autocomplete(query);
  }

  @Get('places/:placeId')
  @RateLimit(60, 60_000)
  place(@Param('placeId') placeId: string, @Query('sessionToken') sessionToken?: string) {
    return this.location.resolvePlace(placeId, sessionToken);
  }

  @Get('geocode')
  @RateLimit(60, 60_000)
  geocode(@Query() query: GeocodeQueryDto) {
    return this.location.geocode(query);
  }

  @Get('reverse-geocode')
  @RateLimit(60, 60_000)
  reverseGeocode(@Query() query: ReverseGeocodeQueryDto) {
    return this.location.reverseGeocode(query);
  }

  /** The owner's own branch pin. Ownership is checked in the service. */
  @Get('salons/:salonId/coordinates')
  branch(@CurrentUser() user: AuthUser, @Param('salonId', uuid()) salonId: string) {
    return this.branches.getOwn(user, salonId);
  }

  @Put('salons/:salonId/coordinates')
  setBranch(
    @CurrentUser() user: AuthUser,
    @Param('salonId', uuid()) salonId: string,
    @Body() dto: BranchCoordinatesDto,
  ) {
    return this.branches.setOwn(user, salonId, dto);
  }

  /** The customer follows their own delivery. Any other order is refused. */
  @Get('orders/:orderId/tracking')
  trackingForCustomer(
    @CurrentUser() user: AuthUser,
    @Param('orderId', uuid()) orderId: string,
  ): Promise<DeliveryTrackingDto> {
    return this.tracking.tracking(user, orderId);
  }
}

/* ============================================================
 * Deliverer routes (the device that reports position)
 * ============================================================ */

@ApiTags('location')
@RequirePermissions('delivery.read_assigned')
@Controller('delivery/consignments')
export class DelivererLocationController {
  constructor(private readonly tracking: DeliveryTrackingService) {}

  /** What the deliverer's own app shows: destination pin and tracking state. */
  @Get(':orderId/tracking')
  state(
    @CurrentUser() user: AuthUser,
    @Param('orderId', uuid()) orderId: string,
  ): Promise<DeliveryTrackingDto> {
    return this.tracking.tracking(user, orderId);
  }

  @Post(':orderId/tracking/start')
  @RequirePermissions('delivery.read_assigned', 'delivery.update')
  start(
    @CurrentUser() user: AuthUser,
    @Param('orderId', uuid()) orderId: string,
  ): Promise<DeliveryTrackingDto> {
    return this.tracking.startTracking(user, orderId);
  }

  @Post(':orderId/tracking/pause')
  @RequirePermissions('delivery.read_assigned', 'delivery.update')
  pause(
    @CurrentUser() user: AuthUser,
    @Param('orderId', uuid()) orderId: string,
    @Body() dto: StopTrackingDto,
  ): Promise<DeliveryTrackingDto> {
    return this.tracking.pauseTracking(user, orderId, dto.reason);
  }

  @Post(':orderId/tracking/stop')
  @RequirePermissions('delivery.read_assigned', 'delivery.update')
  stop(
    @CurrentUser() user: AuthUser,
    @Param('orderId', uuid()) orderId: string,
    @Body() dto: StopTrackingDto,
  ): Promise<DeliveryTrackingDto> {
    return this.tracking.stopTracking(user, orderId, dto.reason);
  }

  /**
   * One GPS fix. Rate limited well above the 10-15s reporting interval so a brief
   * backlog after a tunnel is not punished, and far below anything abusive.
   */
  @Post(':orderId/location')
  @RequirePermissions('delivery.read_assigned', 'delivery.update')
  @RateLimit(40, 60_000)
  update(
    @CurrentUser() user: AuthUser,
    @Param('orderId', uuid()) orderId: string,
    @Body() dto: GpsUpdateDto,
  ): Promise<GpsUpdateResultDto> {
    return this.tracking.recordUpdate(user, orderId, dto);
  }
}

/* ============================================================
 * Dispatch and oversight routes
 * ============================================================ */

@ApiTags('location')
@RequirePermissions('orders.read')
@Controller('manage/orders/:orderId/delivery')
export class ManageDeliveryLocationController {
  constructor(private readonly tracking: DeliveryTrackingService) {}

  @Get('assignment')
  @RequirePermissions('orders.read', 'delivery.track')
  assignment(
    @CurrentUser() user: AuthUser,
    @Param('orderId', uuid()) orderId: string,
  ): Promise<DeliveryAssignmentDto | null> {
    return this.tracking.assignment(user, orderId);
  }

  @Post('assignment')
  @RequirePermissions('orders.read', 'delivery.assign')
  assign(
    @CurrentUser() user: AuthUser,
    @Param('orderId', uuid()) orderId: string,
    @Body() dto: AssignDelivererDto,
  ): Promise<DeliveryAssignmentDto> {
    return this.tracking.assign(user, orderId, dto);
  }

  @Get('tracking')
  @RequirePermissions('orders.read', 'delivery.track')
  tracking_(
    @CurrentUser() user: AuthUser,
    @Param('orderId', uuid()) orderId: string,
  ): Promise<DeliveryTrackingDto> {
    return this.tracking.tracking(user, orderId);
  }

  @Post('tracking/stop')
  @RequirePermissions('orders.read', 'delivery.assign')
  stop(
    @CurrentUser() user: AuthUser,
    @Param('orderId', uuid()) orderId: string,
    @Body() dto: StopTrackingDto,
  ): Promise<DeliveryTrackingDto> {
    return this.tracking.stopTracking(user, orderId, dto.reason);
  }
}

/** Staff branch-pin verification, on its own route (not nested under an order). */
@ApiTags('location')
@RequirePermissions('verification.review')
@Controller('manage/salons')
export class ManageBranchLocationController {
  constructor(private readonly branches: BranchLocationService) {}

  @Put(':salonId/coordinates')
  verify(
    @CurrentUser() user: AuthUser,
    @Param('salonId', uuid()) salonId: string,
    @Body() dto: BranchCoordinatesDto,
  ) {
    return this.branches.verifyAsStaff(user, salonId, dto);
  }
}
