import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface AuditEntry {
  actorId: string | null;
  action: string; // e.g. "product.approve"
  entityType: string; // e.g. "Product"
  entityId: string;
  oldValues?: Record<string, unknown> | null;
  newValues?: Record<string, unknown> | null;
  /** Roles the actor held when acting. Leave empty for system actions. */
  actorRoles?: readonly string[];
  /** Reason or comment given with the action. */
  reason?: string | null;
}

/**
 * Records important actions (Workflow 13). Pass a transaction client so the audit row
 * is written in the same transaction as the change it describes.
 * Never log passwords, tokens or private document contents.
 * Audit rows are read-only: nothing in the API updates or deletes them.
 */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(entry: AuditEntry, tx?: Prisma.TransactionClient) {
    const client = tx ?? this.prisma;
    await client.auditLog.create({
      data: {
        actorId: entry.actorId,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        oldValues: (entry.oldValues ?? undefined) as unknown as Prisma.InputJsonValue | undefined,
        newValues: (entry.newValues ?? undefined) as unknown as Prisma.InputJsonValue | undefined,
        actorRoles: [...(entry.actorRoles ?? [])],
        reason: entry.reason?.trim() || null,
      },
    });
  }
}
