import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from 'class-validator';
import {
  BUY_AGAIN_GROUPS,
  BUY_AGAIN_SORTS,
  MAX_REGULAR_PRODUCTS,
  ORDER_RANGES,
  type BuyAgainGroup,
  type BuyAgainSort,
  type OrderRange,
} from '@bossone/shared';

export class AddRegularProductsDto {
  @ApiProperty({ type: [String], description: 'Products to add to My Regular Products' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_REGULAR_PRODUCTS)
  @IsUUID('all', { each: true })
  productIds: string[];
}

export class RegularQuantityDto {
  @ApiPropertyOptional({ example: 6, nullable: true, description: 'Usual order quantity (sale units); null = the minimum order' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10000)
  quantity: number | null;
}

export class BuyAgainQueryDto {
  @ApiPropertyOptional({ description: 'Product name, SKU or brand' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ enum: BUY_AGAIN_GROUPS, default: 'all' })
  @IsOptional()
  @IsIn(BUY_AGAIN_GROUPS)
  group?: BuyAgainGroup;

  @ApiPropertyOptional({ description: 'Category slug' })
  @IsOptional()
  @Matches(/^[a-z0-9-]{1,80}$/)
  category?: string;

  @ApiPropertyOptional({ description: 'Brand slug' })
  @IsOptional()
  @Matches(/^[a-z0-9-]{1,80}$/)
  brand?: string;

  @ApiPropertyOptional({ enum: ORDER_RANGES, default: 'all' })
  @IsOptional()
  @IsIn(ORDER_RANGES)
  range?: OrderRange;

  @ApiPropertyOptional({ enum: BUY_AGAIN_SORTS, default: 'recent' })
  @IsOptional()
  @IsIn(BUY_AGAIN_SORTS)
  sort?: BuyAgainSort;
}
