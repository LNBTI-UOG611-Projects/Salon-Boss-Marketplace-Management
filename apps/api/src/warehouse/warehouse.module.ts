import { Module } from '@nestjs/common';
import { WarehouseDashboardService } from './warehouse-dashboard.service';
import { WarehouseFulfilmentService } from './warehouse-fulfilment.service';
import { WarehouseReceivingService } from './warehouse-receiving.service';
import { StaffGoalsController, WarehouseController } from './warehouse.controller';

/**
 * Stock Manager Warehouse Module:
 * Dashboard KPIs, Inventory Catalog, Lot Details, Inbound GRN Receiving,
 * Order Stock Collection, Order Packing, Activity Ledger, Reports, and Staff Goals.
 */
@Module({
  controllers: [WarehouseController, StaffGoalsController],
  providers: [
    WarehouseDashboardService,
    WarehouseReceivingService,
    WarehouseFulfilmentService,
  ],
  exports: [
    WarehouseDashboardService,
    WarehouseReceivingService,
    WarehouseFulfilmentService,
  ],
})
export class WarehouseModule {}
