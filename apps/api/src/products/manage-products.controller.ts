import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import {
  CreateProductDto,
  ManageProductsQuery,
  RejectProductDto,
  SetPriceDto,
  UpdateProductDto,
} from './dto';
import { ProductsService } from './products.service';

/**
 * Staff product management (Workflow 02).
 * Stock Manager: create, edit, submit. Owner/Admin: approve, reject. Accountant: set prices.
 */
@ApiTags('manage-products')
@ApiBearerAuth()
@Controller('manage/products')
export class ManageProductsController {
  constructor(private readonly products: ProductsService) {}

  @Get()
  @RequirePermissions('products.read_all')
  list(@Query() query: ManageProductsQuery) {
    return this.products.listForStaff(query);
  }

  @Get(':id')
  @RequirePermissions('products.read_all')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.products.getForStaff(id);
  }

  @Post()
  @RequirePermissions('products.create')
  create(@Body() dto: CreateProductDto, @CurrentUser() user: AuthUser) {
    return this.products.create(dto, user.id);
  }

  @Patch(':id')
  @RequirePermissions('products.update')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.products.update(id, dto, user.id);
  }

  @Post(':id/submit')
  @HttpCode(200)
  @RequirePermissions('products.submit')
  submit(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.products.transition(id, 'submit', user.id);
  }

  @Post(':id/approve')
  @HttpCode(200)
  @RequirePermissions('products.approve')
  approve(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.products.transition(id, 'approve', user.id);
  }

  @Post(':id/reject')
  @HttpCode(200)
  @RequirePermissions('products.approve')
  reject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectProductDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.products.transition(id, 'reject', user.id, dto.reason);
  }

  @Post(':id/discontinue')
  @HttpCode(200)
  @RequirePermissions('products.discontinue')
  discontinue(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.products.transition(id, 'discontinue', user.id);
  }

  @Put(':id/variants/:variantId/price')
  @RequirePermissions('pricing.manage')
  setPrice(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('variantId', ParseUUIDPipe) variantId: string,
    @Body() dto: SetPriceDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.products.setPrice(id, variantId, dto, user.id);
  }
}
