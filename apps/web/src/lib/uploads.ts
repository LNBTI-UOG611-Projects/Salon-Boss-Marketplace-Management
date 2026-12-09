import { ALLOWED_UPLOAD_TYPES, MAX_UPLOAD_BYTES, type DocumentKind, type UploadUrlDto, type VerificationDocumentDto } from '@bossone/shared';
import { apiFetch } from './api';
import { createClient } from './supabase';

const BUCKET = 'verification-documents';

export function checkFile(file: File): string | null {
  if (!(ALLOWED_UPLOAD_TYPES as readonly string[]).includes(file.type)) {
    return 'Use a JPG, PNG, WEBP or PDF file';
  }
  if (file.size > MAX_UPLOAD_BYTES) return 'The file must be 10 MB or smaller';
  return null;
}

/**
 * Uploads a verification document in three steps:
 * 1. the API creates a signed upload URL in the private bucket (only under this user's folder)
 * 2. the browser uploads the file straight to Supabase Storage
 * 3. the API records it (and checks it really exists)
 */
export async function uploadDocument(kind: DocumentKind, file: File | Blob, salonId?: string): Promise<VerificationDocumentDto> {
  const contentType = file.type || 'image/jpeg';
  const target = await apiFetch<UploadUrlDto>('/account/documents/upload-url', {
    method: 'POST',
    body: JSON.stringify({ kind, contentType, salonId }),
  });

  const { error } = await createClient()
    .storage.from(BUCKET)
    .uploadToSignedUrl(target.path, target.token, file, { contentType });
  if (error) throw new Error(`Upload failed: ${error.message}`);

  return apiFetch<VerificationDocumentDto>('/account/documents', {
    method: 'POST',
    body: JSON.stringify({ kind, path: target.path, salonId }),
  });
}
