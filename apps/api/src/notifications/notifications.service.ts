import { Injectable, Logger } from '@nestjs/common';
import {
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_CATEGORY_OF,
  NOTIFICATION_FILTERS,
  NOTIFICATION_KEEP_DAYS,
  NOTIFICATION_PAGE,
  PRIORITY_KINDS,
  REQUIRED_NOTIFICATION_CATEGORIES,
  type NotificationCategory,
  type NotificationDto,
  type NotificationFilter,
  type NotificationKind,
  type NotificationListDto,
  type NotificationParams,
  type NotificationSettingsDto,
} from '@bossone/shared';
import type { Prisma } from '@prisma/client';
import type { AuthUser } from '../auth/auth-user';
import { PrismaService } from '../prisma/prisma.service';

type Db = Pick<PrismaService, 'notification' | 'notificationSetting'>;

export interface ListNotificationsQuery {
  filter?: NotificationFilter;
  q?: string;
  days?: number;
  before?: string;
}

/**
 * Notification centre (H18). Other modules call `notify()`; it never throws, so a notification
 * problem can never block an order, a payment or a reply.
 */
@Injectable()
export class NotificationsService {
  private readonly log = new Logger(NotificationsService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Records a notification unless the customer switched that category off. Pass `tx` inside a transaction. */
  async notify(userId: string, kind: NotificationKind, params: NotificationParams = {}, tx?: Prisma.TransactionClient): Promise<void> {
    const db: Db = (tx as unknown as Db) ?? this.prisma;
    const category = NOTIFICATION_CATEGORY_OF[kind];
    try {
      if (!REQUIRED_NOTIFICATION_CATEGORIES.includes(category)) {
        const setting = await db.notificationSetting.findUnique({ where: { userId_category: { userId, category } } });
        if (setting && !setting.enabled) return;
      }
      await db.notification.create({
        data: { userId, category, kind, params: params as Prisma.InputJsonValue, priority: PRIORITY_KINDS.includes(kind) },
      });
    } catch (e) {
      if (tx) throw e; // inside a transaction the caller decides
      this.log.warn(`Could not record ${kind} for ${userId}: ${(e as Error).message}`);
    }
  }

  async list(user: AuthUser, query: ListNotificationsQuery): Promise<NotificationListDto> {
    const since = new Date(Date.now() - Math.min(query.days ?? NOTIFICATION_KEEP_DAYS, NOTIFICATION_KEEP_DAYS) * 86_400_000);
    const base: Prisma.NotificationWhereInput = { userId: user.id, createdAt: { gte: since } };
    const filter = query.filter ?? 'all';
    const where: Prisma.NotificationWhereInput = {
      ...base,
      ...(filter === 'unread' ? { readAt: null } : filter !== 'all' ? { category: filter } : {}),
      ...(query.before ? { createdAt: { gte: since, lt: new Date(query.before) } } : {}),
    };
    const rows = await this.prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, take: 500 });
    // The text is written by the website, so search runs over the stored values.
    const q = query.q?.trim().toLowerCase();
    const matched = q ? rows.filter((r) => matchesSearch(r.kind, r.params, q)) : rows;
    const page = matched.slice(0, NOTIFICATION_PAGE);

    const [byCategory, unread, priority] = await Promise.all([
      this.prisma.notification.groupBy({ by: ['category'], where: base, _count: { _all: true } }),
      this.prisma.notification.count({ where: { ...base, readAt: null } }),
      this.prisma.notification.count({ where: { ...base, readAt: null, priority: true } }),
    ]);
    const counts = Object.fromEntries(NOTIFICATION_FILTERS.map((f) => [f, 0])) as Record<NotificationFilter, number>;
    for (const g of byCategory) {
      counts[g.category as NotificationCategory] = g._count._all;
      counts.all += g._count._all;
    }
    counts.unread = unread;
    return { items: page.map(toDto), hasMore: matched.length > NOTIFICATION_PAGE, counts, priority };
  }

  async unreadCount(user: AuthUser): Promise<{ unread: number }> {
    const since = new Date(Date.now() - NOTIFICATION_KEEP_DAYS * 86_400_000);
    return { unread: await this.prisma.notification.count({ where: { userId: user.id, readAt: null, createdAt: { gte: since } } }) };
  }

  async markRead(user: AuthUser, ids: string[] | 'all'): Promise<{ unread: number }> {
    await this.prisma.notification.updateMany({
      where: { userId: user.id, readAt: null, ...(ids === 'all' ? {} : { id: { in: ids } }) },
      data: { readAt: new Date() },
    });
    return this.unreadCount(user);
  }

  async markUnread(user: AuthUser, id: string): Promise<{ unread: number }> {
    await this.prisma.notification.updateMany({ where: { userId: user.id, id }, data: { readAt: null } });
    return this.unreadCount(user);
  }

  async remove(user: AuthUser, id: string): Promise<{ unread: number }> {
    await this.prisma.notification.deleteMany({ where: { userId: user.id, id } });
    return this.unreadCount(user);
  }

  async settings(user: AuthUser): Promise<NotificationSettingsDto> {
    const rows = await this.prisma.notificationSetting.findMany({ where: { userId: user.id } });
    const off = new Set(rows.filter((r) => !r.enabled).map((r) => r.category));
    return {
      categories: NOTIFICATION_CATEGORIES.map((category) => {
        const required = REQUIRED_NOTIFICATION_CATEGORIES.includes(category);
        return { category, required, enabled: required || !off.has(category) };
      }),
    };
  }

  async saveSettings(user: AuthUser, changes: { category: NotificationCategory; enabled: boolean }[]): Promise<NotificationSettingsDto> {
    const editable = changes.filter((c) => !REQUIRED_NOTIFICATION_CATEGORIES.includes(c.category));
    await this.prisma.$transaction(
      editable.map((c) =>
        this.prisma.notificationSetting.upsert({
          where: { userId_category: { userId: user.id, category: c.category } },
          update: { enabled: c.enabled },
          create: { userId: user.id, category: c.category, enabled: c.enabled },
        }),
      ),
    );
    return this.settings(user);
  }
}

function toDto(r: { id: string; kind: string; category: string; params: unknown; priority: boolean; readAt: Date | null; createdAt: Date }): NotificationDto {
  return {
    id: r.id,
    kind: r.kind as NotificationKind,
    category: r.category as NotificationCategory,
    params: (r.params ?? {}) as NotificationParams,
    priority: r.priority,
    read: r.readAt !== null,
    createdAt: r.createdAt.toISOString(),
  };
}

/** Search over the kind and the stored values (order numbers, product names, subjects...). */
export function matchesSearch(kind: string, params: unknown, q: string): boolean {
  const values = Object.values((params ?? {}) as Record<string, unknown>).filter((v) => typeof v === 'string') as string[];
  return [kind.replace(/_/g, ' '), ...values].some((v) => v.toLowerCase().includes(q));
}
