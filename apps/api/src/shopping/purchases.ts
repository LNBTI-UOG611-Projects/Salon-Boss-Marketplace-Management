import { BUY_AGAIN_FREQUENT_ORDERS, BUY_AGAIN_RECENT_DAYS, type BuyAgainGroup } from '@bossone/shared';

/** One delivered order line, as read from the database. */
export interface PurchaseLine {
  productId: string;
  orderId: string;
  deliveredAt: Date;
  quantity: number;
  packLabel: string | null;
}

export interface PurchaseSummary {
  productId: string;
  lastPurchasedAt: Date;
  lastQuantity: number;
  lastPackLabel: string | null;
  orderCount: number;
}

/** Groups delivered order lines by product: latest purchase, its quantity and the number of orders. */
export function summarisePurchases(lines: PurchaseLine[]): PurchaseSummary[] {
  // 1. One entry per product and order (an order can hold the same product in two packs).
  const perOrder = new Map<string, PurchaseLine>();
  for (const l of lines) {
    const key = `${l.productId}|${l.orderId}`;
    const e = perOrder.get(key);
    if (e) e.quantity += l.quantity;
    else perOrder.set(key, { ...l });
  }
  // 2. Per product: the latest order wins; count the orders.
  const byProduct = new Map<string, PurchaseSummary>();
  for (const l of perOrder.values()) {
    const s = byProduct.get(l.productId);
    if (!s) {
      byProduct.set(l.productId, {
        productId: l.productId,
        lastPurchasedAt: l.deliveredAt,
        lastQuantity: l.quantity,
        lastPackLabel: l.packLabel,
        orderCount: 1,
      });
      continue;
    }
    s.orderCount += 1;
    if (l.deliveredAt > s.lastPurchasedAt) {
      s.lastPurchasedAt = l.deliveredAt;
      s.lastQuantity = l.quantity;
      s.lastPackLabel = l.packLabel;
    }
  }
  return [...byProduct.values()];
}

export function inBuyAgainGroup(s: Pick<PurchaseSummary, 'lastPurchasedAt' | 'orderCount'>, group: BuyAgainGroup, now = Date.now()): boolean {
  if (group === 'recent') return now - s.lastPurchasedAt.getTime() <= BUY_AGAIN_RECENT_DAYS * 86_400_000;
  if (group === 'frequent') return s.orderCount >= BUY_AGAIN_FREQUENT_ORDERS;
  return true;
}
