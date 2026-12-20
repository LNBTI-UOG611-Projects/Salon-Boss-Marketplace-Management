import { Prisma } from '@prisma/client';
import type { OrderStatus } from '@bossone/shared';
import { personName } from '../common/actor';
import type { PrismaService } from '../prisma/prisma.service';

/** Two-decimal string for money. */
export const money = (d: Prisma.Decimal | number | string | null | undefined) => Number(d ?? 0).toFixed(2);

/** Customer number shown in lists, e.g. CUST-1A2B3C (from the record id, stable and not guessable as a count). */
export const customerCode = (id: string) => `CUST-${id.replace(/-/g, '').slice(0, 6).toUpperCase()}`;

export const page = (requested: number | undefined, total: number, pageSize: number) => Math.max(1, Math.min(requested ?? 1, Math.max(1, Math.ceil(total / pageSize))));

/** One-line address for a salon or snapshot. */
export const joinAddress = (...parts: (string | null | undefined)[]) => parts.map((p) => p?.trim()).filter(Boolean).join(', ');

export interface OrderPeople {
  picker: string | null;
  qc: string | null;
  deliverer: string | null;
  delivererId: string | null;
}

/**
 * Who moved each order through each stage, read from the order timeline: the person who recorded
 * PICKED prepared it, QC_PASSED checked it, OUT_FOR_DELIVERY took it out for delivery.
 */
export async function orderPeople(prisma: PrismaService, orderIds: string[]): Promise<Map<string, OrderPeople>> {
  const out = new Map<string, OrderPeople>();
  if (orderIds.length === 0) return out;
  const events = await prisma.orderEvent.findMany({
    where: { orderId: { in: orderIds }, status: { in: ['PICKED', 'QC_PASSED', 'OUT_FOR_DELIVERY'] }, actorId: { not: null } },
    orderBy: { createdAt: 'asc' },
    select: { orderId: true, status: true, actorId: true, actor: { select: { fullName: true, email: true } } },
  });
  for (const id of orderIds) out.set(id, { picker: null, qc: null, deliverer: null, delivererId: null });
  for (const e of events) {
    const row = out.get(e.orderId)!;
    const name = personName(e.actor);
    if (e.status === 'PICKED') row.picker = name;
    if (e.status === 'QC_PASSED') row.qc = name;
    if (e.status === 'OUT_FOR_DELIVERY') {
      row.deliverer = name;
      row.delivererId = e.actorId;
    }
  }
  return out;
}

/** When each order entered its current status (latest matching timeline event, else when it was placed). */
export async function stageSince(prisma: PrismaService, orders: { id: string; status: OrderStatus; placedAt: Date }[]): Promise<Map<string, Date>> {
  const out = new Map<string, Date>(orders.map((o) => [o.id, o.placedAt]));
  if (orders.length === 0) return out;
  const events = await prisma.orderEvent.findMany({
    where: { OR: orders.map((o) => ({ orderId: o.id, status: o.status })) },
    select: { orderId: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
  });
  for (const e of events) out.set(e.orderId, e.createdAt);
  return out;
}

/** Reads a JSON object setting; null when missing or not an object. */
export async function readJsonSetting<T extends object>(prisma: PrismaService, key: string): Promise<Partial<T> | null> {
  const row = await prisma.systemSetting.findUnique({ where: { key } });
  if (!row) return null;
  try {
    const parsed: unknown = typeof row.value === 'string' ? JSON.parse(row.value) : row.value;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Partial<T>) : null;
  } catch {
    return null;
  }
}

/** A positive whole number, or null (= not configured). */
export const positiveOrNull = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : null);
