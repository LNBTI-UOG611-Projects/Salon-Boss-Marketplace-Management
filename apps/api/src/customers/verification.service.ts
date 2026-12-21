import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ALLOWED_UPLOAD_TYPES,
  MAX_UPLOAD_BYTES,
  REQUIRED_IDENTITY_DOCUMENTS,
  REQUIRED_SALON_DOCUMENTS,
  REVIEW_DECISIONS,
  canReview,
  canSubmitForReview,
  maskNic,
  normalizeNic,
  type DocumentKind,
  type IdentityVerificationDto,
  type ReviewDecision,
  type VerificationDocumentDto,
  type VerificationEventDto,
  type VerificationStatus,
} from '@bossone/shared';
import {
  Prisma,
  VerificationEventType,
  VerificationStatus as DbStatus,
} from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth-user';
import { StorageService, VERIFICATION_DOCUMENTS_BUCKET } from '../common/storage/storage.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import type { AttachDocumentDto, SaveIdentityDto, SubmitDto, UploadUrlRequestDto } from './dto';
import { documentPath, extensionFor, pathBelongsTo } from './rules';

const IDENTITY_KINDS: readonly DocumentKind[] = ['NIC_FRONT', 'NIC_BACK', 'SELFIE', 'CLARIFICATION'];
const SALON_KINDS: readonly DocumentKind[] = ['SALON_PHOTO', 'BUSINESS_DOCUMENT', 'CLARIFICATION'];

/**
 * Workflow 01 - customer verification.
 * Customers upload NIC scans + selfie (identity) and a salon photo (+ optional business documents) per salon,
 * then submit. Owner/Admin or Accountant approves, rejects or asks for clarification.
 */
