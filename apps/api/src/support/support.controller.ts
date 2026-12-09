import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { CreateRequestDto, ListThreadsQuery, SendMessageDto, SetThreadStatusDto, UploadRequestDto, InternalNoteDto } from './dto';
import { SupportService } from './support.service';

/** Customers: their order chats (H08) and support requests (H10). */
@ApiTags('support')
@ApiBearerAuth()
@RequirePermissions('account.self')
@Controller()
export class SupportController {
  constructor(private readonly support: SupportService) {}

  @Get('support/threads')
  list(@CurrentUser() user: AuthUser, @Query() query: ListThreadsQuery) {
    return this.support.list(user, query);
  }

  @Get('support/unread')
  unread(@CurrentUser() user: AuthUser) {
    return this.support.unreadCounts(user);
  }

  @Get('support/threads/:id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.support.get(user, id);
  }

  @Post('support/threads/:id/read')
  @HttpCode(204)
  read(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.support.markRead(user, id);
  }

  @Post('support/threads/:id/messages')
  send(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SendMessageDto) {
    return this.support.send(user, id, dto);
  }

  @Post('support/threads/:id/resolve')
  resolve(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.support.resolve(user, id);
  }

  @Post('support/requests')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateRequestDto) {
    return this.support.createRequest(user, dto);
  }

  @Post('support/attachments/upload-url')
  uploadUrl(@CurrentUser() user: AuthUser, @Body() dto: UploadRequestDto) {
    return this.support.uploadUrl(user, dto.contentType);
  }

  /** Opens the chat for one of the customer's orders (created on first use). */
  @Post('orders/:id/chat')
  orderChat(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.support.orderChat(user, id);
  }
}

/** The support team: every conversation. */
@ApiTags('manage / support')
@ApiBearerAuth()
@RequirePermissions('support.handle')
@Controller('manage/support')
export class ManageSupportController {
  constructor(private readonly support: SupportService) {}

  @Get('threads')
  list(@CurrentUser() staff: AuthUser, @Query() query: ListThreadsQuery) {
    return this.support.listAll(staff, query);
  }

  @Get('threads/:id')
  get(@CurrentUser() staff: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.support.getAny(staff, id);
  }

  @Post('threads/:id/read')
  @HttpCode(204)
  read(@Param('id', ParseUUIDPipe) id: string) {
    return this.support.markReadStaff(id);
  }

  @Post('threads/:id/messages')
  reply(@CurrentUser() staff: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SendMessageDto) {
    return this.support.reply(staff, id, dto);
  }

  /** Internal staff note: visible to the team only. */
  @Post('threads/:id/notes')
  @RequirePermissions('support.handle', 'orders.internal_notes')
  note(@CurrentUser() staff: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: InternalNoteDto) {
    return this.support.internalNote(staff, id, dto.body);
  }

  @Post('threads/:id/status')
  status(@CurrentUser() staff: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SetThreadStatusDto) {
    return this.support.setStatus(staff, id, dto.status);
  }

  @Post('threads/:id/assign')
  assign(@CurrentUser() staff: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.support.assignToMe(staff, id);
  }

  @Post('attachments/upload-url')
  uploadUrl(@CurrentUser() staff: AuthUser, @Body() dto: UploadRequestDto) {
    return this.support.uploadUrl(staff, dto.contentType, true);
  }
}
