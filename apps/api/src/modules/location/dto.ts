import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsISO8601,
  IsIn,
  IsLatitude,
  IsLongitude,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  MaxLength,
} from 'class-validator';
import { LOCATION_SOURCES, type LocationSource } from '@bossone/shared';

/* ---------------- Salon branch coordinates ---------------- */

/**
 * Set or clear a branch pin. Both coordinates together or both omitted -
 * the service rejects one without the other.
 */
export class BranchCoordinatesDto {
  @ApiPropertyOptional({ example: 6.914712, description: 'Omit both coordinates to clear the pin' })
  @IsOptional()
  @IsLatitude()
  latitude?: number;

  @ApiPropertyOptional({ example: 79.861243 })
  @IsOptional()
  @IsLongitude()
  longitude?: number;

  @ApiPropertyOptional({ enum: LOCATION_SOURCES })
  @IsOptional()
  @IsIn(LOCATION_SOURCES)
  locationSource?: LocationSource;
}

/* ---------------- Delivery assignment ---------------- */

export class AssignDelivererDto {
  @ApiProperty({ description: 'User id of a staff member holding the DELIVERER role' })
  @IsUUID()
  delivererId: string;
}

export class StopTrackingDto {
  @ApiPropertyOptional({ example: 'Deliverer handed the consignment to another rider' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  reason?: string;
}

/* ---------------- GPS updates ---------------- */

/**
 * One GPS fix from a deliverer's device.
 *
 * `recordedAt` is the device clock and is used only to reject stale or
 * future-dated fixes. Everything shown to a customer uses the server clock.
 */
export class GpsUpdateDto {
  @ApiProperty({ example: 6.914712 })
  @IsLatitude()
  latitude: number;

  @ApiProperty({ example: 79.861243 })
  @IsLongitude()
  longitude: number;

  @ApiProperty({ example: '2026-11-25T08:21:04.000Z', description: 'Device clock, ISO 8601' })
  @IsISO8601()
  recordedAt: string;

  @ApiPropertyOptional({ example: 12.5, description: 'Horizontal accuracy in metres' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100_000)
  accuracyM?: number;

  @ApiPropertyOptional({ example: 148.2, description: 'Degrees clockwise from true north' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(360)
  headingDeg?: number;

  @ApiPropertyOptional({ example: 8.4, description: 'Metres per second' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(400)
  speedMps?: number;
}

/* ---------------- Future provider lookups (refused until configured) ---------------- */

export class AutocompleteQueryDto {
  @ApiProperty({ example: 'Ward Place Colombo' })
  @IsString()
  @MaxLength(200)
  input: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsLatitude()
  nearLatitude?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsLongitude()
  nearLongitude?: number;

  @ApiPropertyOptional({ description: 'Per-keystroke-session token, where the provider bills by session' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  sessionToken?: string;
}

export class GeocodeQueryDto {
  @ApiProperty({ example: 'No. 48/2, Ward Place, Colombo 07' })
  @IsString()
  @MaxLength(300)
  address: string;
}

export class ReverseGeocodeQueryDto {
  @ApiProperty({ example: 6.914712 })
  @IsLatitude()
  latitude: number;

  @ApiProperty({ example: 79.861243 })
  @IsLongitude()
  longitude: number;
}
