import { Module } from '@nestjs/common';
import { ProductsModule } from '../products/products.module';
import { ShoppingController } from './shopping.controller';
import { ShoppingService } from './shopping.service';

/** Customer account lists: My Regular Products (H13) and Buy Again (H14). */
@Module({
  imports: [ProductsModule],
  controllers: [ShoppingController],
  providers: [ShoppingService],
})
export class ShoppingModule {}
