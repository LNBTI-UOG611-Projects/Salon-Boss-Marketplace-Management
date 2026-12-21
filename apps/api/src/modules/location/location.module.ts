import { Module, type OnModuleInit } from '@nestjs/common';
import { BranchLocationService } from './branch-location.service';
import { DeliveryEventsService } from './delivery-events.service';
import { DeliveryGateway } from './delivery.gateway';
import { DeliveryTrackingService } from './delivery-tracking.service';
import {
  CustomerLocationController,
  DelivererLocationController,
  ManageBranchLocationController,
  ManageDeliveryLocationController,
} from './location.controller';
import { LocationConfigService } from './location-config.service';
import { LocationService } from './location.service';
import { MAP_PROVIDER } from './interfaces/map-provider.interface';
import { MapProviderRegistry } from './providers/map-provider.registry';

/**
 * Location infrastructure.
 *
 * Responsibilities are separated on purpose:
 *  - customer saved addresses stay in CustomersModule (AddressesService). Only their
 *    new coordinate fields are touched; no second address book is introduced;
 *  - BranchLocationService owns salon branch pins on the existing Salon model;
 *  - DeliveryTrackingService owns delivery assignment, GPS updates and live reads;
 *  - LocationService + MapProviderRegistry own the future external provider, behind
 *    interfaces, and refuse cleanly while no provider is configured;
 *  - DeliveryGateway owns the Socket.IO surface and holds no business rules of its own.
 *
 * Guards: the global AuthGuard, RateLimitGuard and PermissionsGuard already cover
 * every route here, and ownership/assignment checks that need a record live in the
 * services. No new guard class was necessary.
 *
 * MAP_PROVIDER is bound to null today. Pre-deployment replaces this one factory with
 * the Google provider - see providers/README.md. Nothing else in the module changes.
 */
@Module({
  controllers: [
    CustomerLocationController,
    DelivererLocationController,
    ManageDeliveryLocationController,
    ManageBranchLocationController,
  ],
  providers: [
    LocationConfigService,
    { provide: MAP_PROVIDER, useValue: null },
    MapProviderRegistry,
    LocationService,
    BranchLocationService,
    DeliveryEventsService,
    DeliveryTrackingService,
    DeliveryGateway,
  ],
  exports: [DeliveryTrackingService, BranchLocationService, LocationConfigService],
})
export class LocationModule implements OnModuleInit {
  constructor(private readonly location: LocationService) {}

  onModuleInit(): void {
    this.location.logStartupState();
  }
}
