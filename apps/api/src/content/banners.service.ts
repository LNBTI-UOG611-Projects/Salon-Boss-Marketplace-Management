import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ownerRef, type BannerDto, type PublicBannerDto, type PublicationStatus, type ReviewStatus } from '@bossone/shared';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import type { AuthUser } from '../auth/auth-user';
import { AuditService } from '../audit/audit.service';
import { actorOf, clean, personName } from '../common/actor';
import { StorageService } from '../common/storage/storage.service';
import { PrismaService } from '../prisma/prisma.service';
import { decisionStatus, internalLink, type ReviewDecision } from './review';

/** Public bucket for banner images. */
export const SITE_BANNERS_BUCKET = 'site-banners';

const person = { select: { fullName: true, email: true } } as const;
const bannerInclude = {
  createdBy: person,
  publishedBy: person,
  versions: { orderBy: { version: 'desc' }, include: { submittedBy: person, reviewedBy: person } },
} satisfies Prisma.BannerInclude;
type BannerRecord = Prisma.BannerGetPayload<{ include: typeof bannerInclude }>;

export interface BannerFields {
  heading: string;
  description?: string | null;
  linkUrl: string;
  imagePath?: string | null;
  mobileImagePath?: string | null;
  displayFrom?: string | null;
  displayTo?: string | null;
}

/**
 * Promotional banners (workflow 3.1 / 14.3).
 * Service Manager: creates, edits drafts, submits, revises after "changes requested".
 * Owner: approves, rejects, requests changes, publishes now or on a date, withdraws.
 * Every submitted version and decision is kept; a revision is a new version.
 */
