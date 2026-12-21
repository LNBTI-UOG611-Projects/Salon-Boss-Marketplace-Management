import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

/** Per-item quality verification checks submitted by the Quality Controller. */
export class QcLineInputDto {
  @ApiProperty()
  @IsUUID()
  orderItemId!: string;

  @ApiProperty({ minimum: 0 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  passedQty!: number;

  @ApiProperty({ minimum: 0 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  failedQty!: number;

  @ApiProperty()
  @IsBoolean()
  labelOk!: boolean;

  @ApiProperty()
  @IsBoolean()
  quantityOk!: boolean;

  @ApiProperty()
  @IsBoolean()
  sealOk!: boolean;

  @ApiProperty()
  @IsBoolean()
  conditionOk!: boolean;

  @ApiProperty()
  @IsBoolean()
  expiryOk!: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(400)
  defectNote?: string;
}

/** Complete an order QC inspection (PASSED -> order becomes QC_PASSED; FAILED -> returned to Stock Manager & defective units quarantined). */
export class SubmitQcInspectionDto {
  @ApiProperty({ enum: ['PASSED', 'FAILED'] })
  @IsIn(['PASSED', 'FAILED'])
  result!: 'PASSED' | 'FAILED';

  @ApiPropertyOptional({ example: 'HOLO-0004' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  stickerRef?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @ApiProperty({ type: [QcLineInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => QcLineInputDto)
  lines!: QcLineInputDto[];
}

/**
 * QC clearance decision on a Warehouse Quarantine Lot (`inventory_levels.quarantined_qty`):
 * - `releaseQty`: units cleared by QC -> returned to sellable available stock (`RELEASED_FROM_QUARANTINE`).
 * - `damageQty`: units rejected by QC -> moved from quarantine to damaged stock (`MARKED_DAMAGED`) for Stock Manager write-off.
 */
export class ResolveQuarantineLotDto {
  @ApiProperty({ minimum: 0, description: 'Quarantined units cleared as sellable' })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  releaseQty!: number;

  @ApiProperty({ minimum: 0, description: 'Quarantined units confirmed damaged/defective' })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  damageQty!: number;

  @ApiProperty({ description: 'QC inspection findings recorded in stock movement ledger' })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  note!: string;
}
