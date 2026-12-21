import { Module } from '@nestjs/common';
import { ArticlesService } from './articles.service';
import { BannersService } from './banners.service';
import { OwnerContentController, PublicContentController, StaffContentController } from './content.controller';

/** Banners and Help Centre articles: Service Manager submits, Owner reviews and publishes. */
@Module({
  controllers: [StaffContentController, OwnerContentController, PublicContentController],
  providers: [BannersService, ArticlesService],
  exports: [BannersService, ArticlesService],
})
export class ContentModule {}
