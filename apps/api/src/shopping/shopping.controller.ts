import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { AddRegularProductsDto, BuyAgainQueryDto, RegularQuantityDto } from './dto';
import { ShoppingService } from './shopping.service';

/** My Regular Products (H13) and Buy Again (H14). */
@ApiTags('account-shopping')
@ApiBearerAuth()
@RequirePermissions('account.self')
@Controller('account')
export class ShoppingController {
  constructor(private readonly shopping: ShoppingService) {}

  @Get('regular-products')
  regular(@CurrentUser() user: AuthUser) {
    return this.shopping.regular(user);
  }

  @Post('regular-products')
  add(@CurrentUser() user: AuthUser, @Body() dto: AddRegularProductsDto) {
    return this.shopping.addRegular(user, dto.productIds);
  }

  /** Adds every available regular product to the cart at its usual quantity. */
  @Post('regular-products/add-to-cart')
  @HttpCode(200)
  toCart(@CurrentUser() user: AuthUser) {
    return this.shopping.regularToCart(user);
  }

  @Patch('regular-products/:productId')
  setQuantity(
    @CurrentUser() user: AuthUser,
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() dto: RegularQuantityDto,
  ) {
    return this.shopping.setRegularQuantity(user, productId, dto.quantity ?? null);
  }

  @Delete('regular-products/:productId')
  @HttpCode(204)
  remove(@CurrentUser() user: AuthUser, @Param('productId', ParseUUIDPipe) productId: string) {
    return this.shopping.removeRegular(user, productId);
  }

  @Get('buy-again')
  buyAgain(@CurrentUser() user: AuthUser, @Query() query: BuyAgainQueryDto) {
    return this.shopping.buyAgain(user, query);
  }
}
