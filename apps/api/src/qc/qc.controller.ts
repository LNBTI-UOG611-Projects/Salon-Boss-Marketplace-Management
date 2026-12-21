import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { ResolveQuarantineLotDto, SubmitQcInspectionDto } from './dto';
import { QcService } from './qc.service';

/**
 * Quality Controller Endpoints (`@Controller('staff/qc')`).
 * Protected by `qc.inspect` permission (`QUALITY_CONTROLLER`).
 */
@ApiTags('staff-qc')
@ApiBearerAuth()
@RequirePermissions('qc.inspect')
@Controller('staff/qc')
export class QcController {
  constructor(private readonly qc: QcService) {}

  @Get('board')
  @ApiOperation({ summary: 'QC operational queues: pending orders, reinspections, handover queue, quarantine lots, and history' })
  board(@CurrentUser() user: AuthUser) {
    return this.qc.board(user);
  }

  @Get('orders/:orderId')
  @ApiOperation({ summary: 'Full QC inspection checklist and packing details for one order' })
  orderDetail(@CurrentUser() user: AuthUser, @Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.qc.orderDetail(user, orderId);
  }

  @Post('orders/:orderId/inspect')
  @ApiOperation({ summary: 'Submit QC pass/fail inspection (enforces Segregation of Duties, unlocks Stock rework & quarantines defective units on fail)' })
  inspect(
    @CurrentUser() user: AuthUser,
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: SubmitQcInspectionDto,
  ) {
    return this.qc.submitInspection(user, orderId, dto);
  }

  @Get('quarantine')
  @ApiOperation({ summary: 'Warehouse quarantine lots awaiting QC inspection and recent QC quarantine clearances' })
  quarantine() {
    return this.qc.quarantineBoard();
  }

  @Post('quarantine/:variantId/resolve')
  @ApiOperation({ summary: 'QC clearance decision on quarantined units: release good units to sellable stock or mark defective units damaged' })
  resolveQuarantine(
    @CurrentUser() user: AuthUser,
    @Param('variantId', ParseUUIDPipe) variantId: string,
    @Body() dto: ResolveQuarantineLotDto,
  ) {
    return this.qc.resolveQuarantineLot(user, variantId, dto);
  }

  @Get('goals')
  @ApiOperation({ summary: 'Assigned performance goals and history for the signed-in Quality Controller' })
  goals(@CurrentUser() user: AuthUser) {
    return this.qc.myGoals(user);
  }
}
