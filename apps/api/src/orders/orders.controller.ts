import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user';
import { CurrentUser, Public, RequirePermissions } from '../auth/decorators';
import { RateLimit } from '../common/rate-limit/rate-limit';
import {
  AdvanceOrderDto,
  CancellationDecisionDto,
  CancellationRequestBodyDto,
  CodCollectionDto,
  DeliveryArrivedDto,
  EvidenceUploadBodyDto,
  InspectionSubmitDto,
  ListOrdersQuery,
  OrderHistoryQuery,
  PlaceOrderDto,
  ReorderDto,
} from './dto';
import { InspectionsService } from './inspections.service';
import { OrdersService } from './orders.service';
import type { PayHereNotification } from './payhere';

@ApiTags('orders')
@ApiBearerAuth()
@RequirePermissions('account.self')
@Controller()
export class OrdersController {
  constructor(
    private readonly orders: OrdersService,
    private readonly inspections: InspectionsService,
  ) {}

  /** Everything the checkout page needs: priced cart, delivery fee, delivery branches, payment options. */
  @Get('checkout')
  checkout(@CurrentUser() user: AuthUser) {
    return this.orders.checkout(user);
  }

  @Post('orders')
  place(@CurrentUser() user: AuthUser, @Body() dto: PlaceOrderDto) {
    return this.orders.place(user, dto);
  }

  @Get('orders')
  list(@CurrentUser() user: AuthUser, @Query() query: ListOrdersQuery) {
    return this.orders.list(user, query);
  }

  /** My Orders page: tabs with counts, search, branch and timeframe filters. */
  @Get('orders/history')
  history(@CurrentUser() user: AuthUser, @Query() query: OrderHistoryQuery) {
    return this.orders.history(user, query);
  }

  /** Read-only recovery after an uncertain checkout response. Never creates an order. */
  @Get('orders/by-checkout-token/:token')
  recoverCheckout(@CurrentUser() user: AuthUser, @Param('token', ParseUUIDPipe) token: string) {
    return this.orders.recoverCheckout(user, token);
  }

  @Get('orders/:id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.orders.get(user, id);
  }

  /** H10: asks to cancel. The order and its stock change only if the Accountant approves. */
  @Post('orders/:id/cancellation-request')
  requestCancel(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CancellationRequestBodyDto) {
    return this.orders.requestCancel(user, id, dto.reason);
  }

  @Delete('orders/:id/cancellation-request')
  withdrawCancel(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.orders.withdrawCancel(user, id);
  }

  /** Buy again: the whole order, or the chosen lines, at today's prices and rules. */
  @Post('orders/:id/reorder')
  reorder(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReorderDto) {
    return this.orders.reorder(user, id, dto?.itemIds);
  }

  /* ---- H09 delivery inspection (only while the Deliverer is at the branch) ---- */

  @Post('orders/:id/inspection')
  startInspection(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.inspections.start(user, id);
  }

  @Post('orders/:id/inspection/evidence')
  @RateLimit(30, 10 * 60_000)
  evidenceUpload(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: EvidenceUploadBodyDto) {
    return this.inspections.evidenceUpload(user, id, dto);
  }

  @Post('orders/:id/inspection/evidence/:evidenceId/confirm')
  confirmEvidence(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('evidenceId', ParseUUIDPipe) evidenceId: string,
  ) {
    return this.inspections.confirmEvidence(user, id, evidenceId);
  }

  @Delete('orders/:id/inspection/evidence/:evidenceId')
  removeEvidence(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('evidenceId', ParseUUIDPipe) evidenceId: string,
  ) {
    return this.inspections.removeEvidence(user, id, evidenceId);
  }

  @Post('orders/:id/inspection/submit')
  submitInspection(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: InspectionSubmitDto) {
    return this.inspections.submit(user, id, dto);
  }

  @Post('orders/:id/pay')
  pay(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.orders.payAgain(user, id);
  }
}

/**
 * Staff orders. Each status change also checks the role's own permission (see
 * STATUS_PERMISSION), and reads are scoped by delivery assignment: a Deliverer
 * sees only the consignments assigned to them, every other staff role sees all.
 */
@ApiTags('manage / orders')
@ApiBearerAuth()
@RequirePermissions('orders.read')
@Controller('manage/orders')
export class ManageOrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: ListOrdersQuery) {
    return this.orders.listAll(user, query);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.orders.getAny(user, id);
  }

  @Post(':id/status')
  advance(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AdvanceOrderDto) {
    return this.orders.advance(user, id, dto.status, dto.note);
  }

  /** Deliverer contract: arrived at the branch (opens the customer's inspection). */
  @Post(':id/arrived')
  @RequirePermissions('orders.read', 'delivery.update')
  arrived(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DeliveryArrivedDto) {
    return this.orders.arrived(user, id, dto.note);
  }

  /** Deliverer contract: records customer cash; the order stays pending until Accountant handover reconciliation. */
  @Post(':id/cod-collections')
  @RequirePermissions('orders.read', 'delivery.update')
  collectCod(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CodCollectionDto) {
    return this.orders.collectCod(user, id, dto.amount, dto.note);
  }
}

/** Staff contract: customer cancellation requests, decided by the Accountant. */
@ApiTags('manage / cancellations')
@ApiBearerAuth()
@RequirePermissions('cancellations.decide')
@Controller('manage/cancellation-requests')
export class ManageCancellationsController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  pending() {
    return this.orders.pendingCancellations();
  }

  @Post(':id/decision')
  decide(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CancellationDecisionDto) {
    return this.orders.decideCancellation(user, id, dto.approve, dto.note);
  }
}

/** PayHere calls this server-to-server after a card payment (form-encoded). Always answers 200. */
@Controller('payments/payhere')
export class PayHereController {
  constructor(private readonly orders: OrdersService) {}

  @Public()
  @Post('notify')
  @RateLimit(600, 60_000)
  @HttpCode(200)
  @ApiExcludeEndpoint()
  async notify(@Body() body: PayHereNotification) {
    await this.orders.payhereNotify(body ?? {});
    return 'OK';
  }
}
