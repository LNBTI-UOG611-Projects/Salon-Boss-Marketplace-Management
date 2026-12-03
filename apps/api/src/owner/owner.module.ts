import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { FinanceModule } from '../finance/finance.module';
import { GoalsModule } from '../goals/goals.module';
import { OrdersModule } from '../orders/orders.module';
import { ProductsModule } from '../products/products.module';
import { AuditRecordsService } from './audit-records.service';
import { ErrorMonitor } from './error-monitor';
import { HealthService } from './health.service';
import {
  OwnerAuditController,
  OwnerController,
  OwnerHealthController,
  OwnerLoyaltyController,
  OwnerWholesaleController,
} from './owner.controller';
import { OversightService } from './oversight.service';
import { OwnerLoyaltyService } from './owner-loyalty.service';
import { WholesaleService } from './wholesale.service';

/**
 * Main Owner/Admin workspace: oversight, wholesale settings, loyalty, audit and health.
 * Reviews and decisions for banners, articles, stock counts, exceptions, finance, goals and staff
 * live in their own modules (content, inventory, exceptions, finance, goals, staff).
 */
@Module({
  imports: [ProductsModule, OrdersModule, FinanceModule, GoalsModule],
  controllers: [OwnerController, OwnerWholesaleController, OwnerLoyaltyController, OwnerAuditController, OwnerHealthController],
  providers: [
    OversightService,
    WholesaleService,
    OwnerLoyaltyService,
    AuditRecordsService,
    HealthService,
    ErrorMonitor,
    { provide: APP_INTERCEPTOR, useExisting: ErrorMonitor },
  ],
  exports: [HealthService, ErrorMonitor, WholesaleService, AuditRecordsService, OversightService],
})
export class OwnerModule {}
