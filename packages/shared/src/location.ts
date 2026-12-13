/**
 * Location contracts shared by the API, the website and the mobile apps.
 *
 * Scope note: this is the location *foundation*. No mapping provider is wired up.
 * Everything here works with coordinates that a customer or a staff member
 * confirmed, or that a deliverer's own device reported. Nothing here fabricates
 * a position, a route or an autocomplete suggestion.
 */

/* ================= Stored pins ================= */

/** Must match the `LocationSource` enum in schema.prisma. */
export const LOCATION_SOURCES = ['MANUAL', 'DEVICE_GPS', 'GEOCODED', 'STAFF_VERIFIED'] as const;
export type LocationSource = (typeof LOCATION_SOURCES)[number];

/** A confirmed point. Both numbers are present or the whole pin is absent - never one alone. */
export interface Coordinates {
  latitude: number;
  longitude: number;
}

export const LATITUDE_RANGE = { min: -90, max: 90 } as const;
export const LONGITUDE_RANGE = { min: -180, max: 180 } as const;

/** Coordinates are stored at 6 decimal places (about 0.11 m at the equator). */
export const COORDINATE_DECIMALS = 6;

export function isValidLatitude(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= LATITUDE_RANGE.min && value <= LATITUDE_RANGE.max;
}

export function isValidLongitude(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= LONGITUDE_RANGE.min && value <= LONGITUDE_RANGE.max;
}

/**
 * Both coordinates together, or neither. Returns the reason when the pair is unusable,
 * so the API and both front ends show the same message.
 */
export function coordinatePairProblem(
  latitude: number | null | undefined,
  longitude: number | null | undefined,
): string | null {
  const hasLat = latitude !== null && latitude !== undefined;
  const hasLng = longitude !== null && longitude !== undefined;
  if (!hasLat && !hasLng) return null;
  if (hasLat !== hasLng) return 'A map pin needs both a latitude and a longitude';
  if (!isValidLatitude(latitude)) return 'Latitude must be between -90 and 90';
  if (!isValidLongitude(longitude)) return 'Longitude must be between -180 and 180';
  return null;
}

/** Rounds to the stored precision. Keeps the database and the UI showing the same number. */
export function roundCoordinate(value: number): number {
  return Number(value.toFixed(COORDINATE_DECIMALS));
}

/* ================= Delivery tracking ================= */

/** Must match the `DeliveryTrackingState` enum in schema.prisma. */
export const DELIVERY_TRACKING_STATES = ['PENDING', 'ACTIVE', 'PAUSED', 'COMPLETED', 'CANCELLED'] as const;
export type DeliveryTrackingState = (typeof DELIVERY_TRACKING_STATES)[number];

/** Tracking is over for good in these states: no updates accepted, no live position served. */
export const TERMINAL_TRACKING_STATES: readonly DeliveryTrackingState[] = ['COMPLETED', 'CANCELLED'];

export function isTerminalTrackingState(state: DeliveryTrackingState): boolean {
  return TERMINAL_TRACKING_STATES.includes(state);
}

/**
 * Tuning for GPS collection. Every number is a default that the API overrides from the
 * environment (see LocationConfigService) - nothing is hardcoded at the call sites.
 */
export const GPS_DEFAULTS = {
  /** How often the deliverer's device takes a fix while a delivery is active. */
  updateIntervalSeconds: 12,
  /** Floor and ceiling the API accepts for a configured interval. */
  minIntervalSeconds: 10,
  maxIntervalSeconds: 15,
  /** Updates closer together than this are accepted but not written (the last one wins). */
  minWriteIntervalSeconds: 8,
  /** A fix older than this is stale and rejected. */
  maxFixAgeSeconds: 120,
  /** A fix dated this far in the future means a wrong device clock; rejected. */
  maxClockSkewSeconds: 60,
  /** Reported accuracy worse than this is not worth showing a customer. */
  maxAccuracyMetres: 500,
  /** Distance below which an update is treated as the same place and not written. */
  minMovementMetres: 15,
} as const;

/** The deliverer's current position, as served to an authorized viewer. */
export interface DelivererPositionDto extends Coordinates {
  /** Reported accuracy in metres, when the device gave one. */
  accuracyM: number | null;
  /** Degrees clockwise from true north, when the device gave one. */
  headingDeg: number | null;
  /** Metres per second, when the device gave one. */
  speedMps: number | null;
  /** Server time the API accepted this fix (ISO). Client clocks are never shown. */
  at: string;
}

