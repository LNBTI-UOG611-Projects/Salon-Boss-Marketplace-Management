import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import {
  ActivityQueryDto,
  SaveCollectionDto,
  SavePackingDto,
  SaveReceiptDto,
  WarehouseInventoryQueryDto,
} from './dto';
import { WarehouseDashboardService } from './warehouse-dashboard.service';
import { WarehouseFulfilmentService } from './warehouse-fulfilment.service';
import { WarehouseReceivingService } from './warehouse-receiving.service';

/**
 * Stock Manager Operational Endpoints (`@Controller('staff/warehouse')`).
 *
 * Protected by `stock.count` permission (assigned exclusively to `STOCK_MANAGER`).
 */
@ApiTags('staff-warehouse')
@ApiBearerAuth()
@RequirePermissions('stock.count')
@Controller('staff/warehouse')
export class WarehouseController {
  constructor(
    private readonly dashboardService: WarehouseDashboardService,
    private readonly receivingService: WarehouseReceivingService,
    private readonly fulfilmentService: WarehouseFulfilmentService,
  ) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'Live Stock Manager dashboard KPIs, quick access counters, and activity feed' })
  dashboard() {
    return this.dashboardService.dashboard();
  }

  @Get('inventory')
  @ApiOperation({ summary: 'Paginated warehouse inventory catalog with deduction breakdown and pack tiers' })
  inventory(@Query() query: WarehouseInventoryQueryDto) {
    return this.dashboardService.warehouseInventory(query);
  }

  @Get('inventory/:variantIdOrSku')
  @ApiOperation({ summary: 'Detailed stock ledger, before/after movements, and active reservations for one SKU' })
  variantDetail(@Param('variantIdOrSku') variantIdOrSku: string) {
    return this.dashboardService.variantDetail(variantIdOrSku);
  }

  /* ---------------- Inbound Receiving (GRN) ---------------- */

  @Get('receipts')
  @ApiOperation({ summary: 'List GRN inbound receipts and today receiving stats' })
  receipts(@Query('source') source?: string, @Query('q') q?: string) {
    return this.receivingService.board(source, q);
  }

  @Post('receipts')
  @ApiOperation({ summary: 'Create or update a DRAFT inbound GRN receipt' })
  saveReceiptDraft(@CurrentUser() user: AuthUser, @Body() dto: SaveReceiptDto) {
    return this.receivingService.saveDraft(user, dto);
  }

  @Post('receipts/:id/confirm')
  @ApiOperation({ summary: 'Confirm GRN receipt, post RECEIVED stock movements, and raise variance exceptions' })
  confirmReceipt(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.receivingService.confirmReceipt(user, id);
  }

  /* ---------------- Order Stock Collection ---------------- */

  @Get('collections')
  @ApiOperation({ summary: 'Order stock collection board: awaiting orders and recorded collections' })
  collections(@Query('q') q?: string) {
    return this.fulfilmentService.collectionBoard(q);
  }

  @Get('collections/order/:orderId')
  @ApiOperation({ summary: 'Load order line items to record or inspect warehouse collection' })
  orderForCollection(@Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.fulfilmentService.getOrderForCollection(orderId);
  }

  @Post('collections')
  @ApiOperation({ summary: 'Create or update a DRAFT order collection record' })
  saveCollection(@CurrentUser() user: AuthUser, @Body() dto: SaveCollectionDto) {
    return this.fulfilmentService.saveCollectionDraft(user, dto);
  }

  @Post('collections/:id/confirm')
  @ApiOperation({ summary: 'Confirm order collection, mark order PICKED, and raise shortage exceptions' })
  confirmCollection(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.fulfilmentService.confirmCollection(user, id);
  }

  /* ---------------- Order Preparation & Packing ---------------- */

  @Get('preparation')
  @ApiOperation({ summary: 'Orders picked and awaiting packing / QC transfer' })
  preparation(@Query('q') q?: string) {
    return this.fulfilmentService.preparationBoard(q);
  }

  @Post('preparation/:orderId/draft')
  @ApiOperation({ summary: 'Save draft carton count, tamper seal ID, and packing notes' })
  savePackingDraft(
    @CurrentUser() user: AuthUser,
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: SavePackingDto,
  ) {
    return this.fulfilmentService.saveAndConfirmPacking(user, orderId, dto, false);
  }

  @Post('preparation/:orderId/confirm')
  @ApiOperation({ summary: 'Confirm order packing and transfer custody to Quality Control (QC)' })
  confirmPacking(
    @CurrentUser() user: AuthUser,
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: SavePackingDto,
  ) {
    return this.fulfilmentService.saveAndConfirmPacking(user, orderId, dto, true);
  }

  /* ---------------- Activity History & Reports ---------------- */

  @Get('activity')
  @ApiOperation({ summary: 'Immutable stock movement activity history ledger' })
  activity(@Query() query: ActivityQueryDto) {
    return this.dashboardService.activityBoard(query);
  }

  @Get('reports')
  @ApiOperation({ summary: 'Warehouse stock analytics, movement breakdown, and reorder alerts' })
  reports(@Query('days') days?: string) {
    const parsed = days ? Math.max(1, Math.min(365, Number(days) || 30)) : 30;
    return this.dashboardService.reports(parsed);
  }
}

/**
 * Staff Self-Service Goals Endpoint (`@Controller('staff/goals')`).
 * Accessible to any staff role with `goals.self` (`STOCK_MANAGER`, `QUALITY_CONTROLLER`, `SERVICE_MANAGER`, etc.).
 */
@ApiTags('staff-goals')
@ApiBearerAuth()
@RequirePermissions('goals.self')
@Controller('staff/goals')
export class StaffGoalsController {
  constructor(private readonly dashboardService: WarehouseDashboardService) {}

  @Get('mine')
  @ApiOperation({ summary: 'Goals assigned to the signed-in staff member or their department role' })
  mine(@CurrentUser() user: AuthUser) {
    return this.dashboardService.myGoals(user);
  }
}
