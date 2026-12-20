import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { LOYALTY_BENEFIT_CODES, LOYALTY_LEVEL_CODES, type LoyaltyBenefitCode, type LoyaltyCode } from '@bossone/shared';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsNumber, IsOptional, Max, Min, ValidateNested } from 'class-validator';

export class LoyaltyLevelConfigDto {
  @ApiProperty({ enum: LOYALTY_LEVEL_CODES })
  @IsIn(LOYALTY_LEVEL_CODES)
  code: LoyaltyCode;

  @ApiPropertyOptional({ nullable: true, example: 0, description: 'Points needed for the level. Null = not configured.' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000_000)
  minPoints: number | null;

  @ApiPropertyOptional({ nullable: true, example: null, description: 'Discount on new orders, percent (max 50). Null = none.' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(50)
  discountPercent: number | null;

  @ApiProperty({ enum: LOYALTY_BENEFIT_CODES, isArray: true })
  @IsArray()
  @ArrayMaxSize(LOYALTY_BENEFIT_CODES.length)
  @IsIn(LOYALTY_BENEFIT_CODES, { each: true })
  benefits: LoyaltyBenefitCode[];
}

export class LoyaltyConfigDto {
  @ApiPropertyOptional({ nullable: true, example: 0.01, description: 'Points per LKR 1 of a delivered, paid order. Null = not configured.' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 6 })
  @Min(0)
  @Max(10)
  pointsPerLkr: number | null;

  @ApiProperty({ type: [LoyaltyLevelConfigDto] })
  @IsArray()
  @ArrayMaxSize(LOYALTY_LEVEL_CODES.length)
  @ValidateNested({ each: true })
  @Type(() => LoyaltyLevelConfigDto)
  levels: LoyaltyLevelConfigDto[];
}