/** Live tracking for one order. `position` is null until the first accepted update. */
export interface DeliveryTrackingDto {
  orderId: string;
  state: DeliveryTrackingState;
  /** True only while the API will accept and serve updates. */
  live: boolean;
  /** The frozen destination pin for this order, when checkout captured one. */
  destination: Coordinates | null;
  position: DelivererPositionDto | null;
  /** How often the deliverer's device should report, in seconds. */
  updateIntervalSeconds: number;
  /** Set once tracking has ended, with the plain-language reason. */
  stoppedReason: string | null;
}

/** What staff see about who is carrying an order. */
export interface DeliveryAssignmentDto {
  orderId: string;
  orderNumber: string;
  delivererId: string;
  delivererName: string | null;
  state: DeliveryTrackingState;
  assignedAt: string;
  trackingStartedAt: string | null;
  trackingStoppedAt: string | null;
  stoppedReason: string | null;
}

/** One GPS fix posted by a deliverer's device. */
export interface GpsUpdateInput extends Coordinates {
  accuracyM?: number;
  headingDeg?: number;
  speedMps?: number;
  /** When the device recorded the fix (ISO). Used only for staleness checks. */
  recordedAt: string;
}

/** The API's answer to a posted fix. A rejected fix is not an error the driver must act on. */
export interface GpsUpdateResultDto {
  accepted: boolean;
  /** Set when the fix was not written: 'stale', 'duplicate', 'inaccurate', 'not-tracking'. */
  skipped: 'stale' | 'duplicate' | 'inaccurate' | 'not-tracking' | null;
  /** Interval the device should use from now on (lets the server slow clients down). */
  updateIntervalSeconds: number;
  state: DeliveryTrackingState;
}

/* ================= Socket.IO contract ================= */

/** Socket.IO namespace for delivery tracking. */
export const DELIVERY_SOCKET_NAMESPACE = '/delivery';

/** Room name for one order. Membership is granted by the server only after an authorization check. */
export function deliveryRoom(orderId: string): string {
  return `delivery:${orderId}`;
}

/** Server -> client events. */
export const DELIVERY_EVENTS = {
  locationUpdated: 'delivery.location.updated',
  trackingStarted: 'delivery.tracking.started',
  trackingStopped: 'delivery.tracking.stopped',
} as const;

/** Client -> server events. */
export const DELIVERY_CLIENT_EVENTS = {
  subscribe: 'delivery.subscribe',
  unsubscribe: 'delivery.unsubscribe',
} as const;

export interface DeliveryLocationUpdatedEvent {
  orderId: string;
  position: DelivererPositionDto;
}

export interface DeliveryTrackingStartedEvent {
  orderId: string;
  updateIntervalSeconds: number;
}

export interface DeliveryTrackingStoppedEvent {
  orderId: string;
  state: DeliveryTrackingState;
  reason: string | null;
}

/* ================= Provider readiness ================= */

/**
 * Mapping capabilities the application may ask for. Each is answered by a provider
 * configured at deployment time; with no provider configured every call is refused
 * with a clear "not configured" error rather than a made-up result.
 */
export const MAP_CAPABILITIES = ['autocomplete', 'geocode', 'reverseGeocode', 'route'] as const;
export type MapCapability = (typeof MAP_CAPABILITIES)[number];

/** What the front ends read to decide whether to offer a map picker or a manual form. */
export interface MapProviderStatusDto {
  /** Provider key, e.g. 'google'. Null when none is configured. */
  provider: string | null;
  configured: boolean;
  /** Capabilities that are actually usable right now. */
  capabilities: MapCapability[];
  /**
   * Browser/SDK key for the configured provider, when that provider needs one client side.
   * Null while no provider is configured. The server never returns a server-only secret here.
   */
  clientKey: string | null;
}

/* ================= Geometry ================= */

const EARTH_RADIUS_M = 6_371_008.8;

/** Great-circle distance in metres. Used for movement thresholds, not for driving distance. */
export function distanceMetres(a: Coordinates, b: Coordinates): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}
