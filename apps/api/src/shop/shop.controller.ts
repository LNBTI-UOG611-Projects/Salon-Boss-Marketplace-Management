import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsUUID, Max, Min } from 'class-validator';
import type { AuthUser } from '../auth/auth-user';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { ShopService } from './shop.service';

export class AddToCartDto {
  @ApiProperty()
  @IsUUID()
  variantId: string;

  @ApiProperty({ example: 3 })
  @IsInt()
  @Min(1)
  @Max(10000)
  quantity: number;
}

export class SetQuantityDto {
  @ApiProperty({ example: 6 })
  @IsInt()
  @Min(1)
  @Max(10000)
  quantity: number;
}

export class RestockAlertDto {
  @ApiProperty()
  @IsBoolean()
  on: boolean;
}

export class WishlistAddDto {
  @ApiProperty()
  @IsUUID()
  productId: string;
}

@ApiTags('cart')
@ApiBearerAuth()
@RequirePermissions('account.self')
@Controller('cart')
export class CartController {
  constructor(private readonly shop: ShopService) {}

  @Get()
  get(@CurrentUser() user: AuthUser) {
    return this.shop.cart(user);
  }

  @Post('items')
  add(@CurrentUser() user: AuthUser, @Body() dto: AddToCartDto) {
    return this.shop.addToCart(user, dto.variantId, dto.quantity);
  }

  @Patch('items/:id')
  setQuantity(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SetQuantityDto) {
    return this.shop.setQuantity(user, id, dto.quantity);
  }

  @Delete('items/:id')
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.shop.removeItem(user, id);
  }

  @Post('items/:id/save-for-later')
  saveForLater(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.shop.saveForLater(user, id);
  }

  @Delete()
  clear(@CurrentUser() user: AuthUser) {
    return this.shop.clear(user);
  }
}

@ApiTags('wishlist')
@ApiBearerAuth()
@RequirePermissions('account.self')
@Controller('wishlist')
export class WishlistController {
  constructor(private readonly shop: ShopService) {}

  @Get()
  get(@CurrentUser() user: AuthUser) {
    return this.shop.wishlist(user);
  }

  @Post()
  add(@CurrentUser() user: AuthUser, @Body() dto: WishlistAddDto) {
    return this.shop.addToWishlist(user, dto.productId);
  }

  /** My Wishlist page (H17). */
  @Get('details')
  details(@CurrentUser() user: AuthUser) {
    return this.shop.wishlistPage(user);
  }

  @Put(':productId/restock-alert')
  restockAlert(@CurrentUser() user: AuthUser, @Param('productId', ParseUUIDPipe) productId: string, @Body() dto: RestockAlertDto) {
    return this.shop.setRestockAlert(user, productId, dto.on);
  }

  @Delete()
  clear(@CurrentUser() user: AuthUser) {
    return this.shop.clearWishlist(user);
  }

  @Delete(':productId')
  remove(@CurrentUser() user: AuthUser, @Param('productId', ParseUUIDPipe) productId: string) {
    return this.shop.removeFromWishlist(user, productId);
  }
}
