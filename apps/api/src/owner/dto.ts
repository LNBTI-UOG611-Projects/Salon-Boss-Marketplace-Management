import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AUDIT_AREAS, AUDIT_GROUPS, ORDER_STATUSES, STAFF_ROLES, VERIFICATION_STATUSES, type AuditArea, type AuditGroup, type OrderStatus, type Role } from '@bossone/shared';
import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsISO8601, IsNumber, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { LoyaltyConfigDto } from '../loyalty/dto';

export class PageQuery {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(100)
  pageSize?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;
}

export const WHOLESALE_VIEWS = ['ALL', 'STOREFRONT', 'HIDDEN', 'OVERRIDES', 'UNPRICED'] as const;

export class WholesaleListQuery extends PageQuery {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  @ApiPropertyOptional({ enum: WHOLESALE_VIEWS })
  @IsOptional()
  @IsIn(WHOLESALE_VIEWS)
  view?: (typeof WHOLESALE_VIEWS)[number];
}

export class VariantWholesaleDto {
  @ApiPropertyOptional({ description: 'LKR per sale unit (one item, or one pack when sold by the pack)' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(10_000_000)
  price?: number;

  @ApiPropertyOptional({ nullable: true, description: 'Units in one pack. Null = sold as single units.' })
  @IsOptional()
  @IsInt()
  @Min(2)
  @Max(10_000)
  unitsPerPack?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  packLabel?: string | null;

  @ApiPropertyOptional({ nullable: true, description: 'Product MOQ. Null removes the override (default MOQ applies). 0 = no minimum.' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  moqOverride?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10_000)
  orderIncrement?: number;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason: string;
}

export class DefaultMoqDto {
  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(0)
  @Max(100_000)
  value: number;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason: string;
}

export class VisibilityDto {
  @ApiProperty()
  @IsBoolean()
  visible: boolean;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason: string;
}

export class SaveLoyaltyDto {
  @ApiProperty({ type: LoyaltyConfigDto })
  @ValidateNested()
  @Type(() => LoyaltyConfigDto)
  config: LoyaltyConfigDto;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason: string;
}

export class AdjustPointsDto {
  @ApiProperty({ example: 50, description: 'Positive to add, negative to deduct' })
  @IsInt()
  @Min(-100_000)
  @Max(100_000)
  points: number;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason: string;
}

export class RiskThresholdsDto {
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(720)
  orderDelayHours: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(720)
  deliveryDelayHours: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(720)
  supportReplyHours: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(90)
  approvalWaitDays: number | null;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason: string;
}

export class CustomerListQuery extends PageQuery {
  @ApiPropertyOptional({ enum: VERIFICATION_STATUSES })
  @IsOptional()
  @IsIn(VERIFICATION_STATUSES)
  verification?: string;
}

export class OrderListQuery extends PageQuery {
  @ApiPropertyOptional({ enum: ORDER_STATUSES })
  @IsOptional()
  @IsIn(ORDER_STATUSES)
  status?: OrderStatus;

  @ApiPropertyOptional({ enum: ['PAID', 'UNPAID'] })
  @IsOptional()
  @IsIn(['PAID', 'UNPAID'])
  payment?: 'PAID' | 'UNPAID';
}

export class AuditQuery {
  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601()
  from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601()
  to?: string;

  @ApiPropertyOptional({ example: 'banner' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  action?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  actorId?: string;

  @ApiPropertyOptional({ enum: STAFF_ROLES })
  @IsOptional()
  @IsIn(STAFF_ROLES as Role[])
  department?: Role;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  entityId?: string;

  @ApiPropertyOptional({ enum: AUDIT_AREAS })
  @IsOptional()
  @IsIn(AUDIT_AREAS)
  area?: AuditArea;

  @ApiPropertyOptional({ enum: AUDIT_GROUPS, description: 'BUSINESS = everything but people and security; SECURITY = people and security; EXPORTS = data exports' })
  @IsOptional()
  @IsIn(AUDIT_GROUPS)
  group?: AuditGroup;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;
}

export class AuditExportQuery extends AuditQuery {
  @ApiProperty({ enum: ['csv', 'pdf'] })
  @IsIn(['csv', 'pdf'])
  format: 'csv' | 'pdf';
}
