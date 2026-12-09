import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  EXCEPTION_AREAS,
  EXCEPTION_SEVERITIES,
  EXCEPTION_STATUSES,
  EXCEPTION_TYPE_CODES,
  STAFF_ROLES,
  type ExceptionArea,
  type ExceptionSeverity,
  type ExceptionStatus,
  type ExceptionType,
  type Role,
} from '@bossone/shared';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsISO8601, IsNumber, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength } from 'class-validator';
import type { OwnerExceptionDecision } from './exceptions.service';

export class RaiseExceptionDto {
  @ApiProperty({ enum: EXCEPTION_TYPE_CODES })
  @IsIn(EXCEPTION_TYPE_CODES)
  type: ExceptionType;

  @ApiProperty({ enum: EXCEPTION_SEVERITIES })
  @IsIn(EXCEPTION_SEVERITIES)
  severity: ExceptionSeverity;

  @ApiProperty()
  @IsString()
  @MinLength(5)
  @MaxLength(160)
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  details?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  variantId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  orderId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  expectedQty?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  actualQty?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  expectedAmount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  actualAmount?: number;

  @ApiPropertyOptional({ description: 'Stock Manager only: physical stock correction to propose to the Owner' })
  @IsOptional()
  @IsInt()
  @Min(-1_000_000)
  @Max(1_000_000)
  proposedPhysicalDelta?: number;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  evidencePaths?: string[];

  @ApiPropertyOptional({ description: 'Send straight to the Owner for a decision' })
  @IsOptional()
  @IsBoolean()
  needsOwnerDecision?: boolean;
}

export class DepartmentUpdateDto {
  @ApiProperty({ enum: ['NOTE', 'RESOLVE'] })
  @IsIn(['NOTE', 'RESOLVE'])
  action: 'NOTE' | 'RESOLVE';

  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(2000)
  note: string;
}

export const OWNER_EXCEPTION_DECISIONS = ['REQUEST_INFO', 'SEND_TO_DEPARTMENT', 'RECORD_DECISION', 'APPROVE_CORRECTION', 'REJECT_CORRECTION', 'RESOLVE'] as const;

export class OwnerExceptionDecisionDto {
  @ApiProperty({ enum: OWNER_EXCEPTION_DECISIONS })
  @IsIn(OWNER_EXCEPTION_DECISIONS)
  decision: OwnerExceptionDecision;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(2000)
  note: string;
}

export class ExceptionListQuery {
  @ApiPropertyOptional({ enum: EXCEPTION_AREAS })
  @IsOptional()
  @IsIn(EXCEPTION_AREAS)
  area?: ExceptionArea;

  @ApiPropertyOptional({ enum: [...EXCEPTION_STATUSES, 'UNRESOLVED'] })
  @IsOptional()
  @IsIn([...EXCEPTION_STATUSES, 'UNRESOLVED'])
  status?: ExceptionStatus | 'UNRESOLVED';

  @ApiPropertyOptional({ enum: EXCEPTION_TYPE_CODES })
  @IsOptional()
  @IsIn(EXCEPTION_TYPE_CODES)
  type?: string;

  @ApiPropertyOptional({ enum: STAFF_ROLES })
  @IsOptional()
  @IsIn(STAFF_ROLES as Role[])
  department?: Role;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  variantId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601()
  from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601()
  to?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  take?: number;
}
