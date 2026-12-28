import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { AccountantService } from './accountant.service';
import { CashService } from './cash.service';
import { AccListQuery, ClosingDayQuery, RecordHandoverDto } from './dto';

/**
 * Accountant workspace API. Every route needs a signed-in staff account with `finance.close`
 * (granted to the Accountant role only); write routes also need the permission of that action.
 * Decisions that already have an endpoint elsewhere (returns, cancellations, credit notes,
 * expenses, daily closing) are not duplicated here: the screens call those endpoints.
 */
@ApiTags('accountant')
@ApiBearerAuth()
@RequirePermissions('finance.close')
@Controller('accountant')
export class AccountantController {
  constructor(
    private readonly acc: AccountantService,
    private readonly cash: CashService,
  ) {}

  /* ---- Overview ---- */

  @Get('dashboard')
  dashboard(@Query() q: AccListQuery) {
    return this.acc.dashboard(q);
  }

  @Get('orders')
  orders(@Query() q: AccListQuery) {
    return this.acc.orders(q);
  }

  @Get('orders/:id')
  order(@Param('id', ParseUUIDPipe) id: string) {
    return this.acc.order(id);
  }

  @Get('customers')
  customers(@Query() q: AccListQuery) {
    return this.acc.customers(q);
  }

  @Get('customers/:id')
  customer(@Param('id', ParseUUIDPipe) id: string) {
    return this.acc.customer(id);
  }

  /* ---- Payments & collections ---- */

  @RequirePermissions('finance.close', 'payments.verify')
  @Get('online-payments')
  onlinePayments(@Query() q: AccListQuery) {
    return this.acc.onlinePayments(q);
  }

  @RequirePermissions('finance.close', 'payments.reconcile')
  @Get('cod')
  cod(@Query() q: AccListQuery) {
    return this.cash.cod(q);
  }

  @RequirePermissions('finance.close', 'payments.reconcile')
  @Get('cod/deliverers/:delivererId/pending')
  pending(@Param('delivererId', ParseUUIDPipe) delivererId: string) {
    return this.cash.pendingCollections(delivererId);
  }

  @RequirePermissions('finance.close', 'payments.reconcile')
  @Get('handovers')
  handovers(@Query() q: AccListQuery) {
    return this.cash.handovers(q);
  }

  @RequirePermissions('finance.close', 'payments.reconcile')
  @Post('handovers')
  recordHandover(@CurrentUser() user: AuthUser, @Body() body: RecordHandoverDto) {
    return this.cash.recordHandover(user, body);
  }

  /* ---- Records ---- */

  @Get('closing-day')
  closingDay(@Query() q: ClosingDayQuery) {
    return this.cash.closingDay(q.date);
  }
}
