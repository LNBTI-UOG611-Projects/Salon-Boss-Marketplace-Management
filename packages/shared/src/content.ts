export const CONTENT_LANGUAGES = ['EN', 'SI'] as const;
export type ContentLanguage = (typeof CONTENT_LANGUAGES)[number];
export interface PublicBannerDto {
  id: string;
  heading: string;
  description: string | null;
  imageUrl: string | null;
  mobileImageUrl: string | null;
  linkUrl: string;
}
export interface PublicArticleDto {
  slug: string;
  topic: string | null;
  title: string;
  summary: string | null;
  body: string;
  language: ContentLanguage;
  publishedAt: string;
}