@Injectable()
export class VerificationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  /* ================= Customer side ================= */

  async ensureProfile(userId: string) {
    return this.prisma.customerProfile.upsert({
      where: { userId },
      update: {},
      create: { userId },
    });
  }

  async createUploadUrl(user: AuthUser, dto: UploadUrlRequestDto) {
    const salonId = dto.salonId ?? null;
    this.assertKindMatches(dto.kind, salonId);
    await this.assertCanChangeDocuments(user.id, salonId);
    const path = documentPath(user.id, salonId, dto.kind, dto.contentType, randomUUID());
    const signed = await this.storage.signedUploadUrl(VERIFICATION_DOCUMENTS_BUCKET, path);
    return { signedUrl: signed.signedUrl, token: signed.token, path: signed.path };
  }

  /** Records an uploaded file. A new NIC/selfie/salon photo replaces the previous one (kept for audit). */
  async attachDocument(user: AuthUser, dto: AttachDocumentDto): Promise<VerificationDocumentDto> {
    const salonId = dto.salonId ?? null;
    this.assertKindMatches(dto.kind, salonId);
    await this.assertCanChangeDocuments(user.id, salonId);
    if (!pathBelongsTo(dto.path, user.id, salonId)) {
      throw new ForbiddenException('This file does not belong to your account');
    }
    const stored = await this.storage.stat(VERIFICATION_DOCUMENTS_BUCKET, dto.path);
    if (!stored) throw new BadRequestException('Upload the file before attaching it');
    if (!Number.isSafeInteger(stored.size) || stored.size <= 0 || stored.size > MAX_UPLOAD_BYTES ||
        !stored.mimeType || !(ALLOWED_UPLOAD_TYPES as readonly string[]).includes(stored.mimeType)) {
      throw new BadRequestException('Invalid document size or file type');
    }
    const filename = dto.path.split('/').pop() ?? '';
    const ext = extensionFor(stored.mimeType);
    if (!filename.startsWith(`${dto.kind.toLowerCase()}-`) || !ext || !filename.endsWith(`.${ext}`) ||
        dto.path.split('/').length !== 3) {
      throw new BadRequestException('Upload a file for the selected document type');
    }

    const doc = await this.prisma.$transaction(async (tx) => {
      if (dto.kind !== 'CLARIFICATION') {
        await tx.verificationDocument.updateMany({
          where: { userId: user.id, salonId, kind: dto.kind, supersededAt: null },
          data: { supersededAt: new Date() },
        });
      }
      return tx.verificationDocument.create({
        data: { userId: user.id, salonId, kind: dto.kind, storagePath: dto.path },
      });
    });
    const [url] = await this.storage.signedUrls(VERIFICATION_DOCUMENTS_BUCKET, [doc.storagePath]);
    return { id: doc.id, kind: doc.kind, url, uploadedAt: doc.uploadedAt.toISOString() };
  }

  async getIdentity(userId: string): Promise<IdentityVerificationDto> {
    const profile = await this.ensureProfile(userId);
    return {
      status: profile.identityStatus,
      fullLegalName: profile.fullLegalName,
      nicMasked: maskNic(profile.nicNumber),
      submittedAt: profile.identitySubmittedAt?.toISOString() ?? null,
      documents: await this.documents(userId, null),
      events: await this.events(userId, null),
    };
  }

  /** Save draft identity details (allowed until submitted, and again during clarification). */
  async saveIdentity(user: AuthUser, dto: SaveIdentityDto): Promise<IdentityVerificationDto> {
    const profile = await this.ensureProfile(user.id);
    if (!canSubmitForReview(profile.identityStatus)) {
      throw new ConflictException('Your identity details are locked while under review or verified');
    }
    let nic: string | undefined;
    if (dto.nicNumber !== undefined) {
      const normalized = normalizeNic(dto.nicNumber);
      if (!normalized) throw new BadRequestException('Enter a valid NIC number (e.g. 199012345678 or 901234567V)');
      nic = normalized;
    }
    await this.prisma.customerProfile.update({
      where: { userId: user.id },
      data: { fullLegalName: dto.fullLegalName?.trim(), nicNumber: nic },
    });
    return this.getIdentity(user.id);
  }

  async submitIdentity(user: AuthUser, dto: SubmitDto): Promise<IdentityVerificationDto> {
    const profile = await this.ensureProfile(user.id);
    const from = profile.identityStatus;
    this.assertSubmittable(from, dto);
    if (!profile.fullLegalName || !profile.nicNumber) {
      throw new BadRequestException('Enter your full legal name and NIC number first');
    }
    await this.assertDocuments(user.id, null, REQUIRED_IDENTITY_DOCUMENTS);

    await this.prisma.$transaction(async (tx) => {
      const res = await tx.customerProfile.updateMany({
        where: { userId: user.id, identityStatus: from as DbStatus },
        data: { identityStatus: DbStatus.PENDING_REVIEW, identitySubmittedAt: new Date() },
      });
      if (res.count === 0) throw new ConflictException('Status changed. Reload and try again.');
      await this.recordSubmission(tx, user.id, null, from, dto.message);
    });
    return this.getIdentity(user.id);
  }

  async submitSalon(user: AuthUser, salonId: string, dto: SubmitDto) {
    const salon = await this.prisma.salon.findFirst({ where: { id: salonId, ownerId: user.id } });
    if (!salon) throw new NotFoundException('Salon not found');
    if (salon.archivedAt) throw new ConflictException('Reactivate this salon before submitting it');
    const from = salon.status;
    this.assertSubmittable(from, dto);

    const profile = await this.ensureProfile(user.id);
    if (profile.identityStatus === 'NOT_SUBMITTED') {
      throw new ConflictException('Submit your identity verification before your salon');
    }
    await this.assertDocuments(user.id, salonId, REQUIRED_SALON_DOCUMENTS);

    await this.prisma.$transaction(async (tx) => {
      const res = await tx.salon.updateMany({
        where: { id: salonId, status: from as DbStatus },
        data: { status: DbStatus.PENDING_REVIEW, submittedAt: new Date() },
      });
      if (res.count === 0) throw new ConflictException('Status changed. Reload and try again.');
      await this.recordSubmission(tx, user.id, salonId, from, dto.message);
    });
  }

  /* ================= Staff side (Owner/Admin, Accountant) ================= */

  async reviewQueue(status: VerificationStatus = 'PENDING_REVIEW') {
    const [identities, salons] = await Promise.all([
      this.prisma.customerProfile.findMany({
        where: { identityStatus: status as DbStatus },
        include: { user: { select: { email: true, phone: true, fullName: true } } },
        orderBy: { identitySubmittedAt: 'asc' },
        take: 100,
      }),
      this.prisma.salon.findMany({
        where: { status: status as DbStatus, archivedAt: null },
        include: { owner: { select: { id: true, email: true, fullName: true } } },
        orderBy: { submittedAt: 'asc' },
        take: 100,
      }),
    ]);
    return {
      identities: identities.map((p) => ({
        userId: p.userId,
        fullLegalName: p.fullLegalName,
        nicMasked: maskNic(p.nicNumber),
        email: p.user.email,
        phone: p.user.phone,
        status: p.identityStatus,
        submittedAt: p.identitySubmittedAt?.toISOString() ?? null,
      })),
      salons: salons.map((s) => ({
        id: s.id,
        tradeName: s.tradeName,
        city: s.city,
        ownerId: s.owner.id,
        ownerName: s.owner.fullName,
        ownerEmail: s.owner.email,
        status: s.status,
        submittedAt: s.submittedAt?.toISOString() ?? null,
      })),
    };
  }

  /** Staff view includes the full NIC so it can be compared with the scans. */
  async identityForStaff(customerId: string) {
    const profile = await this.prisma.customerProfile.findUnique({
      where: { userId: customerId },
      include: { user: { select: { email: true, phone: true, fullName: true } } },
    });
    if (!profile) throw new NotFoundException('Customer not found');
    return {
      userId: customerId,
      email: profile.user.email,
      phone: profile.user.phone,
      fullName: profile.user.fullName,
      fullLegalName: profile.fullLegalName,
      nicNumber: profile.nicNumber,
      status: profile.identityStatus,
      submittedAt: profile.identitySubmittedAt?.toISOString() ?? null,
      documents: await this.documents(customerId, null),
      events: await this.events(customerId, null),
    };
  }

  async decideIdentity(staff: AuthUser, customerId: string, decision: ReviewDecision, message?: string) {
    const profile = await this.prisma.customerProfile.findUnique({ where: { userId: customerId } });
    if (!profile) throw new NotFoundException('Customer not found');
    const to = this.assertDecision(profile.identityStatus, decision, message);

    await this.prisma.$transaction(async (tx) => {
      const res = await tx.customerProfile.updateMany({
        where: { userId: customerId, identityStatus: DbStatus.PENDING_REVIEW },
        data: { identityStatus: to as DbStatus, identityReviewedAt: new Date(), identityReviewedById: staff.id },
      });
      if (res.count === 0) throw new ConflictException('Already reviewed by someone else');
      await this.recordDecision(tx, staff.id, customerId, null, decision, message, profile.identityStatus, to);
    });
    if (to === DbStatus.VERIFIED) await this.notifications.notify(customerId, 'IDENTITY_VERIFIED');
    else if (to === DbStatus.REJECTED) await this.notifications.notify(customerId, 'IDENTITY_REJECTED', { reason: message?.trim() || undefined });
    return this.identityForStaff(customerId);
  }

  async decideSalon(staff: AuthUser, salonId: string, decision: ReviewDecision, message?: string) {
    const salon = await this.prisma.salon.findUnique({ where: { id: salonId } });
    if (!salon) throw new NotFoundException('Salon not found');
    const to = this.assertDecision(salon.status, decision, message);

    await this.prisma.$transaction(async (tx) => {
      const res = await tx.salon.updateMany({
        where: { id: salonId, status: DbStatus.PENDING_REVIEW },
        data: { status: to as DbStatus, reviewedAt: new Date(), reviewedById: staff.id },
      });
      if (res.count === 0) throw new ConflictException('Already reviewed by someone else');
      await this.recordDecision(tx, staff.id, salon.ownerId, salonId, decision, message, salon.status, to);
    });
    const params = { salonId, salonName: [salon.tradeName, salon.branchTag].filter(Boolean).join(' - '), reason: message?.trim() || undefined };
    if (to === DbStatus.VERIFIED) await this.notifications.notify(salon.ownerId, 'SALON_VERIFIED', params);
    else if (to === DbStatus.REJECTED) await this.notifications.notify(salon.ownerId, 'SALON_REJECTED', params);
  }

  /* ================= Shared helpers ================= */

  async documents(userId: string, salonId: string | null): Promise<VerificationDocumentDto[]> {
    const docs = await this.prisma.verificationDocument.findMany({
      where: { userId, salonId, supersededAt: null },
      orderBy: { uploadedAt: 'asc' },
    });
    const urls = await this.storage.signedUrls(
      VERIFICATION_DOCUMENTS_BUCKET,
      docs.map((d) => d.storagePath),
      300,
    );
    return docs.map((d, i) => ({
      id: d.id,
      kind: d.kind,
      url: urls[i],
      uploadedAt: d.uploadedAt.toISOString(),
    }));
  }

  async events(customerId: string, salonId: string | null): Promise<VerificationEventDto[]> {
    const rows = await this.prisma.verificationEvent.findMany({
      where: { customerId, salonId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return rows.map((e) => ({
      id: e.id,
      type: e.type,
      message: e.message,
      byStaff: e.actorId !== customerId,
      createdAt: e.createdAt.toISOString(),
    }));
  }

  private assertKindMatches(kind: DocumentKind, salonId: string | null) {
    const allowed = salonId ? SALON_KINDS : IDENTITY_KINDS;
    if (!allowed.includes(kind)) {
      throw new BadRequestException(
        salonId ? `${kind} is an identity document, not a salon document` : `${kind} needs a salonId`,
      );
    }
  }

  /** Documents can only change before submission or while clarification is requested. */
  private async assertCanChangeDocuments(userId: string, salonId: string | null) {
    let status: VerificationStatus;
    if (salonId) {
      const salon = await this.prisma.salon.findFirst({ where: { id: salonId, ownerId: userId } });
      if (!salon) throw new NotFoundException('Salon not found');
      status = salon.status;
    } else {
      status = (await this.ensureProfile(userId)).identityStatus;
    }
    if (!canSubmitForReview(status)) {
      throw new ConflictException('Documents are locked while under review or after verification');
    }
  }

  private assertSubmittable(from: VerificationStatus, dto: SubmitDto) {
    if (!dto.declaration) throw new BadRequestException('Please confirm the declaration');
    if (!canSubmitForReview(from)) {
      throw new ConflictException(`Cannot submit while status is ${from}`);
    }
    if (from === 'CLARIFICATION_REQUIRED' && !dto.message?.trim()) {
      throw new BadRequestException('Add a message answering the clarification request');
    }
  }

  private async assertDocuments(userId: string, salonId: string | null, required: readonly DocumentKind[]) {
    const present = await this.prisma.verificationDocument.findMany({
      where: { userId, salonId, supersededAt: null, kind: { in: [...required] } },
      select: { kind: true },
    });
    const have = new Set(present.map((d) => d.kind));
    const missing = required.filter((k) => !have.has(k));
    if (missing.length) {
      throw new BadRequestException(`Missing documents: ${missing.join(', ')}`);
    }
  }

  private assertDecision(status: VerificationStatus, decision: ReviewDecision, message?: string): VerificationStatus {
    if (!canReview(status)) throw new ConflictException(`Nothing to review: status is ${status}`);
    if (decision !== 'approve' && !message?.trim()) {
      throw new BadRequestException('Add a message explaining the decision to the customer');
    }
    return REVIEW_DECISIONS[decision];
  }

  private async recordSubmission(
    tx: Prisma.TransactionClient,
    customerId: string,
    salonId: string | null,
    from: VerificationStatus,
    message?: string,
  ) {
    const type =
      from === 'CLARIFICATION_REQUIRED'
        ? VerificationEventType.CLARIFICATION_RESPONDED
        : from === 'NOT_SUBMITTED'
          ? VerificationEventType.SUBMITTED
          : VerificationEventType.RESUBMITTED;
    await tx.verificationEvent.create({
      data: { customerId, salonId, actorId: customerId, type, message: message?.trim() || null },
    });
    await this.audit.record(
      {
        actorId: customerId,
        action: salonId ? 'verification.salon.submit' : 'verification.identity.submit',
        entityType: salonId ? 'Salon' : 'CustomerProfile',
        entityId: salonId ?? customerId,
        oldValues: { status: from },
        newValues: { status: 'PENDING_REVIEW' },
      },
      tx,
    );
  }

  private async recordDecision(
    tx: Prisma.TransactionClient,
    staffId: string,
    customerId: string,
    salonId: string | null,
    decision: ReviewDecision,
    message: string | undefined,
    from: VerificationStatus,
    to: VerificationStatus,
  ) {
    const type = {
      approve: VerificationEventType.APPROVED,
      reject: VerificationEventType.REJECTED,
      clarify: VerificationEventType.CLARIFICATION_REQUESTED,
    }[decision];
    await tx.verificationEvent.create({
      data: { customerId, salonId, actorId: staffId, type, message: message?.trim() || null },
    });
    await this.audit.record(
      {
        actorId: staffId,
        action: salonId ? `verification.salon.${decision}` : `verification.identity.${decision}`,
        entityType: salonId ? 'Salon' : 'CustomerProfile',
        entityId: salonId ?? customerId,
        oldValues: { status: from },
        newValues: { status: to },
      },
      tx,
    );
  }
}
