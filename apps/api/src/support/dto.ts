import {
  ATTACHMENT_TYPES,
  HELP_TOPICS,
  MAX_ATTACHMENT_BYTES,
  MAX_MESSAGE_LENGTH,
  MAX_SUBJECT_LENGTH,
  SUPPORT_ISSUE_CATEGORIES,
  SUPPORT_ISSUE_REASONS,
  THREAD_KINDS,
  THREAD_STATUSES,
  type HelpTopic,
  type ThreadKind,
  type ThreadStatus,
} from '@bossone/shared';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class AttachmentInputDto {
  @ApiProperty({ description: 'The `path` returned by the upload-url call' })
  @IsString()
  @MaxLength(300)
  path: string;

  @ApiProperty({ example: 'invoice.pdf' })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  name: string;

  @ApiProperty({ enum: ATTACHMENT_TYPES })
  @IsIn(ATTACHMENT_TYPES)
  contentType: string;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_ATTACHMENT_BYTES)
  size: number;
}

export class SendMessageDto {
  @ApiProperty({ maxLength: MAX_MESSAGE_LENGTH })
  @Transform(trim)
  @IsString()
  @MaxLength(MAX_MESSAGE_LENGTH)
  body: string = '';

  @ApiPropertyOptional({ type: AttachmentInputDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => AttachmentInputDto)
  attachment?: AttachmentInputDto;
}

export class CreateRequestDto {
  @ApiProperty({ maxLength: MAX_SUBJECT_LENGTH })
  @Transform(trim)
  @IsString()
  @MinLength(3, { message: 'Add a short subject (at least 3 characters)' })
  @MaxLength(MAX_SUBJECT_LENGTH)
  subject: string;

  @ApiProperty({ enum: HELP_TOPICS })
  @IsIn(HELP_TOPICS, { message: 'Choose a help topic' })
  topic: HelpTopic;

  @ApiProperty({ maxLength: MAX_MESSAGE_LENGTH })
  @Transform(trim)
  @IsString()
  @MinLength(5, { message: 'Tell us a little more (at least 5 characters)' })
  @MaxLength(MAX_MESSAGE_LENGTH)
  message: string;

  @ApiPropertyOptional({ type: AttachmentInputDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => AttachmentInputDto)
  attachment?: AttachmentInputDto;

  @ApiPropertyOptional({ format: 'uuid', description: 'Authorized order associated with this request' })
  @IsOptional()
  @IsUUID()
  orderId?: string;

  @ApiPropertyOptional({ enum: SUPPORT_ISSUE_CATEGORIES })
  @IsOptional()
  @IsIn(SUPPORT_ISSUE_CATEGORIES)
  issueCategory?: string;

  @ApiPropertyOptional({ enum: SUPPORT_ISSUE_REASONS })
  @IsOptional()
  @IsIn(SUPPORT_ISSUE_REASONS)
  issueReason?: string;

  @ApiPropertyOptional({ minLength: 16, maxLength: 80, description: 'Stable key reused when retrying the same submission' })
  @IsOptional()
  @IsString()
  @MinLength(16)
  @MaxLength(80)
  clientRequestId?: string;

  @ApiPropertyOptional({ type: () => [AffectedOrderLineDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => AffectedOrderLineDto)
  affectedLines?: AffectedOrderLineDto[];
}

export class AffectedOrderLineDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  orderItemId: string;

  @ApiProperty({ minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity: number;
}

export class UploadRequestDto {
  @ApiProperty({ enum: ATTACHMENT_TYPES })
  @IsIn(ATTACHMENT_TYPES, { message: 'Use a PDF, JPG, PNG, WEBP or DOCX file' })
  contentType: string;
}

export class ListThreadsQuery {
  @ApiPropertyOptional({ enum: THREAD_KINDS })
  @IsOptional()
  @IsIn(THREAD_KINDS)
  kind?: ThreadKind;

  @ApiPropertyOptional({ enum: THREAD_STATUSES })
  @IsOptional()
  @IsIn(THREAD_STATUSES)
  status?: ThreadStatus;

  @ApiPropertyOptional({ description: 'Search in subject, request number, order number or salon' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ description: 'Staff: only conversations assigned to me' })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  mine?: boolean;

  @ApiPropertyOptional({ format: 'uuid', description: 'Restrict customer history to one authorized order' })
  @IsOptional()
  @IsUUID()
  orderId?: string;

  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}

export class SetThreadStatusDto {
  @ApiProperty({ enum: THREAD_STATUSES })
  @IsIn(THREAD_STATUSES)
  status: ThreadStatus;
}

/** Staff contract: internal note on a conversation (never shown to the customer). */
export class InternalNoteDto {
  @ApiProperty({ maxLength: MAX_MESSAGE_LENGTH, example: 'Customer called; agreed to replace 1 bottle on next delivery.' })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_MESSAGE_LENGTH)
  body: string;
}
