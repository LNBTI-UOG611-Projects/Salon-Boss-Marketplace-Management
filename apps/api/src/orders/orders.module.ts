import { Module } from '@nestjs/common';
import { LocationModule } from '../modules/location/location.module';
import { ProductsModule } from '../products/products.module';
import { SupportModule } from '../support/support.module';
import { HomeController } from './home.controller';
import { HomeService } from './home.service';
import { ManageCancellationsController, ManageOrdersController, OrdersController, PayHereController } from './orders.controller';
import { InspectionsService } from './inspections.service';
import { OrdersService } from './orders.service';
import { ShopSettingsService } from './shop-settings.service';

/** Section C: checkout, orders, payments (PayHere) and delivery tracking; personalised home. */
@Module({
  imports: [ProductsModule, SupportModule, LocationModule],
  controllers: [OrdersController, ManageOrdersController, ManageCancellationsController, PayHereController, HomeController],
  providers: [OrdersService, ShopSettingsService, HomeService, InspectionsService],
  exports: [OrdersService, ShopSettingsService],
})
export class OrdersModule {}
