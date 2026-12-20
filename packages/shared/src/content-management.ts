import type { Role } from './roles';
import type { ContentLanguage } from './content';
export const REVIEW_STATUSES = ['DRAFT', 'SUBMITTED', 'CHANGES_REQUESTED', 'APPROVED', 'REJECTED'] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const PUBLICATION_STATUSES = ['UNPUBLISHED', 'SCHEDULED', 'PUBLISHED', 'WITHDRAWN'] as const;
export type PublicationStatus = (typeof PUBLICATION_STATUSES)[number];
export function ownerRef(prefix: 'BN' | 'HC' | 'SC' | 'EX' | 'GL' | 'QC', n: number): string {
  return `${prefix}-${String(n).padStart(5, '0')}`;
}
export interface PersonRefDto {
  id: string;
  name: string;
  roles: Role[];
}
export type Maybe<T> = T | null;
export interface BannerVersionDto {
  id: string;
  version: number;
  heading: string;
  description: string | null;
  imageUrl: string | null;
  mobileImageUrl: string | null;
  linkUrl: string;
  displayFrom: string | null;
  displayTo: string | null;
  reviewStatus: ReviewStatus;
  submittedBy: string | null;
  submittedAt: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
}
export interface BannerDto {
  id: string;
  reference: string;
  createdBy: string;
  publication: PublicationStatus;
  publishAt: string | null;
  publishedAt: string | null;
  publishedBy: string | null;
  liveVersionId: string | null;
  /** Newest first. */
  versions: BannerVersionDto[];
}
export interface ArticleVersionDto {
  id: string;
  language: ContentLanguage;
  version: number;
  title: string;
  summary: string | null;
  body: string;
  reviewStatus: ReviewStatus;
  submittedBy: string | null;
  submittedAt: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  live: boolean;
}
export interface ArticleDto {
  id: string;
  reference: string;
  slug: string;
  topic: string | null;
  createdBy: string;
  /** Published version per language, if any. */
  live: Partial<Record<ContentLanguage, { versionId: string; publishedAt: string }>>;
  versions: ArticleVersionDto[];
}
