import { BadRequestException } from '@nestjs/common';
import type { ReviewStatus } from '@bossone/shared';

/** The Owner's three possible decisions on a submitted banner or article version. */
export const REVIEW_DECISIONS = ['APPROVE', 'REJECT', 'REQUEST_CHANGES'] as const;
export type ReviewDecision = (typeof REVIEW_DECISIONS)[number];

export function decisionStatus(decision: ReviewDecision): ReviewStatus {
  return decision === 'APPROVE' ? 'APPROVED' : decision === 'REJECT' ? 'REJECTED' : 'CHANGES_REQUESTED';
}

/**
 * Banner destinations must be pages of this website (e.g. /brands/keune), never another site,
 * so a banner can't be used to send customers to a look-alike page.
 */
export function internalLink(url: string): string {
  const link = url?.trim() ?? '';
  if (!/^\/(?!\/)[A-Za-z0-9\-._~/?#[\]@!$&'()*+,;=%]*$/.test(link) || link.length > 300) {
    throw new BadRequestException('The link must be a page on this website, starting with / (for example /brands/keune)');
  }
  return link;
}
