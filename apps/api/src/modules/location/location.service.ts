import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import type {
  AddressSuggestion,
  ResolvedAddress,
} from './interfaces/map-provider.interface';
import type { AutocompleteQueryDto, GeocodeQueryDto, ReverseGeocodeQueryDto } from './dto';
import { LocationConfigService } from './location-config.service';
import { MapProviderRegistry } from './providers/map-provider.registry';

/**
 * The seam where mapping-provider work will happen.
 *
 * Every method here is already wired end to end - route, DTO, validation,
 * authorization - and refuses with 503 and a customer-facing sentence because no
 * provider is configured. Adding Google Maps at pre-deployment means binding a
 * provider (see providers/README.md); none of these signatures change, and no
 * customer, order or delivery workflow changes.
 *
 * There are no stub results anywhere in this file on purpose: a fabricated
 * suggestion or coordinate would silently become a wrong delivery address.
 */
@Injectable()
export class LocationService {
  constructor(
    private readonly registry: MapProviderRegistry,
    private readonly config: LocationConfigService,
  ) {}

  /** What the front ends read to decide between a map picker and the manual form. */
  providerStatus() {
    return this.registry.status();
  }

  async autocomplete(query: AutocompleteQueryDto): Promise<AddressSuggestion[]> {
    const provider = this.registry.require('autocomplete');
    const near =
      query.nearLatitude !== undefined && query.nearLongitude !== undefined
        ? { latitude: query.nearLatitude, longitude: query.nearLongitude }
        : undefined;
    return this.call(() =>
      provider.autocomplete!({
        input: query.input,
        near,
        countryCode: 'LK',
        sessionToken: query.sessionToken,
      }),
    );
  }

  async resolvePlace(placeId: string, sessionToken?: string): Promise<ResolvedAddress> {
    const provider = this.registry.require('autocomplete');
    return this.call(() => provider.resolve!(placeId, sessionToken));
  }

  async geocode(query: GeocodeQueryDto): Promise<ResolvedAddress[]> {
    const provider = this.registry.require('geocode');
    return this.call(() => provider.geocode!(query.address, 'LK'));
  }

  async reverseGeocode(query: ReverseGeocodeQueryDto): Promise<ResolvedAddress[]> {
    const provider = this.registry.require('reverseGeocode');
    return this.call(() =>
      provider.reverseGeocode!({ latitude: query.latitude, longitude: query.longitude }),
    );
  }

  logStartupState(): void {
    this.config.logStartupState();
  }

  /**
   * A provider failure must never surface as a 500 or leak a provider message
   * (which can contain the request, and therefore the customer's address).
   */
  private async call<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (err) {
      if (err instanceof ServiceUnavailableException) throw err;
      throw new ServiceUnavailableException(
        'Address lookup is unavailable right now. Please enter the address by hand.',
      );
    }
  }
}
