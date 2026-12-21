import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  PRICE_BRACKETS,
  PRODUCT_SORTS,
  STOCK_FILTERS,
  type StockFilter,
  PRODUCT_STATUSES,
  type PriceBracket,
  type ProductSort,
  type ProductStatus,
} from '@bossone/shared';

const SKU = /^[A-Z0-9][A-Z0-9-]{1,39}$/;
const SKU_MESSAGE = 'SKU must be 2-40 characters: capital letters, numbers and dashes';

const SLUG = /^[a-z0-9-]{1,80}$/;

/** "a,b,c" or repeated ?x=a&x=b -> ['a','b','c'] (max 20). */
const slugList = ({ value }: { value: unknown }) => {
  const parts = (Array.isArray(value) ? value : String(value ?? '').split(','))
    .map((v) => String(v).trim().toLowerCase())
    .filter(Boolean);
  return [...new Set(parts)].slice(0, 20);
};

export class ListProductsQuery {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ default: 24, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize: number = 24;

  @ApiPropertyOptional({ description: 'Search in product name, SKU or brand' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ description: 'Category slug; includes its subcategories', example: 'hair-care' })
  @IsOptional()
  @Matches(SLUG)
  category?: string;

  @ApiPropertyOptional({ description: 'Brand slug', example: 'wella-professionals' })
  @IsOptional()
  @Matches(SLUG)
  brand?: string;

  @ApiPropertyOptional({ enum: PRICE_BRACKETS.map((b) => b.value) })
  @IsOptional()
  @IsIn(PRICE_BRACKETS.map((b) => b.value))
  price?: PriceBracket;

  @ApiPropertyOptional({ description: 'Only products that are in stock' })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  inStock?: boolean;

  @ApiPropertyOptional({ enum: PRODUCT_SORTS.map((s) => s.value), default: 'featured' })
  @IsOptional()
  @IsIn(PRODUCT_SORTS.map((s) => s.value))
  sort?: ProductSort;

  @ApiPropertyOptional({ description: 'Several category slugs, comma separated (Shop All sidebar)', example: 'hair-care,skin-care' })
  @IsOptional()
  @Transform(slugList)
  @Matches(SLUG, { each: true })
  categories?: string[];

  @ApiPropertyOptional({ description: 'Several brand slugs, comma separated (Shop All sidebar)', example: 'keune,bellose' })
  @IsOptional()
  @Transform(slugList)
  @Matches(SLUG, { each: true })
  brands?: string[];

  @ApiPropertyOptional({ description: 'Lowest wholesale price (LKR)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100_000_000)
  minPrice?: number;

  @ApiPropertyOptional({ description: 'Highest wholesale price (LKR)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100_000_000)
  maxPrice?: number;

  @ApiPropertyOptional({ enum: STOCK_FILTERS, description: 'in = in stock, low = running low, out = out of stock' })
  @IsOptional()
  @IsIn(STOCK_FILTERS)
  stock?: StockFilter;
}

export class ManageProductsQuery extends ListProductsQuery {
  @ApiPropertyOptional({ enum: PRODUCT_STATUSES })
  @IsOptional()
  @IsIn(PRODUCT_STATUSES)
  status?: ProductStatus;
}

export class CreateVariantDto {
  @ApiProperty({ example: 'HC-001-1' })
  @Matches(SKU, { message: SKU_MESSAGE })
  sku: string;

  @ApiProperty({ example: 'Natural Black 60ml' })
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name: string;

  @ApiPropertyOptional({ example: { shade: 'Natural Black', size: '60ml' } })
  @IsOptional()
  @IsObject()
  attributes?: Record<string, string>;
}

export class CreateProductDto {
  @ApiProperty({ example: 'HC-001' })
  @Matches(SKU, { message: SKU_MESSAGE })
  sku: string;

  @ApiProperty({ example: 'Permanent Hair Colour Cream' })
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  brandId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiProperty({ type: [CreateVariantDto] })
  @ValidateNested({ each: true })
  @Type(() => CreateVariantDto)
  @ArrayMinSize(1)
  variants: CreateVariantDto[];
}

export class UpdateProductDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  brandId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  categoryId?: string;
}

export class RejectProductDto {
  @ApiProperty({ example: 'Images are missing and the SKU format is wrong' })
  @IsString()
  @MinLength(5)
  @MaxLength(1000)
  reason: string;
}

export class SetPriceDto {
  @ApiProperty({ example: '1850.00', description: 'Selling price in LKR, up to 2 decimals' })
  @Matches(/^\d{1,10}(\.\d{1,2})?$/, { message: 'price must be a positive amount like 1850.00' })
  price: string;

  @ApiPropertyOptional({ example: 'Supplier price increase' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
