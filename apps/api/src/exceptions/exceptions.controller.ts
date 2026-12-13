import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { DepartmentUpdateDto, ExceptionListQuery, OwnerExceptionDecisionDto, RaiseExceptionDto } from './dto';
import { ExceptionsService } from './exceptions.service';

/** Department staff: record exceptions and update the ones their department owns. */
@ApiTags('staff-exceptions')
@ApiBearerAuth()
@RequirePermissions('exceptions.raise')
@Controller('staff/exceptions')
export class StaffExceptionsController {
  constructor(private readonly exceptions: ExceptionsService) {}

  @Post()
  raise(@CurrentUser() user: AuthUser, @Body() body: RaiseExceptionDto) {
    return this.exceptions.raise(user, body);
  }

  /** Exceptions owned by the caller's departments. */
  @Get()
  mine(@CurrentUser() user: AuthUser, @Query() q: ExceptionListQuery) {
    const department = user.roles.find((r) => r !== 'CUSTOMER' && r !== 'OWNER_ADMIN');
    return this.exceptions.list({ ...q, department: q.department && user.roles.includes(q.department) ? q.department : department }, q.take);
  }

  @Post(':id/update')
  update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: DepartmentUpdateDto) {
    return this.exceptions.departmentUpdate(user, id, body.action, body.note);
  }
}

/** Owner: review exceptions and record business-level decisions. */
@ApiTags('owner-exceptions')
@ApiBearerAuth()
@RequirePermissions('owner.oversight')
@Controller('owner/exceptions')
export class OwnerExceptionsController {
  constructor(private readonly exceptions: ExceptionsService) {}

  @Get()
  list(@Query() q: ExceptionListQuery) {
    return this.exceptions.list(q, q.take);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.exceptions.get(id);
  }

  @RequirePermissions('exceptions.decide')
  @Post(':id/decision')
  decide(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: OwnerExceptionDecisionDto) {
    return this.exceptions.ownerDecide(user, id, body.decision, body.note);
  }
}
