import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ADJUSTMENT_TYPES, PAYMENT_METHODS, PERIODS, REFUND_METHODS, TRANSACTION_KINDS, DOCUMENT_TYPES, type AdjustmentType, type Period, type RefundMethod } from '@bossone/shared';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsNumber, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';

/** Search, filters, period and paging shared by every accountant list. */
export class AccListQuery {
  @ApiPropertyOptional({ description: 'Order number, customer, branch or reference' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;

  @ApiPropertyOptional({ enum: PERIODS })
  @IsOptional()
  @IsIn(PERIODS)
  period?: Period;

  @ApiPropertyOptional({ example: '2026-11-01' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  from?: string;

  @ApiPropertyOptional({ example: '2026-11-20' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  to?: string;

  @ApiPropertyOptional({ enum: PAYMENT_METHODS })
  @IsOptional()
  @IsIn(PAYMENT_METHODS)
  method?: (typeof PAYMENT_METHODS)[number];

  @ApiPropertyOptional({ description: 'Filter value; allowed values depend on the list' })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Z_]{2,40}$/)
  status?: string;

  @ApiPropertyOptional({ description: 'Order (fulfilment) status' })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Z_]{2,40}$/)
  orderStatus?: string;

  @ApiPropertyOptional({ enum: [...ADJUSTMENT_TYPES, ...TRANSACTION_KINDS, ...DOCUMENT_TYPES] })
  @IsOptional()
  @IsIn([...ADJUSTMENT_TYPES, ...TRANSACTION_KINDS, ...DOCUMENT_TYPES])
  type?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100_000)
  page?: number;

  @ApiPropertyOptional({ default: 20, description: 'Up to 1000 (used for exports)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(1000)
  pageSize?: number;
}

export class ClosingDayQuery {
  @ApiProperty({ example: '2026-11-20' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date!: string;
}

export class RecordHandoverDto {
  @ApiProperty()
  @IsUUID()
  delivererId!: string;

  @ApiProperty({ type: [String], description: 'COD collections being handed over' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true })
  collectionIds!: string[];

  @ApiProperty({ example: 91000, description: 'Cash physically counted (LKR)' })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100_000_000)
  countedAmount!: number;

  @ApiPropertyOptional({ maxLength: 600 })
  @IsOptional()
  @IsString()
  @MaxLength(600)
  note?: string;
}

export class DifferenceReviewDto {
  @ApiProperty({ enum: ['NOTE', 'INVESTIGATING', 'RESOLVED'] })
  @IsIn(['NOTE', 'INVESTIGATING', 'RESOLVED'])
  action!: 'NOTE' | 'INVESTIGATING' | 'RESOLVED';

  @ApiProperty({ maxLength: 1000 })
  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  note!: string;
}

export class CreateAdjustmentDto {
  @ApiProperty()
  @IsUUID()
  orderId!: string;

  @ApiProperty({ enum: ADJUSTMENT_TYPES })
  @IsIn(ADJUSTMENT_TYPES)
  type!: AdjustmentType;

  @ApiProperty({ example: 14700, description: 'Corrected amount the customer owes for this order (LKR)' })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100_000_000)
  adjustedAmount!: number;

  @ApiProperty({ maxLength: 600 })
  @IsString()
  @MinLength(5)
  @MaxLength(600)
  reason!: string;

  @ApiPropertyOptional({ maxLength: 120, description: 'Delivery slip, photo or document reference' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  evidenceRef?: string;
}

export class AdjustmentDecisionDto {
  @ApiProperty()
  @IsBoolean()
  approve!: boolean;

  @ApiProperty({ maxLength: 600 })
  @IsString()
  @MinLength(3)
  @MaxLength(600)
  note!: string;
}

export class RecordRefundDto {
  @ApiProperty()
  @IsUUID()
  orderId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  returnCaseId?: string;

  @ApiProperty({ example: 14700 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(100_000_000)
  amount!: number;

  @ApiProperty({ enum: REFUND_METHODS })
  @IsIn(REFUND_METHODS)
  method!: RefundMethod;

  @ApiProperty({ maxLength: 80, description: 'Bank transfer, receipt or gateway reversal reference' })
  @IsString()
  @MinLength(3)
  @MaxLength(80)
  reference!: string;

  @ApiPropertyOptional({ maxLength: 600 })
  @IsOptional()
  @IsString()
  @MaxLength(600)
  note?: string;
}
