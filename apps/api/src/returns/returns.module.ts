import { Module } from '@nestjs/common';
import { InventoryModule } from '../inventory/inventory.module';
import { CustomerReturnsController, ManageReturnsController, OwnerReturnsController } from './returns.controller';
import { ReturnsService } from './returns.service';

/**
 * Customer returns (§14.2): the customer's requested outcome, the Accountant's decision, the
 * warehouse receipt, QC's verification, the Stock Manager's classification and the Owner's
 * read-only oversight.
 */
@Module({
  imports: [InventoryModule],
  controllers: [CustomerReturnsController, ManageReturnsController, OwnerReturnsController],
  providers: [ReturnsService],
  exports: [ReturnsService],
})
export class ReturnsModule {}
