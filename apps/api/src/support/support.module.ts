import { Module } from '@nestjs/common';
import { ManageSupportController, SupportController } from './support.controller';
import { SupportService } from './support.service';

/** Section D: order chats and support requests. */
@Module({
  controllers: [SupportController, ManageSupportController],
  providers: [SupportService],
  exports: [SupportService],
})
export class SupportModule {}
