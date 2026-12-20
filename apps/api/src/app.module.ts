import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuditModule } from './audit/audit.module';
import { AuthGuard } from './auth/auth.guard';
import { AuthModule } from './auth/auth.module';
import { PermissionsGuard } from './auth/permissions.guard';
import { StorageModule } from './common/storage/storage.module';
import { PrismaModule } from './prisma/prisma.module';
import { NotificationsModule } from './notifications/notifications.module';
import { LoyaltyModule } from './loyalty/loyalty.module';
import { CustomersModule } from './customers/customers.module';
import { ProductsModule } from './products/products.module';
import { OrdersModule } from './orders/orders.module';
import { ReturnsModule } from './returns/returns.module';
import { SupportModule } from './support/support.module';
import { ShoppingModule } from './shopping/shopping.module';
import { ShopModule } from './shop/shop.module';
import { PrivacyModule } from './privacy/privacy.module';
import { ContentModule } from './content/content.module';
import { BillingModule } from './billing/billing.module';
import { InventoryModule } from './inventory/inventory.module';
import { ExceptionsModule } from './exceptions/exceptions.module';
import { WarehouseModule } from './warehouse/warehouse.module';
import { QcModule } from './qc/qc.module';
import { HealthController } from './health.controller';

@Module({
  imports: [
    PrismaModule,
    AuditModule,
    StorageModule,
    AuthModule,
    NotificationsModule,
    LoyaltyModule,
    CustomersModule,
    ProductsModule,
    OrdersModule,
    ReturnsModule,
    SupportModule,
    ShoppingModule,
    ShopModule,
    PrivacyModule,
    ContentModule,
    BillingModule,
    InventoryModule,
    ExceptionsModule,
    WarehouseModule,
    QcModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
})
export class AppModule {}
