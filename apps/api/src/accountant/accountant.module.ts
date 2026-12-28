import { Module } from '@nestjs/common';
import { AccountantController } from './accountant.controller';
import { AccountantService } from './accountant.service';
import { AdjustmentsService } from './adjustments.service';

/** Accountant workspace: financial review, collections, corrections and approvals. */
@Module({
  controllers: [AccountantController],
  providers: [AccountantService, AdjustmentsService],
})
export class AccountantModule {}
