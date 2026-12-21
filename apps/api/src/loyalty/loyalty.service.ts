import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import {
  levelForPoints,
  LOYALTY_CONFIG_KEY,
  LOYALTY_ICONS,
  loyaltyConfigProblem,
  loyaltyConfigured,
  orderNumber,
  parseLoyaltyConfig,
  pointsFor,
  type LoyaltyCode,
  type LoyaltyConfig,
  type LoyaltyDto,
} from '@bossone/shared';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../auth/auth-user';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

const ACTIVITY_SHOWN = 12;

/**
 * Loyalty points (production brief H18). The server is the only writer of the ledger.
 * Nothing is earned and no discount is given until the business saves the configuration.
 */
@Injectable()
export class LoyaltyService {
  private readonly log = new Logger(LoyaltyService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async config(): Promise<LoyaltyConfig> {
    const row = await this.prisma.systemSetting.findUnique({ where: { key: LOYALTY_CONFIG_KEY } });
    return parseLoyaltyConfig(row?.value);
  }

  /** Staff contract (loyalty.manage). Saving never changes points already earned. */
  async saveConfig(actor: AuthUser, next: LoyaltyConfig, reason?: string): Promise<LoyaltyConfig> {
    const clean = parseLoyaltyConfig(next);
    const problem = loyaltyConfigProblem(clean);
    if (problem) throw new BadRequestException(problem);
    const before = await this.config();
    await this.prisma.$transaction(async (tx) => {
      await tx.systemSetting.upsert({
        where: { key: LOYALTY_CONFIG_KEY },
        update: { value: clean as unknown as Prisma.InputJsonValue, updatedById: actor.id },
        create: { key: LOYALTY_CONFIG_KEY, value: clean as unknown as Prisma.InputJsonValue, updatedById: actor.id, description: 'Loyalty earning rule, level points and benefits' },
      });
      await this.audit.record(
        { actorId: actor.id, actorRoles: actor.roles, action: 'loyalty.config', entityType: 'SystemSetting', entityId: LOYALTY_CONFIG_KEY, oldValues: before as never, newValues: clean as never, reason },
        tx,
      );
    });
    return clean;
  }

  async balance(userId: string): Promise<number> {
    const sum = await this.prisma.loyaltyEntry.aggregate({ where: { userId }, _sum: { points: true } });
    return sum._sum.points ?? 0;
  }

  /** Discount for a new order right now, from the customer's current level. Null when none is configured. */
  async discountFor(userId: string): Promise<{ percent: number; label: string; level: LoyaltyCode } | null> {
    const config = await this.config();
    const lv = levelForPoints(await this.balance(userId), config);
    if (!lv || !lv.level.discountPercent) return null;
    return { percent: lv.level.discountPercent, label: `${lv.level.code} ${lv.level.discountPercent}%`, level: lv.level.code };
  }

  /**
   * Points for a delivered AND paid order. Safe to call more than once: the ledger allows one
   * EARNED entry per order. Never throws, so it can't block a delivery or a payment.
   */
  async awardForOrder(orderId: string): Promise<void> {
    try {
      const order = await this.prisma.order.findUnique({ where: { id: orderId } });
      if (!order || order.status !== 'DELIVERED' || order.paymentStatus !== 'PAID') return;
      const config = await this.config();
      // Points on the products actually paid for: subtotal less any loyalty discount.
      const points = pointsFor(Number(order.subtotal) - Number(order.discount), config);
      if (points <= 0) return;
      await this.prisma.loyaltyEntry.create({
        data: { userId: order.userId, orderId: order.id, kind: 'EARNED', points, note: null },
      });
      await this.notifications.notify(order.userId, 'LOYALTY_POINTS_EARNED', {
        orderId: order.id,
        orderNumber: orderNumber(order.number, order.placedAt),
        points: String(points),
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return; // already awarded
      this.log.warn(`Could not award points for order ${orderId}: ${(e as Error).message}`);
    }
  }

  /** Takes back the points of an order when a credit note refunds all of it (called by credit notes). */
  async reverseForOrder(orderId: string, tx: Prisma.TransactionClient): Promise<void> {
    const earned = await tx.loyaltyEntry.findFirst({ where: { orderId, kind: 'EARNED' } });
    if (!earned) return;
    const reversed = await tx.loyaltyEntry.findFirst({ where: { orderId, kind: 'REVERSED' } });
    if (reversed) return;
    await tx.loyaltyEntry.create({ data: { userId: earned.userId, orderId, kind: 'REVERSED', points: -earned.points, note: 'Order fully credited' } });
  }

  async view(user: AuthUser): Promise<LoyaltyDto> {
    const [account, config, points, qualifyingOrders, entries] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: user.id }, select: { createdAt: true } }),
      this.config(),
      this.balance(user.id),
      this.prisma.order.count({ where: { userId: user.id, status: 'DELIVERED', paymentStatus: 'PAID' } }),
      this.prisma.loyaltyEntry.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: 'desc' },
        take: ACTIVITY_SHOWN,
        include: { order: { select: { number: true, placedAt: true } } },
      }),
    ]);
    const configured = loyaltyConfigured(config);
    const lv = levelForPoints(points, config);
    return {
      configured,
      memberSince: (account?.createdAt ?? new Date()).toISOString(),
      points,
      qualifyingOrders,
      pointsPerLkr: config.pointsPerLkr,
      level: lv?.level.code ?? null,
      next: lv?.next?.code ?? null,
      progress: lv?.progress ?? 0,
      remaining: lv ? lv.remaining : null,
      discountPercent: lv?.level.discountPercent ?? null,
      levels: config.levels.map((l, i) => ({ ...l, icon: LOYALTY_ICONS[l.code], reached: !!lv && i <= lv.index })),
      activity: entries.map((e) => ({
        id: e.id,
        date: e.createdAt.toISOString(),
        kind: e.kind,
        points: e.points,
        orderId: e.orderId,
        orderNumber: e.order ? orderNumber(e.order.number, e.order.placedAt) : null,
        note: e.note,
      })),
    };
  }
}
