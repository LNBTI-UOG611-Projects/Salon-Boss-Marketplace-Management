import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { INVOICE_SORTS, INVOICE_STATUSES, ORDER_RANGES, type InvoiceSort, type InvoiceStatus, type OrderRange } from '@bossone/shared';

export class ListInvoicesQueryDto {
  @ApiPropertyOptional({ enum: ['invoices', 'receipts'], default: 'invoices' })
  @IsOptional()
  @IsIn(['invoices', 'receipts'])
  kind?: 'invoices' | 'receipts';

  @ApiPropertyOptional({ description: 'Invoice, receipt or order number, or branch' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  q?: string;

  @ApiPropertyOptional({ enum: INVOICE_STATUSES })
  @IsOptional()
  @IsIn(INVOICE_STATUSES)
  status?: InvoiceStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  branch?: string;

  @ApiPropertyOptional({ enum: ORDER_RANGES })
  @IsOptional()
  @IsIn(ORDER_RANGES)
  range?: OrderRange;

  @ApiPropertyOptional({ enum: INVOICE_SORTS })
  @IsOptional()
  @IsIn(INVOICE_SORTS)
  sort?: InvoiceSort;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  page?: number;
}

export class CreditNoteLineInputDto {
  @ApiProperty()
  @IsUUID()
  orderItemId: string;

  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  quantity: number;
}

/** Staff contract (credit_notes.issue). Amounts come from the order's own prices, never from the request. */
export class IssueCreditNoteDto {
  @ApiProperty()
  @IsUUID()
  orderId: string;

  @ApiProperty({ example: '1 bottle damaged in delivery (inspection report)' })
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  reason: string;

  @ApiProperty({ type: [CreditNoteLineInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => CreditNoteLineInputDto)
  lines: CreditNoteLineInputDto[];
}

export class DocumentQueryDto {
  @ApiPropertyOptional({ enum: ['invoice', 'receipt'], default: 'invoice' })
  @IsOptional()
  @IsIn(['invoice', 'receipt'])
  kind?: 'invoice' | 'receipt';
}
