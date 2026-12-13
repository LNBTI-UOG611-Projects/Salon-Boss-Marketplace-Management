import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  EVIDENCE_MAX_FILES,
  EVIDENCE_REQUIRED,
  evidenceProblem,
  INSPECTION_OUTCOMES,
  inspectionLineProblem,
  type EvidenceUploadDto,
  type InspectionCounts,
  type InspectionDto,
} from '@bossone/shared';
import { randomUUID } from 'node:crypto';
import type { AuthUser } from '../auth/auth-user';
import { AuditService } from '../audit/audit.service';
import { DELIVERY_EVIDENCE_BUCKET, StorageService } from '../common/storage/storage.service';
import { PrismaService } from '../prisma/prisma.service';
import type { EvidenceUploadBodyDto, InspectionSubmitDto } from './dto';

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
};

const inspectionInclude = {
  lines: true,
  evidence: { where: { confirmedAt: { not: null } }, orderBy: { createdAt: 'asc' as const } },
  order: { include: { items: { orderBy: { productName: 'asc' as const } } } },
};

/**
 * Delivery inspection & damage reports (H09).
 *
 * Allowed only while the order is out for delivery, the Deliverer has reported arriving, and
 * delivery has not yet been recorded — i.e. while the Deliverer is present. One inspection per order;
 * once submitted it can't be changed. Reported goods never go back to available stock automatically:
 * staff handle them through the returns workflow.
 */
