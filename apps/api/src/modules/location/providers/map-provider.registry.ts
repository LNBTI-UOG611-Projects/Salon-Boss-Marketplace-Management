import { Injectable, Optional, ServiceUnavailableException, Inject } from '@nestjs/common';
import type { MapCapability } from '@bossone/shared';
import { MAP_PROVIDER, type MapProvider } from '../interfaces/map-provider.interface';
import { LocationConfigService } from '../location-config.service';

/**
 * The single place the application asks for mapping work.
 *
 * With no provider bound (today) every capability is refused with a clear message.
 * At pre-deployment a Google provider is bound to the MAP_PROVIDER token in
 * LocationModule and the rest of the application is unchanged.
 *
 * Deliberate: there is no fallback that guesses coordinates, no stub autocomplete
 * and no straight-line "route". A refusal is correct; a fabricated answer is not.
 */
@Injectable()
export class MapProviderRegistry {
  constructor(
    private readonly config: LocationConfigService,
    @Optional() @Inject(MAP_PROVIDER) private readonly provider: MapProvider | null = null,
  ) {}

  get capabilities(): MapCapability[] {
    if (!this.provider || !this.config.configured) return [];
    return [...this.provider.capabilities];
  }

  supports(capability: MapCapability): boolean {
    return this.capabilities.includes(capability);
  }

  status() {
    return this.config.status(this.capabilities);
  }

  /** Returns the provider for a capability, or refuses. Never returns a stub. */
  require(capability: MapCapability): MapProvider {
    if (!this.provider || !this.config.configured) {
      throw new ServiceUnavailableException(
        'Address lookup on a map is not available yet. Please enter the address by hand.',
      );
    }
    if (!this.provider.capabilities.includes(capability)) {
      throw new ServiceUnavailableException(
        `The configured mapping provider does not support ${capability}. Please enter the address by hand.`,
      );
    }
    return this.provider;
  }
}
