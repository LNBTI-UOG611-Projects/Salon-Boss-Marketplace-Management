import type { Coordinates, MapCapability } from '@bossone/shared';

/**
 * Provider-independent mapping contracts.
 *
 * Nothing in BOSSONE calls a mapping API today. These interfaces exist so that the
 * provider chosen at pre-deployment (Google Maps Platform: Places API (New),
 * Geocoding, Routes API Essentials) is plugged in behind them, and the customer,
 * order and delivery workflows never change.
 *
 * Rules for any implementation:
 *  - Credentials come from server-side configuration only (see LocationConfigService).
 *  - Raw provider responses are NOT persisted. Only coordinates the customer or staff
 *    confirmed, plus the opaque place id, reach the database.
 *  - A provider that cannot answer throws; it never returns an invented result.
 */

export interface AddressSuggestion {
  /** Opaque provider reference. Stored on an address only once the customer picks it. */
  placeId: string;
  /** Main line, e.g. "No. 48/2, Ward Place". */
  primaryText: string;
  /** Context line, e.g. "Colombo 07, Sri Lanka". */
  secondaryText: string | null;
}

export interface AutocompleteQuery {
  input: string;
  /** Bias results towards a point, when the caller has one. */
  near?: Coordinates;
  /** ISO 3166-1 alpha-2 restriction. BOSSONE passes 'LK'. */
  countryCode?: string;
  /** Opaque per-keystroke-session token, where the provider bills by session. */
  sessionToken?: string;
}

/** Structured postal parts, mapped onto BOSSONE's own address fields by the caller. */
export interface ResolvedAddress {
  placeId: string | null;
  formattedAddress: string;
  line1: string | null;
  line2: string | null;
  city: string | null;
  district: string | null;
  province: string | null;
  postalCode: string | null;
  countryCode: string;
  coordinates: Coordinates;
}

export interface RouteRequest {
  origin: Coordinates;
  destination: Coordinates;
  /** Provider-neutral travel mode. BOSSONE delivers by road. */
  mode?: 'driving' | 'motorcycle' | 'walking';
  departAt?: Date;
}

export interface RouteEstimate {
  distanceMetres: number;
  durationSeconds: number;
  /** Encoded polyline, when the provider returns one. Shown live; never stored. */
  polyline: string | null;
}

export interface AddressAutocompleteProvider {
  autocomplete(query: AutocompleteQuery): Promise<AddressSuggestion[]>;
  /** Full details for a suggestion the customer picked. */
  resolve(placeId: string, sessionToken?: string): Promise<ResolvedAddress>;
}

export interface GeocodingProvider {
  /** Written address -> coordinates. */
  geocode(address: string, countryCode?: string): Promise<ResolvedAddress[]>;
}

export interface ReverseGeocodingProvider {
  /** Coordinates -> written address. */
  reverseGeocode(at: Coordinates): Promise<ResolvedAddress[]>;
}

export interface RouteProvider {
  route(request: RouteRequest): Promise<RouteEstimate>;
}

/**
 * One provider object implements whichever capabilities it supports. The registry
 * checks `capabilities` before calling, so a partially capable provider is safe.
 */
export interface MapProvider
  extends Partial<AddressAutocompleteProvider>,
    Partial<GeocodingProvider>,
    Partial<ReverseGeocodingProvider>,
    Partial<RouteProvider> {
  /** Stable key used in configuration, e.g. 'google'. */
  readonly key: string;
  readonly capabilities: readonly MapCapability[];
}

/** Nest injection token for the configured provider (null when none is configured). */
export const MAP_PROVIDER = 'BOSSONE_MAP_PROVIDER';
