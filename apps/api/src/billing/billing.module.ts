import { Module } from '@nestjs/common';
import { BillingController, ManageCreditNotesController } from './billing.controller';
import { BillingService } from './billing.service';

/** Invoices, receipts, credit notes (with PDFs) and the loyalty page. */
@Module({
  controllers: [BillingController, ManageCreditNotesController],
  providers: [BillingService],
  exports: [BillingService],
})
export class BillingModule {}
