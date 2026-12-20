import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { ReturnBoardDto, ReturnCaseDto } from '@bossone/shared';
import type { AuthUser } from '../auth/auth-user';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { ReturnBoardQueryDto, ReturnClassifyDto, ReturnCloseDto, ReturnDecisionDto, ReturnNoteDto, ReturnRequestDto, ReturnVerifyDto } from './dto';
import { ReturnsService } from './returns.service';

/**
 * The customer's own return: ask for an outcome after the delivery report, and follow what each
 * department does next. A customer only ever sees their own case.
 */
@ApiTags('returns')
@ApiBearerAuth()
@RequirePermissions('account.self')
@Controller('orders/:orderId/return')
export class CustomerReturnsController {
  constructor(private readonly returns: ReturnsService) {}

  @Get()
  async mine(@CurrentUser() user: AuthUser, @Param('orderId', ParseUUIDPipe) orderId: string): Promise<ReturnCaseDto | null> {
    return this.returns.forCustomer(user.id, orderId);
  }

  @Post()
  async request(@CurrentUser() user: AuthUser, @Param('orderId', ParseUUIDPipe) orderId: string, @Body() body: ReturnRequestDto): Promise<ReturnCaseDto> {
    return this.returns.request(user, orderId, body);
  }
}

/**
 * The departments' steps. Each one checks its own permission inside the service, so a role can only
 * take the step that belongs to it: the Accountant decides and closes, the Stock Manager receives
 * and classifies, Quality Control verifies. The Owner has none of these permissions.
 */
@ApiTags('returns')
@ApiBearerAuth()
@RequirePermissions('orders.read')
@Controller('manage/returns')
export class ManageReturnsController {
  constructor(private readonly returns: ReturnsService) {}

  /**
   * The queue the departments work from. It is the same board the Owner sees, so a staff member
   * and the Owner can never be looking at different figures; what a staff member may *do* with a
   * case is still decided per step inside the service, against their own permissions.
   */
  @Get()
  async queue(@Query() q: ReturnBoardQueryDto): Promise<ReturnBoardDto> {
    return this.returns.board(q);
  }

  @Get(':id')
  async get(@Param('id', ParseUUIDPipe) id: string): Promise<ReturnCaseDto> {
    return this.returns.get(id);
  }

  @Post(':id/decision')
  async decide(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: ReturnDecisionDto): Promise<ReturnCaseDto> {
    return this.returns.decide(user, id, body);
  }

  @Post(':id/received')
  async received(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: ReturnNoteDto): Promise<ReturnCaseDto> {
    return this.returns.received(user, id, body.note);
  }

  @Post(':id/verify')
  async verify(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: ReturnVerifyDto): Promise<ReturnCaseDto> {
    return this.returns.verify(user, id, body);
  }

  @Post(':id/classify')
  async classify(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: ReturnClassifyDto): Promise<ReturnCaseDto> {
    return this.returns.classify(user, id, body);
  }

  @Post(':id/close')
  async close(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: ReturnCloseDto): Promise<ReturnCaseDto> {
    return this.returns.close(user, id, body.note);
  }
}

/** Owner: read-only oversight. Every decision stays with the department that owns it. */
@ApiTags('owner-returns')
@ApiBearerAuth()
@RequirePermissions('owner.oversight')
@Controller('owner/returns')
export class OwnerReturnsController {
  constructor(private readonly returns: ReturnsService) {}

  @Get()
  async board(@Query() q: ReturnBoardQueryDto): Promise<ReturnBoardDto> {
    return this.returns.board(q);
  }

  @Get(':id')
  async get(@Param('id', ParseUUIDPipe) id: string): Promise<ReturnCaseDto> {
    return this.returns.get(id);
  }
}
