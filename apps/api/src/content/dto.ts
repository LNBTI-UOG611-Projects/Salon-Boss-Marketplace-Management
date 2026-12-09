import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CONTENT_LANGUAGES, HELP_TOPICS, type ContentLanguage, type HelpTopic } from '@bossone/shared';
import { IsIn, IsISO8601, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { REVIEW_DECISIONS, type ReviewDecision } from './review';

export class BannerFieldsDto {
  @ApiProperty({ example: 'Keune colour week' })
  @IsString()
  @MaxLength(90)
  heading: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(240)
  description?: string;

  @ApiProperty({ example: '/brands/keune', description: 'A page on this website' })
  @IsString()
  @MaxLength(300)
  linkUrl: string;

  @ApiPropertyOptional({ description: 'Path from the image upload endpoint' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  imagePath?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  mobileImagePath?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601()
  displayFrom?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601()
  displayTo?: string;
}

export const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'] as const;

export class ImageUploadDto {
  @ApiProperty({ enum: IMAGE_EXTENSIONS })
  @IsIn(IMAGE_EXTENSIONS)
  extension: (typeof IMAGE_EXTENSIONS)[number];
}

export class ReviewDecisionDto {
  @ApiProperty({ enum: REVIEW_DECISIONS })
  @IsIn(REVIEW_DECISIONS)
  decision: ReviewDecision;

  @ApiPropertyOptional({ description: 'Required to reject or request changes' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class PublishBannerDto {
  @ApiPropertyOptional({ description: 'Leave empty to publish now' })
  @IsOptional()
  @IsISO8601()
  publishAt?: string;
}

export class ReasonDto {
  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  reason: string;
}

export class ArticleFieldsDto {
  @ApiProperty({ enum: CONTENT_LANGUAGES })
  @IsIn(CONTENT_LANGUAGES)
  language: ContentLanguage;

  @ApiProperty()
  @IsString()
  @MaxLength(140)
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  summary?: string;

  @ApiProperty()
  @IsString()
  @MaxLength(20000)
  body: string;
}

export class ArticleCreateDto extends ArticleFieldsDto {
  @ApiProperty({ example: 'how-to-pay-online' })
  @IsString()
  @MaxLength(80)
  slug: string;

  @ApiPropertyOptional({ enum: HELP_TOPICS })
  @IsOptional()
  @IsIn(HELP_TOPICS)
  topic?: HelpTopic;
}

export class LanguageQuery {
  @ApiPropertyOptional({ enum: CONTENT_LANGUAGES, default: 'EN' })
  @IsOptional()
  @IsIn(CONTENT_LANGUAGES)
  lang?: ContentLanguage;
}

export class UnpublishArticleDto extends ReasonDto {
  @ApiProperty({ enum: CONTENT_LANGUAGES })
  @IsIn(CONTENT_LANGUAGES)
  language: ContentLanguage;
}
