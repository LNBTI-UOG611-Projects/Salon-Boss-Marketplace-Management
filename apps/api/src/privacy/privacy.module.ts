import { Module } from '@nestjs/common';
import { PrivacyController } from './privacy.controller';
import { PrivacyService } from './privacy.service';
import { SecurityService } from './security.service';

/** Account security (H21) and privacy (H22). */
@Module({
  controllers: [PrivacyController],
  providers: [SecurityService, PrivacyService],
})
export class PrivacyModule {}
