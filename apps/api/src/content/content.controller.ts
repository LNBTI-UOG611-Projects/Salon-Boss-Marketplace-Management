import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user';
import { CurrentUser, Public, RequirePermissions } from '../auth/decorators';
import { ArticlesService } from './articles.service';
import { BannersService } from './banners.service';
import {
  ArticleCreateDto,
  ArticleFieldsDto,
  BannerFieldsDto,
  ImageUploadDto,
  LanguageQuery,
  PublishBannerDto,
  ReasonDto,
  ReviewDecisionDto,
  UnpublishArticleDto,
} from './dto';

/**
 * Service Manager contract: write and submit banners and Help Centre articles.
 * Service Managers cannot review or publish (no content.review permission).
 */
@ApiTags('staff-content')
@ApiBearerAuth()
@RequirePermissions('content.submit')
@Controller('staff/content')
export class StaffContentController {
  constructor(
    private readonly banners: BannersService,
    private readonly articles: ArticlesService,
  ) {}

  @Get('banners')
  bannerList() {
    return this.banners.list();
  }

  @Post('banners')
  createBanner(@CurrentUser() user: AuthUser, @Body() body: BannerFieldsDto) {
    return this.banners.create(user, body);
  }

  @Put('banners/:id/draft')
  editBanner(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: BannerFieldsDto) {
    return this.banners.editDraft(user, id, body);
  }

  @Post('banners/:id/submit')
  submitBanner(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.banners.submit(user, id);
  }

  @Post('banners/:id/revise')
  reviseBanner(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.banners.revise(user, id);
  }

  @Post('banners/image-upload')
  bannerImage(@Body() body: ImageUploadDto) {
    return this.banners.imageUpload(body.extension);
  }

  @Get('articles')
  articleList() {
    return this.articles.list();
  }

  @Post('articles')
  createArticle(@CurrentUser() user: AuthUser, @Body() body: ArticleCreateDto) {
    return this.articles.create(user, body);
  }

  @Put('articles/:id/draft')
  saveArticle(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: ArticleFieldsDto) {
    return this.articles.saveDraft(user, id, body);
  }

  @Post('article-versions/:versionId/submit')
  submitArticle(@CurrentUser() user: AuthUser, @Param('versionId', ParseUUIDPipe) versionId: string) {
    return this.articles.submit(user, versionId);
  }
}

/** Owner: review and publish banners and Help Centre articles. */
@ApiTags('owner-content')
@ApiBearerAuth()
@RequirePermissions('content.review')
@Controller('owner/content')
export class OwnerContentController {
  constructor(
    private readonly banners: BannersService,
    private readonly articles: ArticlesService,
  ) {}

  @Get('banners')
  bannerList() {
    return this.banners.list();
  }

  @Get('banners/:id')
  banner(@Param('id', ParseUUIDPipe) id: string) {
    return this.banners.get(id);
  }

  @Post('banner-versions/:versionId/review')
  reviewBanner(@CurrentUser() user: AuthUser, @Param('versionId', ParseUUIDPipe) versionId: string, @Body() body: ReviewDecisionDto) {
    return this.banners.review(user, versionId, body.decision, body.note);
  }

  @Post('banners/:id/publish')
  publishBanner(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: PublishBannerDto) {
    return this.banners.publish(user, id, body.publishAt);
  }

  @Post('banners/:id/withdraw')
  withdrawBanner(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: ReasonDto) {
    return this.banners.withdraw(user, id, body.reason);
  }

  @Get('articles')
  articleList() {
    return this.articles.list();
  }

  @Get('articles/:id')
  article(@Param('id', ParseUUIDPipe) id: string) {
    return this.articles.get(id);
  }

  @Post('article-versions/:versionId/review')
  reviewArticle(@CurrentUser() user: AuthUser, @Param('versionId', ParseUUIDPipe) versionId: string, @Body() body: ReviewDecisionDto) {
    return this.articles.review(user, versionId, body.decision, body.note);
  }

  @Post('article-versions/:versionId/publish')
  publishArticle(@CurrentUser() user: AuthUser, @Param('versionId', ParseUUIDPipe) versionId: string) {
    return this.articles.publish(user, versionId);
  }

  @Post('articles/:id/unpublish')
  unpublishArticle(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: UnpublishArticleDto) {
    return this.articles.unpublish(user, id, body.language, body.reason);
  }
}

/** Customers and guests: only published content. */
@ApiTags('catalogue')
@Controller('catalogue')
export class PublicContentController {
  constructor(
    private readonly banners: BannersService,
    private readonly articles: ArticlesService,
  ) {}

  @Public()
  @Get('banners')
  liveBanners() {
    return this.banners.live();
  }

  @Public()
  @Get('help-articles')
  liveArticles(@Query() q: LanguageQuery) {
    return this.articles.live(q.lang ?? 'EN');
  }
}
