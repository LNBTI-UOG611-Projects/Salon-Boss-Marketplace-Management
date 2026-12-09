import { Module } from '@nestjs/common';
import { CatalogueService } from './catalogue.service';
import { ManageProductsController } from './manage-products.controller';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';

@Module({
  controllers: [ProductsController, ManageProductsController],
  providers: [ProductsService, CatalogueService],
  exports: [ProductsService, CatalogueService],
})
export class ProductsModule {}
