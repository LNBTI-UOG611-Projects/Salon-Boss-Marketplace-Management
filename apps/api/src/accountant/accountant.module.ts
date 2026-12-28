import { Module } from '@nestjs/common';
import { AccountantController } from './accountant.controller';
import { AccountantService } from './accountant.service';
import { AdjustmentsService } from './adjustments.service';
import { CashService } from './cash.service';

/** Accountant workspace: financial review, collections, corrections and approvals. */
@Module({
  controllers: [AccountantController],
  providers: [AccountantService, AdjustmentsService, CashService],
})
export class AccountantModule {}
