import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { STOCK_COUNT_STATUSES, type StockCountStatus } from '@bossone/shared';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export const STOCK_ACTIONS = ['RECEIVE', 'DAMAGE', 'WRITE_OFF', 'QUARANTINE', 'RELEASE', 'RESTOCK_RETURN'] as const;
export type StockAction = (typeof STOCK_ACTIONS)[number];

export class StockMoveDto {
  @ApiProperty({ enum: STOCK_ACTIONS })
  @IsIn(STOCK_ACTIONS)
  action: StockAction;

  @ApiProperty({ example: 12 })
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  quantity: number;

  @ApiProperty({ example: 'GRN-4028 from importer' })
  @IsString()
  @MaxLength(500)
  reason: string;
}

export class StockConfigDto {
  @ApiPropertyOptional({ nullable: true, description: 'Low-stock warning level. Null = no warning.' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  lowStockAt?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  locationId?: string | null;
}

export class StockCountLineInputDto {
  @ApiProperty()
  @IsUUID()
  variantId: string;

  @ApiProperty({ example: 48 })
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  countedQty: number;

  @ApiPropertyOptional({ description: 'Required when the count differs from the system quantity' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;

  @ApiPropertyOptional({ description: 'Path returned by the evidence upload endpoint' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  evidencePath?: string;
}

export class StockCountSubmitDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;

  @ApiPropertyOptional({ description: 'A count the Owner returned for correction' })
  @IsOptional()
  @IsUUID()
  revisesId?: string;

  @ApiProperty({ type: [StockCountLineInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => StockCountLineInputDto)
  lines: StockCountLineInputDto[];
}

export const COUNT_DECISIONS = ['APPROVE', 'REJECT', 'REQUEST_CORRECTION'] as const;

export class StockCountDecisionDto {
  @ApiProperty({ enum: COUNT_DECISIONS })
  @IsIn(COUNT_DECISIONS)
  decision: (typeof COUNT_DECISIONS)[number];

  @ApiPropertyOptional({ description: 'Required to reject or request a correction' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class StockCountListQuery {
  @ApiPropertyOptional({ enum: STOCK_COUNT_STATUSES })
  @IsOptional()
  @IsIn(STOCK_COUNT_STATUSES)
  status?: StockCountStatus;
}

export const STOCK_FLAGS = ['LOW_STOCK', 'OUT_OF_STOCK', 'NOT_TRACKED', 'AVAILABILITY_MISMATCH', 'TRACKED'] as const;

export class StockListQuery {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ enum: STOCK_FLAGS })
  @IsOptional()
  @IsIn(STOCK_FLAGS)
  flag?: (typeof STOCK_FLAGS)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 25 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(100)
  pageSize?: number;
}

export class LocationCreateDto {
  @ApiProperty({ example: 'CMB-MAIN' })
  @IsString()
  @Matches(/^[A-Za-z0-9-]{2,20}$/, { message: 'Use 2-20 letters, numbers or dashes for the code' })
  code: string;

  @ApiProperty({ example: 'Main Warehouse, Colombo' })
  @IsString()
  @MaxLength(120)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class LocationUpdateDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export const EVIDENCE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'] as const;

export class EvidenceUploadDto {
  @ApiProperty({ enum: EVIDENCE_EXTENSIONS })
  @IsIn(EVIDENCE_EXTENSIONS)
  extension: (typeof EVIDENCE_EXTENSIONS)[number];
}

export class CountCandidateQuery {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) q?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() locationId?: string;
  @ApiPropertyOptional({ minimum: 1, maximum: 50 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50) take?: number;
}

export class CountDraftLineDto {
  @ApiProperty() @IsUUID() variantId!: string;
  @ApiProperty({ minimum: 0 }) @IsInt() @Min(0) countedQty!: number;
  @ApiPropertyOptional({ maxLength: 300 }) @IsOptional() @IsString() @MaxLength(300) reason?: string;
  @ApiPropertyOptional({ maxLength: 400 }) @IsOptional() @IsString() @MaxLength(400) evidencePath?: string;
}

export class SaveCountDraftDto {
  @ApiPropertyOptional({ description: 'Omit to start a new draft.' }) @IsOptional() @IsUUID() id?: string;
  @ApiPropertyOptional({ maxLength: 500 }) @IsOptional() @IsString() @MaxLength(500) note?: string;
  @ApiPropertyOptional({ description: 'A second staff member who watched the count.' }) @IsOptional() @IsUUID() witnessId?: string;
  @ApiPropertyOptional({ description: 'The bay or zone counted.' }) @IsOptional() @IsUUID() locationId?: string;

  @ApiProperty({ type: [CountDraftLineDto] })
  @IsArray()
  @ArrayMaxSize(400)
  @ValidateNested({ each: true })
  @Type(() => CountDraftLineDto)
  lines!: CountDraftLineDto[];
}
