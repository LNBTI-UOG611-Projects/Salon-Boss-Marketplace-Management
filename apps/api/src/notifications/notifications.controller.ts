import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { NOTIFICATION_CATEGORIES, NOTIFICATION_FILTERS, type NotificationCategory, type NotificationFilter } from '@bossone/shared';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsISO8601, IsOptional, IsString, IsUUID, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import type { AuthUser } from '../auth/auth-user';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { NotificationsService } from './notifications.service';

export class ListNotificationsQueryDto {
  @ApiPropertyOptional({ enum: NOTIFICATION_FILTERS })
  @IsOptional()
  @IsIn(NOTIFICATION_FILTERS)
  filter?: NotificationFilter;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ description: 'Only the last N days' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(180)
  days?: number;

  @ApiPropertyOptional({ description: 'Older than this time (for "load more")' })
  @IsOptional()
  @IsISO8601()
  before?: string;
}

export class MarkReadDto {
  @ApiPropertyOptional({ type: [String], description: 'Leave out to mark everything read' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('all', { each: true })
  ids?: string[];
}

export class CategorySettingDto {
  @ApiProperty({ enum: NOTIFICATION_CATEGORIES })
  @IsIn(NOTIFICATION_CATEGORIES)
  category: NotificationCategory;

  @ApiProperty()
  @IsBoolean()
  enabled: boolean;
}

export class NotificationSettingsBodyDto {
  @ApiProperty({ type: [CategorySettingDto] })
  @IsArray()
  @ArrayMaxSize(NOTIFICATION_CATEGORIES.length)
  @ValidateNested({ each: true })
  @Type(() => CategorySettingDto)
  categories: CategorySettingDto[];
}

/** Notification centre (H18) for signed-in customers. */
@ApiTags('notifications')
@ApiBearerAuth()
@RequirePermissions('account.self')
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: ListNotificationsQueryDto) {
    return this.notifications.list(user, query);
  }

  @Get('unread')
  unread(@CurrentUser() user: AuthUser) {
    return this.notifications.unreadCount(user);
  }

  @Post('read')
  @HttpCode(200)
  read(@CurrentUser() user: AuthUser, @Body() dto: MarkReadDto) {
    return this.notifications.markRead(user, dto.ids ?? 'all');
  }

  @Patch(':id/unread')
  unreadOne(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.notifications.markUnread(user, id);
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.notifications.remove(user, id);
  }

  @Get('settings')
  settings(@CurrentUser() user: AuthUser) {
    return this.notifications.settings(user);
  }

  @Put('settings')
  saveSettings(@CurrentUser() user: AuthUser, @Body() dto: NotificationSettingsBodyDto) {
    return this.notifications.saveSettings(user, dto.categories);
  }
}
