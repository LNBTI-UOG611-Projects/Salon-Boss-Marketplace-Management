import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ownerRef, type ArticleDto, type ContentLanguage, type PublicArticleDto, type ReviewStatus } from '@bossone/shared';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../auth/auth-user';
import { AuditService } from '../audit/audit.service';
import { actorOf, clean, personName } from '../common/actor';
import { PrismaService } from '../prisma/prisma.service';
import { decisionStatus, type ReviewDecision } from './review';

const person = { select: { fullName: true, email: true } } as const;
const articleInclude = {
  createdBy: person,
  live: true,
  versions: { orderBy: [{ language: 'asc' }, { version: 'desc' }], include: { submittedBy: person, reviewedBy: person } },
} satisfies Prisma.HelpArticleInclude;
type ArticleRecord = Prisma.HelpArticleGetPayload<{ include: typeof articleInclude }>;

export interface ArticleFields {
  language: ContentLanguage;
  title: string;
  summary?: string | null;
  body: string;
}

/**
 * Help Centre articles (workflow 3.2 / 14.4). English and Sinhala are separate versions with
 * their own review status: approving one language never approves the other.
 * Service Manager writes and submits; the Owner reviews and publishes.
 */
@Injectable()
export class ArticlesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /* ---------------- Service Manager ---------------- */

  async create(user: AuthUser, input: ArticleFields & { slug: string; topic?: string | null }): Promise<ArticleDto> {
    const slug = input.slug.trim().toLowerCase();
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80) throw new BadRequestException('Use lowercase words joined by dashes for the address, e.g. how-to-pay');
    const data = this.versionData(input);
    try {
      const article = await this.prisma.$transaction(async (tx) => {
        const created = await tx.helpArticle.create({
          data: { slug, topic: (input.topic as never) ?? null, createdById: user.id, versions: { create: { version: 1, ...data } } },
        });
        await this.audit.record({ ...actorOf(user), action: 'article.create', entityType: 'HelpArticle', entityId: created.id, newValues: { slug, language: data.language } }, tx);
        return created;
      });
      return this.get(article.id);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('An article with this address already exists');
      throw e;
    }
  }

  /**
   * Saves a draft for one language: edits that language's draft, or starts a new draft version
   * after a review. A version waiting for review can't be changed.
   */
  async saveDraft(user: AuthUser, articleId: string, input: ArticleFields): Promise<ArticleDto> {
    const data = this.versionData(input);
    const latest = await this.prisma.helpArticleVersion.findFirst({ where: { articleId, language: data.language }, orderBy: { version: 'desc' } });
    const article = await this.prisma.helpArticle.findUnique({ where: { id: articleId }, select: { id: true } });
    if (!article) throw new NotFoundException('Article not found');
    if (latest?.reviewStatus === 'SUBMITTED') throw new ConflictException('This language is waiting for review and cannot be changed');
    try {
      await this.prisma.$transaction(async (tx) => {
        if (latest?.reviewStatus === 'DRAFT') {
          const changed = await tx.helpArticleVersion.updateMany({ where: { id: latest.id, reviewStatus: 'DRAFT' }, data });
          if (changed.count === 0) throw new ConflictException('This draft was just submitted');
        } else {
          await tx.helpArticleVersion.create({ data: { articleId, version: (latest?.version ?? 0) + 1, ...data } });
        }
        await this.audit.record({ ...actorOf(user), action: 'article.save_draft', entityType: 'HelpArticle', entityId: articleId, newValues: { language: data.language, title: data.title } }, tx);
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('Someone else just saved this draft. Refresh to see it.');
      throw e;
    }
    return this.get(articleId);
  }

  async submit(user: AuthUser, versionId: string): Promise<ArticleDto> {
    const version = await this.prisma.helpArticleVersion.findUnique({ where: { id: versionId } });
    if (!version) throw new NotFoundException('Article version not found');
    await this.prisma.$transaction(async (tx) => {
      const changed = await tx.helpArticleVersion.updateMany({
        where: { id: versionId, reviewStatus: 'DRAFT' },
        data: { reviewStatus: 'SUBMITTED', submittedById: user.id, submittedAt: new Date() },
      });
      if (changed.count === 0) throw new ConflictException('This version has already been submitted');
      await this.audit.record({ ...actorOf(user), action: 'article.submit', entityType: 'HelpArticleVersion', entityId: versionId, newValues: { language: version.language, version: version.version } }, tx);
    });
    return this.get(version.articleId);
  }

  /* ---------------- Owner ---------------- */

  async review(owner: AuthUser, versionId: string, decision: ReviewDecision, note?: string): Promise<ArticleDto> {
    const reason = clean(note);
    if (decision !== 'APPROVE' && !reason) throw new BadRequestException('Give feedback for this decision');
    const version = await this.prisma.helpArticleVersion.findUnique({ where: { id: versionId } });
    if (!version) throw new NotFoundException('Article version not found');
    const status = decisionStatus(decision);
    await this.prisma.$transaction(async (tx) => {
      const changed = await tx.helpArticleVersion.updateMany({
        where: { id: versionId, reviewStatus: 'SUBMITTED' },
        data: { reviewStatus: status, reviewedById: owner.id, reviewedAt: new Date(), reviewNote: reason },
      });
      if (changed.count === 0) throw new ConflictException('This version has already been reviewed');
      await this.audit.record(
        {
          ...actorOf(owner),
          action: `article.${decision.toLowerCase()}`,
          entityType: 'HelpArticleVersion',
          entityId: versionId,
          oldValues: { reviewStatus: 'SUBMITTED' },
          newValues: { reviewStatus: status, language: version.language, version: version.version },
          reason,
        },
        tx,
      );
    });
    return this.get(version.articleId);
  }

  /** Publishes an approved version as the live text for its language. */
  async publish(owner: AuthUser, versionId: string): Promise<ArticleDto> {
    const version = await this.prisma.helpArticleVersion.findUnique({ where: { id: versionId } });
    if (!version) throw new NotFoundException('Article version not found');
    if (version.reviewStatus !== 'APPROVED') throw new ConflictException('Only an approved version can be published');
    const before = await this.prisma.helpArticleLive.findUnique({ where: { articleId_language: { articleId: version.articleId, language: version.language } } });
    if (before?.versionId === versionId) throw new ConflictException('This version is already published');
    await this.prisma.$transaction(async (tx) => {
      await tx.helpArticleLive.upsert({
        where: { articleId_language: { articleId: version.articleId, language: version.language } },
        update: { versionId, publishedById: owner.id, publishedAt: new Date() },
        create: { articleId: version.articleId, language: version.language, versionId, publishedById: owner.id },
      });
      await this.audit.record(
        { ...actorOf(owner), action: 'article.publish', entityType: 'HelpArticleVersion', entityId: versionId, oldValues: before ? { versionId: before.versionId } : null, newValues: { language: version.language, version: version.version } },
        tx,
      );
    });
    return this.get(version.articleId);
  }

  async unpublish(owner: AuthUser, articleId: string, language: ContentLanguage, note: string): Promise<ArticleDto> {
    const reason = clean(note);
    if (!reason) throw new BadRequestException('Give a reason for taking the article down');
    await this.prisma.$transaction(async (tx) => {
      const removed = await tx.helpArticleLive.deleteMany({ where: { articleId, language } });
      if (removed.count === 0) throw new ConflictException('This language is not published');
      await this.audit.record({ ...actorOf(owner), action: 'article.unpublish', entityType: 'HelpArticle', entityId: articleId, newValues: { language }, reason }, tx);
    });
    return this.get(articleId);
  }

  /* ---------------- Reading ---------------- */

  async list(filter?: { createdById?: string }): Promise<ArticleDto[]> {
    const rows = await this.prisma.helpArticle.findMany({ where: filter?.createdById ? { createdById: filter.createdById } : {}, orderBy: { updatedAt: 'desc' }, take: 200, include: articleInclude });
    return rows.map((r) => this.toDto(r));
  }

  async get(id: string): Promise<ArticleDto> {
    const row = await this.prisma.helpArticle.findUnique({ where: { id }, include: articleInclude });
    if (!row) throw new NotFoundException('Article not found');
    return this.toDto(row);
  }

  /** Customer Help Centre: published articles in one language. */
  async live(language: ContentLanguage): Promise<PublicArticleDto[]> {
    const rows = await this.prisma.helpArticleLive.findMany({ where: { language }, orderBy: { publishedAt: 'desc' }, include: { version: true, article: true } });
    return rows.map((r) => ({
      slug: r.article.slug,
      topic: r.article.topic,
      title: r.version.title,
      summary: r.version.summary,
      body: r.version.body,
      language: r.language as ContentLanguage,
      publishedAt: r.publishedAt.toISOString(),
    }));
  }

  /* ---------------- Helpers ---------------- */

  private versionData(f: ArticleFields) {
    const title = clean(f.title);
    const body = f.body?.trim();
    if (!title) throw new BadRequestException('Add a title');
    if (!body || body.length < 20) throw new BadRequestException('Write the article (at least 20 characters)');
    return { language: f.language, title, summary: clean(f.summary), body };
  }

  private toDto(r: ArticleRecord): ArticleDto {
    const liveIds = new Set(r.live.map((l) => l.versionId));
    return {
      id: r.id,
      reference: ownerRef('HC', r.number),
      slug: r.slug,
      topic: r.topic,
      createdBy: personName(r.createdBy) ?? 'Staff member',
      live: Object.fromEntries(r.live.map((l) => [l.language, { versionId: l.versionId, publishedAt: l.publishedAt.toISOString() }])),
      versions: r.versions.map((v) => ({
        id: v.id,
        language: v.language as ContentLanguage,
        version: v.version,
        title: v.title,
        summary: v.summary,
        body: v.body,
        reviewStatus: v.reviewStatus as ReviewStatus,
        submittedBy: personName(v.submittedBy),
        submittedAt: v.submittedAt?.toISOString() ?? null,
        reviewedBy: personName(v.reviewedBy),
        reviewedAt: v.reviewedAt?.toISOString() ?? null,
        reviewNote: v.reviewNote,
        live: liveIds.has(v.id),
      })),
    };
  }
}
