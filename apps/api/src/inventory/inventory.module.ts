import { Global, Module } from '@nestjs/common';
import { CountDraftsService } from './count-drafts.service';
import { InventoryService } from './inventory.service';
import { LocationsService } from './locations.service';
import { OwnerStockController, StaffStockController } from './inventory.controller';
import { StockCountsService } from './stock-counts.service';

/** Physical stock, stock counts and locations. Global so orders can record dispatches. */
@Global()
@Module({
  controllers: [StaffStockController, OwnerStockController],
  providers: [InventoryService, StockCountsService, CountDraftsService, LocationsService],
  exports: [InventoryService, StockCountsService, CountDraftsService],
})
export class InventoryModule {}
