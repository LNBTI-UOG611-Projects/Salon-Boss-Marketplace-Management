import { Injectable, Logger } from '@nestjs/common';
import { loadEnv } from '../../config/env';
import { SupabaseAdminService } from '../supabase/supabase-admin.service';

/** Public bucket: catalogue photos shown to guests. */
export const PRODUCT_IMAGES_BUCKET = 'product-images';
/** Public bucket: brand spec sheets (PDF). */
export const BRAND_FILES_BUCKET = 'brand-files';
export const VERIFICATION_DOCUMENTS_BUCKET = 'verification-documents';
/** Private bucket: files attached to order chats and support requests. */
export const SUPPORT_ATTACHMENTS_BUCKET = 'support-attachments';
/** Private bucket: live photos and videos taken during delivery inspection. */
export const DELIVERY_EVIDENCE_BUCKET = 'delivery-evidence';

/**
 * Server-side access to private Supabase Storage buckets.
 * All buckets are private; clients only ever receive short-lived signed URLs.
 */
@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);

  constructor(private readonly supabase: SupabaseAdminService) {}

  /** URL of a file in a PUBLIC bucket (no signing, cacheable). */
  publicUrl(bucket: string, path: string): string {
    // Campus demo images are served by Next.js from public/ and do not need Storage.
    if (path.startsWith('/storefront/')) return path;
    const encoded = path.split('/').map(encodeURIComponent).join('/');
    return `${loadEnv().SUPABASE_URL}/storage/v1/object/public/${bucket}/${encoded}`;
  }

  /** Signed download URLs, in the same order as `paths`. Missing objects return null. */
  async signedUrls(bucket: string, paths: string[], expiresInSeconds = 600): Promise<(string | null)[]> {
    const client = this.supabase.client;
    if (!client || paths.length === 0) return paths.map(() => null);
    const { data, error } = await client.storage.from(bucket).createSignedUrls(paths, expiresInSeconds);
    if (error || !data) {
      this.logger.warn(`Could not sign URLs in ${bucket}: ${error?.message}`);
      return paths.map(() => null);
    }
    return data.map((item) => item.signedUrl ?? null);
  }

  /** A signed URL the client can upload one file to directly (keeps large uploads off the API). */
  async signedUploadUrl(bucket: string, path: string) {
    const { data, error } = await this.supabase.require().storage.from(bucket).createSignedUploadUrl(path);
    if (error || !data) throw new Error(`Could not create upload URL: ${error?.message}`);
    return data; // { signedUrl, token, path }
  }

  /** Size and type of an uploaded object, or null when it is not there. */
  async stat(bucket: string, path: string): Promise<{ size: number; mimeType: string | null } | null> {
    const slash = path.lastIndexOf('/');
    const folder = slash >= 0 ? path.slice(0, slash) : '';
    const name = path.slice(slash + 1);
    const { data, error } = await this.supabase.require().storage.from(bucket).list(folder, { search: name, limit: 10 });
    if (error || !data) return null;
    const hit = data.find((o) => o.name === name);
    if (!hit) return null;
    const meta = (hit.metadata ?? {}) as { size?: number; mimetype?: string };
    return { size: Number(meta.size ?? 0), mimeType: meta.mimetype ?? null };
  }

  /** Deletes objects; missing ones are ignored. Used when an account is deleted. */
  async remove(bucket: string, paths: string[]): Promise<void> {
    if (paths.length === 0 || !this.supabase.client) return;
    for (let i = 0; i < paths.length; i += 100) {
      const { error } = await this.supabase.client.storage.from(bucket).remove(paths.slice(i, i + 100));
      if (error) this.logger.warn(`Could not delete files in ${bucket}: ${error.message}`);
    }
  }

  /** Every object path under a folder (one level of sub-folders). */
  async listFolder(bucket: string, folder: string): Promise<string[]> {
    if (!this.supabase.client) return [];
    const out: string[] = [];
    const { data } = await this.supabase.client.storage.from(bucket).list(folder, { limit: 1000 });
    for (const o of data ?? []) {
      const path = `${folder}/${o.name}`;
      if (o.id) out.push(path);
      else {
        const { data: inner } = await this.supabase.client.storage.from(bucket).list(path, { limit: 1000 });
        for (const x of inner ?? []) if (x.id) out.push(`${path}/${x.name}`);
      }
    }
    return out;
  }

  /** True if an object exists at `path`. */
  async exists(bucket: string, path: string): Promise<boolean> {
    const slash = path.lastIndexOf('/');
    const folder = slash >= 0 ? path.slice(0, slash) : '';
    const name = path.slice(slash + 1);
    const { data, error } = await this.supabase
      .require()
      .storage.from(bucket)
      .list(folder, { search: name, limit: 10 });
    if (error || !data) return false;
    return data.some((o) => o.name === name);
  }
}
