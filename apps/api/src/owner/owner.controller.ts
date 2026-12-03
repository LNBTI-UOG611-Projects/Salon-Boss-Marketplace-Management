import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { LoyaltyService } from '../loyalty/loyalty.service';
import { OrdersService } from '../orders/orders.service';
import { PeriodQuery } from '../insights/dto';
import { AuditRecordsService } from './audit-records.service';
import {
  AdjustPointsDto,
  AuditExportQuery,
  AuditQuery,
  CustomerListQuery,
  DefaultMoqDto,
  OrderListQuery,
  PageQuery,
  RiskThresholdsDto,
  SaveLoyaltyDto,
  VariantWholesaleDto,
  VisibilityDto,
  WholesaleListQuery,
} from './dto';
import { HealthService } from './health.service';
import { OversightService } from './oversight.service';
import { OwnerLoyaltyService } from './owner-loyalty.service';
import { WholesaleService } from './wholesale.service';

/** Minimal Express response used to send an export file. */
interface FileResponse {
  setHeader(name: string, value: string): void;
  send(body: Buffer): void;
}

/** Owner: dashboard, decision centre, departments, risks, customers and orders (read-only). */
@ApiTags('owner')
@ApiBearerAuth()
@RequirePermissions('owner.oversight')
@Controller('owner')
export class OwnerController {
  constructor(
    private readonly oversight: OversightService,
    private readonly orders: OrdersService,
  ) {}

  @Get('dashboard')
  dashboard() {
    return this.oversight.dashboard();
  }

  @Get('decisions')
  decisions() {
    return this.oversight.decisions();
  }

  @Get('departments')
  departments() {
    return this.oversight.departments();
  }

  @Get('risks')
  risks() {
    return this.oversight.risks();
  }

  @Put('risks/thresholds')
  saveThresholds(@CurrentUser() user: AuthUser, @Body() body: RiskThresholdsDto) {
    const { reason, ...thresholds } = body;
    return this.oversight.saveThresholds(user, thresholds, reason);
  }

  @RequirePermissions('owner.oversight', 'users.read')
  @Get('customers')
  customers(@Query() q: CustomerListQuery) {
    return this.oversight.customers(q);
  }

  @RequirePermissions('owner.oversight', 'orders.read')
  @Get('orders')
  orderList(@Query() q: OrderListQuery) {
    return this.oversight.orders(q);
  }

  @RequirePermissions('owner.oversight', 'orders.read')
  @Get('orders/:id')
  order(@Param('id', ParseUUIDPipe) id: string) {
    return this.orders.getAny(id);
  }
}

/** Owner: wholesale settings (prices, packs, MOQ, order step, storefront visibility). */
@ApiTags('owner-wholesale')
@ApiBearerAuth()
@RequirePermissions('wholesale.manage')
@Controller('owner/wholesale')
export class OwnerWholesaleController {
  constructor(private readonly wholesale: WholesaleService) {}

  @Get('products')
  list(@Query() q: WholesaleListQuery) {
    return this.wholesale.list(q);
  }

  @Get('products/:id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.wholesale.get(id);
  }

  @Put('variants/:id')
  updateVariant(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: VariantWholesaleDto) {
    return this.wholesale.updateVariant(user, id, body);
  }

  @Put('products/:id/visibility')
  productVisibility(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: VisibilityDto) {
    return this.wholesale.setProductVisibility(user, id, body.visible, body.reason);
  }

  @Put('default-moq')
  defaultMoq(@CurrentUser() user: AuthUser, @Body() body: DefaultMoqDto) {
    return this.wholesale.setDefaultMoq(user, body.value, body.reason);
  }

  @Get('categories')
  categories() {
    return this.wholesale.categories();
  }

  @Put('categories/:id/visibility')
  categoryVisibility(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: VisibilityDto) {
    return this.wholesale.setCategoryVisibility(user, id, body.visible, body.reason);
  }
}

/** Owner: loyalty programme rules, members and authorised point adjustments. */
@ApiTags('owner-loyalty')
@ApiBearerAuth()
@RequirePermissions('loyalty.manage')
@Controller('owner/loyalty')
export class OwnerLoyaltyController {
  constructor(
    private readonly ownerLoyalty: OwnerLoyaltyService,
    private readonly loyalty: LoyaltyService,
  ) {}

  @Get()
  overview() {
    return this.ownerLoyalty.overview();
  }

  @Put('config')
  save(@CurrentUser() user: AuthUser, @Body() body: SaveLoyaltyDto) {
    return this.loyalty.saveConfig(user, body.config, body.reason);
  }

  @Get('members')
  members(@Query() q: PageQuery) {
    return this.ownerLoyalty.members(q);
  }

  @Post('members/:userId/adjust')
  adjust(@CurrentUser() user: AuthUser, @Param('userId', ParseUUIDPipe) userId: string, @Body() body: AdjustPointsDto) {
    return this.ownerLoyalty.adjust(user, userId, body.points, body.reason);
  }
}

/** Owner: audit records (read-only) and exports. */
@ApiTags('owner-audit')
@ApiBearerAuth()
@RequirePermissions('audit.read')
@Controller('owner/audit')
export class OwnerAuditController {
  constructor(private readonly records: AuditRecordsService) {}

  @Get()
  list(@Query() q: AuditQuery) {
    const { page, ...filter } = q;
    return this.records.list(filter, page ?? 1);
  }

  @Get('overview')
  overview(@Query() q: PeriodQuery) {
    return this.records.overview(q.period ?? 'LAST_30', q.from, q.to);
  }

  @Get('pulse')
  pulse(@Query() q: PeriodQuery) {
    return this.records.pulse(q.period ?? 'LAST_30', q.from, q.to);
  }

  @Get(':id/inspect')
  inspect(@Param('id', ParseUUIDPipe) id: string) {
    return this.records.inspect(id);
  }

  @RequirePermissions('audit.read', 'audit.export')
  @ApiProduces('text/csv', 'application/pdf')
  @Get('export')
  async export(@CurrentUser() user: AuthUser, @Query() q: AuditExportQuery, @Res() res: FileResponse) {
    const { format, page: _page, ...filter } = q;
    const file = await this.records.exportRows(user, filter, format);
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.fileName}"`);
    res.setHeader('Content-Length', String(file.body.length));
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(file.body);
  }

  @Get(':id')
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.records.detail(id);
  }
}

/** Owner: system health (status lines only, never secrets). */
@ApiTags('owner-health')
@ApiBearerAuth()
@RequirePermissions('system.health')
@Controller('owner/health')
export class OwnerHealthController {
  constructor(private readonly health: HealthService) {}

  @Get()
  checks() {
    return this.health.checks();
  }
}
