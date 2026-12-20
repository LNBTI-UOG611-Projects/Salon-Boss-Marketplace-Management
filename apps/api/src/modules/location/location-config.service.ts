import { Injectable, Logger } from '@nestjs/common';
import { GPS_DEFAULTS, type MapCapability, type MapProviderStatusDto } from '@bossone/shared';

/**
 * Location settings, read once from the environment.
 *
 * Nothing about GPS timing or provider credentials is hardcoded at a call site:
 * every consumer asks this service. Pre-deployment sets MAPS_PROVIDER and the
 * provider's keys; until then `provider` is null and no mapping call is possible.
 */
export interface GpsLimits {
  updateIntervalSeconds: number;
  minWriteIntervalSeconds: number;
  maxFixAgeSeconds: number;
  maxClockSkewSeconds: number;
  maxAccuracyMetres: number;
  minMovementMetres: number;
}

function int(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < min || value > max) {
    Logger.warn(`${name}="${raw}" is outside ${min}-${max}; using ${fallback}`, 'LocationConfig');
    return fallback;
  }
  return Math.round(value);
}

@Injectable()
export class LocationConfigService {
  private readonly log = new Logger(LocationConfigService.name);

  readonly gps: GpsLimits = {
    updateIntervalSeconds: int(
      'DELIVERY_GPS_INTERVAL_SECONDS',
      GPS_DEFAULTS.updateIntervalSeconds,
      GPS_DEFAULTS.minIntervalSeconds,
      GPS_DEFAULTS.maxIntervalSeconds,
    ),
    minWriteIntervalSeconds: int('DELIVERY_GPS_MIN_WRITE_SECONDS', GPS_DEFAULTS.minWriteIntervalSeconds, 1, 120),
    maxFixAgeSeconds: int('DELIVERY_GPS_MAX_FIX_AGE_SECONDS', GPS_DEFAULTS.maxFixAgeSeconds, 10, 900),
    maxClockSkewSeconds: int('DELIVERY_GPS_MAX_CLOCK_SKEW_SECONDS', GPS_DEFAULTS.maxClockSkewSeconds, 5, 600),
    maxAccuracyMetres: int('DELIVERY_GPS_MAX_ACCURACY_METRES', GPS_DEFAULTS.maxAccuracyMetres, 10, 5_000),
    minMovementMetres: int('DELIVERY_GPS_MIN_MOVEMENT_METRES', GPS_DEFAULTS.minMovementMetres, 0, 500),
  };

  /** Provider key from MAPS_PROVIDER, e.g. 'google'. Null = no mapping provider configured. */
  get providerKey(): string | null {
    return process.env.MAPS_PROVIDER?.trim() || null;
  }

  /**
   * Server-side provider credential. Read on demand and never logged, never returned
   * by any endpoint, never sent to a browser or a mobile app.
   */
  get serverKey(): string | null {
    return process.env.MAPS_SERVER_KEY?.trim() || null;
  }

  /**
   * Browser/SDK key, which is public by design and restricted by referrer or bundle id
   * in the provider console. Separate from the server key on purpose.
   */
  get clientKey(): string | null {
    return process.env.MAPS_CLIENT_KEY?.trim() || null;
  }

  /** True only when a provider key AND its server credential are both present. */
  get configured(): boolean {
    return !!this.providerKey && !!this.serverKey;
  }

  /** Safe for any signed-in caller: says what is available, never a server secret. */
  status(capabilities: readonly MapCapability[]): MapProviderStatusDto {
    return {
      provider: this.providerKey,
      configured: this.configured,
      capabilities: [...capabilities],
      clientKey: this.configured ? this.clientKey : null,
    };
  }

  logStartupState(): void {
    if (this.configured) {
      this.log.log(`Mapping provider "${this.providerKey}" configured`);
    } else {
      this.log.log('No mapping provider configured - manual address entry only');
    }
  }
}
