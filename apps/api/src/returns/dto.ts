import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { RETURN_OUTCOMES, type ReturnOutcome } from '@bossone/shared';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, MaxLength, Min, ValidateNested } from 'class-validator';

export class ReturnRequestDto {
  @ApiProperty({ enum: RETURN_OUTCOMES })
  @IsIn(RETURN_OUTCOMES)
  requestedOutcome!: ReturnOutcome;

  @ApiPropertyOptional({ maxLength: 600 })
  @IsOptional()
  @IsString()
  @MaxLength(600)
  note?: string;
}

export class ReturnDecisionDto {
  @ApiProperty({ enum: RETURN_OUTCOMES })
  @IsIn(RETURN_OUTCOMES)
  outcome!: ReturnOutcome;

  @ApiProperty({ description: 'Whether the goods physically come back to the warehouse.' })
  @IsBoolean()
  returnAuthorised!: boolean;

  @ApiProperty({ maxLength: 600 })
  @IsString()
  @MaxLength(600)
  note!: string;
}

export class ReturnNoteDto {
  @ApiPropertyOptional({ maxLength: 600 })
  @IsOptional()
  @IsString()
  @MaxLength(600)
  note?: string;
}

export class ReturnCloseDto {
  @ApiProperty({ maxLength: 600 })
  @IsString()
  @MaxLength(600)
  note!: string;
}

export class ReturnVerifyLineDto {
  @ApiProperty()
  @IsUUID()
  orderItemId!: string;

  @ApiProperty({ minimum: 0 })
  @IsInt()
  @Min(0)
  verifiedQty!: number;

  @ApiPropertyOptional({ maxLength: 300 })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;

  /* QC's optional condition breakdown of the verified units. Must add up to verifiedQty. */
  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  qcGoodQty?: number;

  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  qcDamagedQty?: number;

  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  qcReviewQty?: number;
}

export class ReturnVerifyDto {
  @ApiProperty({ type: [ReturnVerifyLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => ReturnVerifyLineDto)
  lines!: ReturnVerifyLineDto[];

  @ApiPropertyOptional({ maxLength: 600 })
  @IsOptional()
  @IsString()
  @MaxLength(600)
  note?: string;
}

export class ReturnClassifyLineDto {
  @ApiProperty()
  @IsUUID()
  orderItemId!: string;

  @ApiProperty({ minimum: 0 })
  @IsInt()
  @Min(0)
  restockedQty!: number;

  @ApiProperty({ minimum: 0 })
  @IsInt()
  @Min(0)
  quarantinedQty!: number;

  @ApiProperty({ minimum: 0 })
  @IsInt()
  @Min(0)
  damagedQty!: number;
}

export class ReturnClassifyDto {
  @ApiProperty({ type: [ReturnClassifyLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => ReturnClassifyLineDto)
  lines!: ReturnClassifyLineDto[];

  @ApiProperty({ maxLength: 600 })
  @IsString()
  @MaxLength(600)
  note!: string;
}

export class ReturnBoardQueryDto {
  @ApiPropertyOptional({ enum: ['ALL', 'OPEN_ONLY', 'AWAITING_CLASSIFICATION', 'OPEN', 'AWAITING_RETURN', 'RECEIVED', 'QC_VERIFIED', 'CLASSIFIED', 'CLOSED', 'NO_RETURN_REQUIRED'] })
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;
}
