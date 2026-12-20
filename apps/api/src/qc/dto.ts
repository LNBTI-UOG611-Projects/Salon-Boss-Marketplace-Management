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

/** Complete an order QC inspection (PASSED -> order becomes QC_PASSED; FAILED -> flagged for reinspection). */
export class SubmitQcInspectionDto {
  @ApiProperty({ enum: ['PASSED', 'FAILED'] })
  @IsIn(['PASSED', 'FAILED'])
  result!: 'PASSED' | 'FAILED';

  @ApiPropertyOptional({ example: 'QC-SEAL-2026-014' })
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
