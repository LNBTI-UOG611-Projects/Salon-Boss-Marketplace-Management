import { Module } from '@nestjs/common';
import { ProductsModule } from '../products/products.module';
import { CartController, WishlistController } from './shop.controller';
import { ShopService } from './shop.service';

/** Section B (Member 02): cart and wishlist. */
@Module({
  imports: [ProductsModule],
  controllers: [CartController, WishlistController],
  providers: [ShopService],
})
export class ShopModule {}
