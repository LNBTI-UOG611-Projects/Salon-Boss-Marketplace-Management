import { Module } from '@nestjs/common';
import { BillingModule } from '../billing/billing.module';
import { AccountantController } from './accountant.controller';
import { AccountantService } from './accountant.service';
import { AdjustmentsService } from './adjustments.service';
import { CashService } from './cash.service';

/** Accountant workspace: financial review, collections, corrections, approvals and documents. */
@Module({
  imports: [BillingModule],
  controllers: [AccountantController],
  providers: [AccountantService, AdjustmentsService, CashService],
})
export class AccountantModule {}
