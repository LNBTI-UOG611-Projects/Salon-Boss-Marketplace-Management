import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { RECEIPT_SOURCES, type ReceiptSource } from '@bossone/shared';

/** Query filters for the Stock Manager Warehouse Inventory table (UI03). */
export class WarehouseInventoryQueryDto {
  @ApiPropertyOptional({ description: 'Search by SKU, product name, variant, or brand' })
  @IsOptional()
  @IsString()
  q?: string;

  @ApiPropertyOptional({ enum: ['ALL', 'AVAILABLE', 'LOW', 'OUT', 'HIDDEN'] })
  @IsOptional()
  @IsIn(['ALL', 'AVAILABLE', 'LOW', 'OUT', 'HIDDEN'])
  filter?: 'ALL' | 'AVAILABLE' | 'LOW' | 'OUT' | 'HIDDEN';

  @ApiPropertyOptional({ enum: ['ALL', 'retail', 'bulk'] })
  @IsOptional()
  @IsIn(['ALL', 'retail', 'bulk'])
  tier?: 'ALL' | 'retail' | 'bulk';

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}

/** Single line item inside a Goods Received Note (GRN) draft or confirmation. */
export class ReceiptLineInputDto {
  @ApiProperty()
  @IsUUID()
  variantId!: string;

  @ApiProperty({ minimum: 0, description: 'Units printed on supplier delivery bill / PO' })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  documentedQty!: number;

  @ApiProperty({ minimum: 0, description: 'Units physically counted at the warehouse dock' })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  actualQty!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(400)
  note?: string;
}

/** Create or update an inbound StockReceipt (GRN). */
export class SaveReceiptDto {
  @ApiPropertyOptional({ description: 'Set when updating an existing DRAFT receipt' })
  @IsOptional()
  @IsUUID()
  id?: string;

  @ApiProperty({ enum: RECEIPT_SOURCES })
  @IsIn([...RECEIPT_SOURCES])
  source!: ReceiptSource;

  @ApiProperty({ example: 'Keune Haircosmetics Lanka' })
  @IsString()
  @MaxLength(160)
  consignor!: string;

  @ApiPropertyOptional({ example: 'INV-KEU-8841' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  reference?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  locationId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @ApiProperty({ type: [ReceiptLineInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ReceiptLineInputDto)
  lines!: ReceiptLineInputDto[];
}

/** One picked product line inside a customer order collection record. */
export class CollectionLineInputDto {
  @ApiProperty()
  @IsUUID()
  orderItemId!: string;

  @ApiProperty({ minimum: 0 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  pickedQty!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(400)
  note?: string;
}

/** Create or update a warehouse order collection (picking) record. */
export class SaveCollectionDto {
  @ApiProperty()
  @IsUUID()
  orderId!: string;

  @ApiPropertyOptional({ example: 'WH-BILL-9042' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  billRef?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @ApiProperty({ type: [CollectionLineInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CollectionLineInputDto)
  lines!: CollectionLineInputDto[];
}

/** Save carton count, tamper seal ID, and packing notes for an order before QC handoff. */
export class SavePackingDto {
  @ApiProperty({ minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  cartons!: number;

  @ApiPropertyOptional({ example: 'SEAL-WH01-4410' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  sealId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

/** Query parameters for the Stock Activity History ledger (UI09). */
export class ActivityQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  q?: string;

  @ApiPropertyOptional({ description: 'Filter by StockMovementKind or category group' })
  @IsOptional()
  @IsString()
  kind?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}
