import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ORDER_GROUPS, ORDER_RANGES, ORDER_STATUSES, PAYMENT_METHODS, PAYMENT_STATUSES, type OrderGroup, type OrderRange, type OrderStatus, type PaymentMethod, type PaymentStatus } from '@bossone/shared';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { EVIDENCE_TYPES, EVIDENCE_VIDEO_MAX_BYTES } from '@bossone/shared';
import { Transform, Type } from 'class-transformer';

export class PlaceOrderDto {
  @ApiProperty()
  @IsUUID()
  addressId: string;

  @ApiProperty({ enum: PAYMENT_METHODS })
  @IsIn(PAYMENT_METHODS)
  paymentMethod: PaymentMethod;

  @ApiPropertyOptional({ example: 'Deliver to the 2nd floor dispensary' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  @ApiProperty({ description: 'Random UUID made by the browser for this checkout (stops duplicate orders)' })
  @IsUUID()
  checkoutToken: string;
}

/** H10: the customer asks to cancel; the Accountant decides. */
export class CancellationRequestBodyDto {
  @ApiProperty({ example: 'Ordered the wrong size' })
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  reason: string;
}

/** Staff contract (cancellations.decide). */
export class CancellationDecisionDto {
  @ApiProperty({ example: true, description: 'true = approve (order cancelled, stock released), false = reject' })
  @IsBoolean()
  approve: boolean;

  @ApiPropertyOptional({ example: 'Approved. Stock released.' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

/** Buy again (H14): the whole order, or only these order lines. */
export class ReorderDto {
  @ApiPropertyOptional({ type: [String], description: 'Order line ids; leave out to add the whole order' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('4', { each: true })
  itemIds?: string[];
}

/** Staff contract (delivery.update): Deliverer arrived at the branch. */
export class DeliveryArrivedDto {
  @ApiPropertyOptional({ example: 'At the back entrance' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

/** Staff contract (delivery.update): cash collected on delivery. */
export class CodCollectionDto {
  @ApiProperty({ example: 25000, description: 'LKR collected now. The order is PAID only when the collected total reaches the order total.' })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(100_000_000)
  amount: number;

  @ApiPropertyOptional({ example: 'Balance to be collected tomorrow' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

/** H09: one live photo or video for the inspection. */
export class EvidenceUploadBodyDto {
  @ApiPropertyOptional({ description: 'Order line the photo is about' })
  @IsOptional()
  @IsUUID()
  orderItemId?: string;

  @ApiProperty({ example: 'IMG_0042.jpg' })
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name: string;

  @ApiProperty({ enum: EVIDENCE_TYPES })
  @IsIn(EVIDENCE_TYPES)
  type: string;

  @ApiProperty({ example: 2400000 })
  @IsInt()
  @Min(1)
  @Max(EVIDENCE_VIDEO_MAX_BYTES)
  size: number;
}

export class InspectionLineDto {
  @ApiProperty()
  @IsUUID()
  orderItemId: string;

  @ApiProperty({ example: 10 }) @IsInt() @Min(0) @Max(1_000_000) accepted: number;
  @ApiProperty({ example: 1 }) @IsInt() @Min(0) @Max(1_000_000) damaged: number;
  @ApiProperty({ example: 0 }) @IsInt() @Min(0) @Max(1_000_000) missing: number;
  @ApiProperty({ example: 0 }) @IsInt() @Min(0) @Max(1_000_000) incorrect: number;
  @ApiProperty({ example: 0 }) @IsInt() @Min(0) @Max(1_000_000) rejected: number;

  @ApiPropertyOptional({ example: 'Seal broken on one bottle' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class InspectionSubmitDto {
  @ApiProperty({ type: [InspectionLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => InspectionLineDto)
  lines: InspectionLineDto[];

  @ApiPropertyOptional({ example: 'Deliverer took the damaged bottle back' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class AdvanceOrderDto {
  @ApiProperty({ enum: ORDER_STATUSES })
  @IsIn(ORDER_STATUSES)
  status: OrderStatus;

  @ApiPropertyOptional({ example: 'Van 2, driver Samantha' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class ListOrdersQuery {
  @ApiPropertyOptional({ enum: ORDER_STATUSES })
  @IsOptional()
  @IsIn(ORDER_STATUSES)
  status?: OrderStatus;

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
  @Min(1)
  @Max(100)
  pageSize?: number;
}

/** My Orders (H07): tab, search, branch, timeframe and page. */
export class OrderHistoryQuery {
  @ApiPropertyOptional({ enum: PAYMENT_STATUSES, description: 'Filter payment status before pagination' })
  @IsOptional()
  @IsIn(PAYMENT_STATUSES)
  paymentStatus?: PaymentStatus;

  @ApiPropertyOptional({ enum: ORDER_GROUPS, default: 'all' })
  @IsOptional()
  @IsIn(ORDER_GROUPS)
  group?: OrderGroup;

  @ApiPropertyOptional({ description: 'Order number (BO-2026-00125 or 125), product name, SKU or brand' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ description: 'Delivery branch (address id)' })
  @IsOptional()
  @IsUUID()
  branch?: string;

  @ApiPropertyOptional({ enum: ORDER_RANGES, default: 'all' })
  @IsOptional()
  @IsIn(ORDER_RANGES)
  range?: OrderRange;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  pageSize?: number;
}