@Injectable()
export class BannersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly storage: StorageService,
  ) {}

  /* ---------------- Service Manager ---------------- */

  async create(user: AuthUser, fields: BannerFields): Promise<BannerDto> {
    const data = this.versionData(fields);
    const banner = await this.prisma.$transaction(async (tx) => {
      const created = await tx.banner.create({ data: { createdById: user.id, versions: { create: { version: 1, ...data } } } });
      await this.audit.record({ ...actorOf(user), action: 'banner.create', entityType: 'Banner', entityId: created.id, newValues: { heading: data.heading } }, tx);
      return created;
    });
    return this.get(banner.id);
  }

  /** Edits the draft version (only drafts can change; submitted versions are frozen). */
  async editDraft(user: AuthUser, bannerId: string, fields: BannerFields): Promise<BannerDto> {
    const latest = await this.latest(bannerId);
    if (latest.reviewStatus !== 'DRAFT') throw new ConflictException('Only a draft can be edited. Start a revision first.');
    const data = this.versionData(fields);
    await this.prisma.$transaction(async (tx) => {
      const changed = await tx.bannerVersion.updateMany({ where: { id: latest.id, reviewStatus: 'DRAFT' }, data });
      if (changed.count === 0) throw new ConflictException('This draft was just submitted');
      await this.audit.record({ ...actorOf(user), action: 'banner.edit_draft', entityType: 'BannerVersion', entityId: latest.id, oldValues: { heading: latest.heading }, newValues: { heading: data.heading } }, tx);
    });
    return this.get(bannerId);
  }

  async submit(user: AuthUser, bannerId: string): Promise<BannerDto> {
    const latest = await this.latest(bannerId);
    await this.prisma.$transaction(async (tx) => {
      // Conditional update: a double click can't submit the same version twice.
      const changed = await tx.bannerVersion.updateMany({
        where: { id: latest.id, reviewStatus: 'DRAFT' },
        data: { reviewStatus: 'SUBMITTED', submittedById: user.id, submittedAt: new Date() },
      });
      if (changed.count === 0) throw new ConflictException('This banner has already been submitted');
      await this.audit.record({ ...actorOf(user), action: 'banner.submit', entityType: 'BannerVersion', entityId: latest.id, newValues: { version: latest.version } }, tx);
    });
    return this.get(bannerId);
  }

  /** After "changes requested": copies the reviewed version into a new draft. */
  async revise(user: AuthUser, bannerId: string): Promise<BannerDto> {
    const latest = await this.latest(bannerId);
    if (latest.reviewStatus !== 'CHANGES_REQUESTED') throw new ConflictException('Only a banner returned with changes requested can be revised');
    try {
      await this.prisma.$transaction(async (tx) => {
        const v = await tx.bannerVersion.create({
          data: {
            bannerId,
            version: latest.version + 1,
            heading: latest.heading,
            description: latest.description,
            linkUrl: latest.linkUrl,
            imagePath: latest.imagePath,
            mobileImagePath: latest.mobileImagePath,
            displayFrom: latest.displayFrom,
            displayTo: latest.displayTo,
          },
        });
        await this.audit.record({ ...actorOf(user), action: 'banner.revise', entityType: 'BannerVersion', entityId: v.id, newValues: { version: v.version } }, tx);
      });
    } catch (e) {
      // Unique (bannerId, version): someone else already started this revision.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('A revision has already been started');
      throw e;
    }
    return this.get(bannerId);
  }

  async imageUpload(extension: string) {
    const signed = await this.storage.signedUploadUrl(SITE_BANNERS_BUCKET, `banners/${randomUUID()}.${extension}`);
    return { signedUrl: signed.signedUrl, token: signed.token, path: signed.path };
  }

  /* ---------------- Owner ---------------- */

  async review(owner: AuthUser, versionId: string, decision: ReviewDecision, note?: string): Promise<BannerDto> {
    const reason = clean(note);
    if (decision !== 'APPROVE' && !reason) throw new BadRequestException('Give feedback for this decision');
    const version = await this.prisma.bannerVersion.findUnique({ where: { id: versionId } });
    if (!version) throw new NotFoundException('Banner version not found');
    const status = decisionStatus(decision);
    await this.prisma.$transaction(async (tx) => {
      const changed = await tx.bannerVersion.updateMany({
        where: { id: versionId, reviewStatus: 'SUBMITTED' },
        data: { reviewStatus: status, reviewedById: owner.id, reviewedAt: new Date(), reviewNote: reason },
      });
      if (changed.count === 0) throw new ConflictException('This version has already been reviewed');
      await this.audit.record(
        { ...actorOf(owner), action: `banner.${decision.toLowerCase()}`, entityType: 'BannerVersion', entityId: versionId, oldValues: { reviewStatus: 'SUBMITTED' }, newValues: { reviewStatus: status, version: version.version }, reason },
        tx,
      );
    });
    return this.get(version.bannerId);
  }

  /** Publishes the newest approved version now, or schedules it. */
  async publish(owner: AuthUser, bannerId: string, publishAt?: string | null): Promise<BannerDto> {
    const banner = await this.prisma.banner.findUnique({ where: { id: bannerId }, include: { versions: { where: { reviewStatus: 'APPROVED' }, orderBy: { version: 'desc' }, take: 1 } } });
    if (!banner) throw new NotFoundException('Banner not found');
    const approved = banner.versions[0];
    if (!approved) throw new ConflictException('Approve a version before publishing');
    const when = publishAt ? new Date(publishAt) : null;
    if (when && Number.isNaN(when.getTime())) throw new BadRequestException('Choose a valid publication date');
    const scheduled = !!when && when.getTime() > Date.now() + 60_000;
    if (approved.displayTo && approved.displayTo.getTime() < (when ?? new Date()).getTime()) {
      throw new BadRequestException('The approved display dates have already ended');
    }
    if (banner.liveVersionId === approved.id && banner.publication === 'PUBLISHED' && !scheduled) {
      throw new ConflictException('This version is already published');
    }
    const publication: PublicationStatus = scheduled ? 'SCHEDULED' : 'PUBLISHED';
    await this.prisma.$transaction(async (tx) => {
      await tx.banner.update({
        where: { id: bannerId },
        data: {
          liveVersionId: approved.id,
          publication,
          publishAt: scheduled ? when : new Date(),
          publishedAt: scheduled ? null : new Date(),
          publishedById: owner.id,
          withdrawnAt: null,
        },
      });
      await this.audit.record(
        {
          ...actorOf(owner),
          action: scheduled ? 'banner.schedule' : 'banner.publish',
          entityType: 'Banner',
          entityId: bannerId,
          oldValues: { publication: banner.publication, liveVersionId: banner.liveVersionId },
          newValues: { publication, liveVersionId: approved.id, publishAt: (scheduled ? when : new Date())?.toISOString() },
        },
        tx,
      );
    });
    return this.get(bannerId);
  }

  async withdraw(owner: AuthUser, bannerId: string, note: string): Promise<BannerDto> {
    const reason = clean(note);
    if (!reason) throw new BadRequestException('Give a reason for withdrawing the banner');
    await this.prisma.$transaction(async (tx) => {
      const changed = await tx.banner.updateMany({
        where: { id: bannerId, publication: { in: ['PUBLISHED', 'SCHEDULED'] } },
        data: { publication: 'WITHDRAWN', withdrawnAt: new Date() },
      });
      if (changed.count === 0) throw new ConflictException('This banner is not published');
      await this.audit.record({ ...actorOf(owner), action: 'banner.withdraw', entityType: 'Banner', entityId: bannerId, newValues: { publication: 'WITHDRAWN' }, reason }, tx);
    });
    return this.get(bannerId);
  }

  /* ---------------- Reading ---------------- */

  async list(filter?: { createdById?: string }): Promise<BannerDto[]> {
    const rows = await this.prisma.banner.findMany({ where: filter?.createdById ? { createdById: filter.createdById } : {}, orderBy: { updatedAt: 'desc' }, take: 100, include: bannerInclude });
    return rows.map((r) => this.toDto(r));
  }

  async get(id: string): Promise<BannerDto> {
    const row = await this.prisma.banner.findUnique({ where: { id }, include: bannerInclude });
    if (!row) throw new NotFoundException('Banner not found');
    return this.toDto(row);
  }

  /** Customer storefront: approved, published (or scheduled time reached), within display dates. */
  async live(now = new Date()): Promise<PublicBannerDto[]> {
    const rows = await this.prisma.banner.findMany({
      where: {
        liveVersionId: { not: null },
        OR: [{ publication: 'PUBLISHED' }, { publication: 'SCHEDULED', publishAt: { lte: now } }],
        liveVersion: {
          reviewStatus: 'APPROVED',
          AND: [{ OR: [{ displayFrom: null }, { displayFrom: { lte: now } }] }, { OR: [{ displayTo: null }, { displayTo: { gte: now } }] }],
        },
      },
      orderBy: { publishAt: 'desc' },
      take: 6,
      include: { liveVersion: true },
    });
    return rows
      .filter((r) => r.liveVersion)
      .map((r) => {
        const v = r.liveVersion!;
        return {
          id: r.id,
          heading: v.heading,
          description: v.description,
          imageUrl: v.imagePath ? this.storage.publicUrl(SITE_BANNERS_BUCKET, v.imagePath) : null,
          mobileImageUrl: v.mobileImagePath ? this.storage.publicUrl(SITE_BANNERS_BUCKET, v.mobileImagePath) : null,
          linkUrl: v.linkUrl,
        };
      });
  }

  /* ---------------- Helpers ---------------- */

  private async latest(bannerId: string) {
    const v = await this.prisma.bannerVersion.findFirst({ where: { bannerId }, orderBy: { version: 'desc' } });
    if (!v) throw new NotFoundException('Banner not found');
    return v;
  }

  private versionData(f: BannerFields) {
    const heading = clean(f.heading);
    if (!heading) throw new BadRequestException('Add a heading');
    const linkUrl = internalLink(f.linkUrl);
    const from = f.displayFrom ? new Date(f.displayFrom) : null;
    const to = f.displayTo ? new Date(f.displayTo) : null;
    if ((from && Number.isNaN(from.getTime())) || (to && Number.isNaN(to.getTime()))) throw new BadRequestException('Choose valid display dates');
    if (from && to && to <= from) throw new BadRequestException('The end date must be after the start date');
    for (const p of [f.imagePath, f.mobileImagePath]) {
      if (p && !/^banners\/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$/.test(p)) throw new BadRequestException('Upload the banner image first');
    }
    return { heading, description: clean(f.description), linkUrl, imagePath: f.imagePath ?? null, mobileImagePath: f.mobileImagePath ?? null, displayFrom: from, displayTo: to };
  }

  private toDto(r: BannerRecord): BannerDto {
    const url = (p: string | null) => (p ? this.storage.publicUrl(SITE_BANNERS_BUCKET, p) : null);
    return {
      id: r.id,
      reference: ownerRef('BN', r.number),
      createdBy: personName(r.createdBy) ?? 'Staff member',
      publication: r.publication as PublicationStatus,
      publishAt: r.publishAt?.toISOString() ?? null,
      publishedAt: r.publishedAt?.toISOString() ?? null,
      publishedBy: personName(r.publishedBy),
      liveVersionId: r.liveVersionId,
      versions: r.versions.map((v) => ({
        id: v.id,
        version: v.version,
        heading: v.heading,
        description: v.description,
        imageUrl: url(v.imagePath),
        mobileImageUrl: url(v.mobileImagePath),
        linkUrl: v.linkUrl,
        displayFrom: v.displayFrom?.toISOString() ?? null,
        displayTo: v.displayTo?.toISOString() ?? null,
        reviewStatus: v.reviewStatus as ReviewStatus,
        submittedBy: personName(v.submittedBy),
        submittedAt: v.submittedAt?.toISOString() ?? null,
        reviewedBy: personName(v.reviewedBy),
        reviewedAt: v.reviewedAt?.toISOString() ?? null,
        reviewNote: v.reviewNote,
      })),
    };
  }
}