@Injectable()
export class InspectionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  async forOrder(orderId: string): Promise<InspectionDto | null> {
    const row = await this.prisma.deliveryInspection.findUnique({ where: { orderId }, include: inspectionInclude });
    return row ? this.toDto(row) : null;
  }

  /** Starts (or returns) the inspection. Lines start with everything accepted. */
  async start(user: AuthUser, orderId: string): Promise<InspectionDto> {
    const order = await this.ownOrderInWindow(user, orderId);
    const existing = await this.prisma.deliveryInspection.findUnique({ where: { orderId } });
    if (!existing) {
      try {
        await this.prisma.deliveryInspection.create({
          data: {
            orderId,
            customerId: user.id,
            lines: { create: order.items.map((i) => ({ orderItemId: i.id, accepted: i.quantity })) },
          },
        });
      } catch {
        // Started at the same moment from another device: fall through and return it.
      }
    }
    const dto = await this.forOrder(orderId);
    if (!dto) throw new ConflictException('Could not start the inspection. Please try again.');
    return dto;
  }

  /** A signed upload for one live photo or video. The file is attached only after `confirmEvidence`. */
  async evidenceUpload(user: AuthUser, orderId: string, body: EvidenceUploadBodyDto): Promise<EvidenceUploadDto> {
    await this.ownOrderInWindow(user, orderId);
    const inspection = await this.openInspection(orderId);
    const problem = evidenceProblem(body.type, body.size);
    if (problem) throw new BadRequestException(problem);
    if (body.orderItemId && !inspection.lines.some((l) => l.orderItemId === body.orderItemId)) {
      throw new BadRequestException('This product is not on the order');
    }
    const count = await this.prisma.inspectionEvidence.count({ where: { inspectionId: inspection.id } });
    if (count >= EVIDENCE_MAX_FILES) throw new BadRequestException(`Up to ${EVIDENCE_MAX_FILES} photos or videos per delivery`);
    const path = `${user.id}/${orderId}/${randomUUID()}.${EXTENSIONS[body.type]}`;
    const signed = await this.storage.signedUploadUrl(DELIVERY_EVIDENCE_BUCKET, path);
    const row = await this.prisma.inspectionEvidence.create({
      data: {
        inspectionId: inspection.id,
        orderItemId: body.orderItemId ?? null,
        storagePath: path,
        fileName: body.name.slice(0, 120),
        mimeType: body.type,
        size: body.size,
      },
    });
    return { evidenceId: row.id, uploadUrl: signed.signedUrl, token: signed.token, path: signed.path };
  }

  /** Confirms the upload: the object must exist, with the declared type and within the size limit. */
  async confirmEvidence(user: AuthUser, orderId: string, evidenceId: string): Promise<InspectionDto> {
    await this.ownOrderInWindow(user, orderId);
    const inspection = await this.openInspection(orderId);
    const row = await this.prisma.inspectionEvidence.findFirst({ where: { id: evidenceId, inspectionId: inspection.id } });
    if (!row) throw new NotFoundException('Evidence not found');
    const stat = await this.storage.stat(DELIVERY_EVIDENCE_BUCKET, row.storagePath);
    if (!stat) throw new BadRequestException('The upload did not finish. Please take the photo again.');
    const type = stat.mimeType ?? row.mimeType;
    const problem = evidenceProblem(type, stat.size || row.size);
    if (problem || type !== row.mimeType) {
      await this.storage.remove(DELIVERY_EVIDENCE_BUCKET, [row.storagePath]);
      await this.prisma.inspectionEvidence.delete({ where: { id: row.id } });
      throw new BadRequestException(problem ?? 'The file type does not match');
    }
    await this.prisma.inspectionEvidence.update({ where: { id: row.id }, data: { confirmedAt: new Date(), size: stat.size || row.size } });
    return (await this.forOrder(orderId)) as InspectionDto;
  }

  async removeEvidence(user: AuthUser, orderId: string, evidenceId: string): Promise<InspectionDto> {
    await this.ownOrderInWindow(user, orderId);
    const inspection = await this.openInspection(orderId);
    const row = await this.prisma.inspectionEvidence.findFirst({ where: { id: evidenceId, inspectionId: inspection.id } });
    if (!row) throw new NotFoundException('Evidence not found');
    await this.prisma.inspectionEvidence.delete({ where: { id: row.id } });
    await this.storage.remove(DELIVERY_EVIDENCE_BUCKET, [row.storagePath]);
    return (await this.forOrder(orderId)) as InspectionDto;
  }

  /**
   * Submits the inspection. Every order line must be included and its five quantities must add up
   * to the ordered quantity; damaged or incorrect items need at least one photo or video.
   */
  async submit(user: AuthUser, orderId: string, body: InspectionSubmitDto): Promise<InspectionDto> {
    const order = await this.ownOrderInWindow(user, orderId);
    const inspection = await this.openInspection(orderId);
    const evidence = await this.prisma.inspectionEvidence.findMany({ where: { inspectionId: inspection.id, confirmedAt: { not: null } } });

    if (body.lines.length !== order.items.length || new Set(body.lines.map((l) => l.orderItemId)).size !== order.items.length) {
      throw new BadRequestException('Record every product on the order');
    }
    for (const line of body.lines) {
      const item = order.items.find((i) => i.id === line.orderItemId);
      if (!item) throw new BadRequestException('A product is not on this order');
      const counts = pick(line);
      const problem = inspectionLineProblem(counts, item.quantity);
      if (problem) throw new BadRequestException(`${item.productName}: ${problem}`);
      const needsEvidence = EVIDENCE_REQUIRED.some((k) => counts[k] > 0);
      if (needsEvidence && !evidence.some((e) => e.orderItemId === item.id || e.orderItemId === null)) {
        throw new BadRequestException(`${item.productName}: add a photo or video of the damaged or incorrect items`);
      }
    }

    await this.prisma.$transaction(async (tx) => {
      const moved = await tx.deliveryInspection.updateMany({
        where: { id: inspection.id, status: 'IN_PROGRESS' },
        data: { status: 'SUBMITTED', submittedAt: new Date(), note: body.note?.trim() || null },
      });
      if (moved.count === 0) throw new ConflictException('This inspection was already submitted');
      for (const line of body.lines) {
        await tx.inspectionLine.update({
          where: { inspectionId_orderItemId: { inspectionId: inspection.id, orderItemId: line.orderItemId } },
          data: { ...pick(line), note: line.note?.trim() || null },
        });
      }
      // Unconfirmed uploads are dropped; the submitted report only shows confirmed evidence.
      await tx.inspectionEvidence.deleteMany({ where: { inspectionId: inspection.id, confirmedAt: null } });
      const totals = body.lines.reduce((t, l) => {
        for (const k of INSPECTION_OUTCOMES) t[k] += l[k];
        return t;
      }, zero());
      await this.audit.record(
        { actorId: user.id, action: 'delivery.inspection_submitted', entityType: 'DeliveryInspection', entityId: inspection.id, newValues: { orderId, ...totals } },
        tx,
      );
    });
    return (await this.forOrder(orderId)) as InspectionDto;
  }

  /* ---------------- helpers ---------------- */

  /** The customer's own order, out for delivery, Deliverer arrived, not yet delivered. */
  private async ownOrderInWindow(user: AuthUser, orderId: string) {
    const order = await this.prisma.order.findFirst({ where: { id: orderId, userId: user.id }, include: { items: true } });
    if (!order) throw new NotFoundException('Order not found');
    if (order.status === 'DELIVERED') throw new ForbiddenException('Delivery is already recorded. Please report problems in the order chat.');
    if (order.status !== 'OUT_FOR_DELIVERY' || !order.arrivedAt) {
      throw new ForbiddenException('You can inspect the goods when the deliverer arrives at your branch');
    }
    return order;
  }

  private async openInspection(orderId: string) {
    const inspection = await this.prisma.deliveryInspection.findUnique({ where: { orderId }, include: { lines: true } });
    if (!inspection) throw new BadRequestException('Start the inspection first');
    if (inspection.status === 'SUBMITTED') throw new ConflictException('This inspection was already submitted');
    return inspection;
  }

  private async toDto(row: {
    id: string;
    status: string;
    startedAt: Date;
    submittedAt: Date | null;
    note: string | null;
    lines: ({ orderItemId: string; note: string | null } & InspectionCounts)[];
    evidence: { id: string; orderItemId: string | null; storagePath: string; fileName: string; mimeType: string; size: number; createdAt: Date }[];
    order: { items: { id: string; productName: string; variantName: string; sku: string; quantity: number }[] };
  }): Promise<InspectionDto> {
    const urls = await this.storage.signedUrls(DELIVERY_EVIDENCE_BUCKET, row.evidence.map((e) => e.storagePath));
    const lines = row.order.items.map((item) => {
      const l = row.lines.find((x) => x.orderItemId === item.id);
      return {
        orderItemId: item.id,
        productName: item.productName,
        variantName: item.variantName,
        sku: item.sku,
        ordered: item.quantity,
        note: l?.note ?? null,
        ...(l ? pick(l) : { ...zero(), accepted: item.quantity }),
      };
    });
    const totals = lines.reduce((t, l) => {
      for (const k of INSPECTION_OUTCOMES) t[k] += l[k];
      return t;
    }, zero());
    return {
      id: row.id,
      status: row.status as InspectionDto['status'],
      startedAt: row.startedAt.toISOString(),
      submittedAt: row.submittedAt?.toISOString() ?? null,
      note: row.note,
      lines,
      evidence: row.evidence.map((e, i) => ({
        id: e.id,
        orderItemId: e.orderItemId,
        type: e.mimeType,
        name: e.fileName,
        size: e.size,
        url: urls[i],
        capturedAt: e.createdAt.toISOString(),
      })),
      totals,
    };
  }
}

function zero(): InspectionCounts {
  return { accepted: 0, damaged: 0, missing: 0, incorrect: 0, rejected: 0 };
}

function pick(c: InspectionCounts): InspectionCounts {
  return { accepted: c.accepted, damaged: c.damaged, missing: c.missing, incorrect: c.incorrect, rejected: c.rejected };
}
