import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { SubmitQcInspectionDto } from './dto';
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
  @ApiOperation({ summary: 'QC operational queues: pending orders, reinspections, handover queue, and history' })
  board(@CurrentUser() user: AuthUser) {
    return this.qc.board(user);
  }

  @Get('orders/:orderId')
  @ApiOperation({ summary: 'Full QC inspection checklist and packing details for one order' })
  orderDetail(@CurrentUser() user: AuthUser, @Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.qc.orderDetail(user, orderId);
  }

  @Post('orders/:orderId/inspect')
  @ApiOperation({ summary: 'Submit QC pass/fail inspection (enforces Segregation of Duties against packing officer)' })
  inspect(
    @CurrentUser() user: AuthUser,
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: SubmitQcInspectionDto,
  ) {
    return this.qc.submitInspection(user, orderId, dto);
  }
}
