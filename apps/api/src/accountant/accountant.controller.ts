import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../auth/decorators';
import { AccountantService } from './accountant.service';
import { AccListQuery } from './dto';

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
}
