import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import type { DocumentKind, VerificationStatus } from '@bossone/shared';

/* ---------------- Salon editing ---------------- */

/** Contact and logistics fields can always be edited. */
export const SALON_CONTACT_FIELDS = [
  'phone',
  'invoiceEmail',
  'branchTag',
  'liftGateRequired',
  'groundFloorBay',
  'forkliftAccess',
] as const;

/** Identity/location fields change what staff verified, so they are locked once submitted. */
export const SALON_VERIFIED_FIELDS = [
  'tradeName',
  'businessRegNo',
  'street',
  'city',
  'district',
  'province',
  'postalCode',
  'latitude',
  'longitude',
] as const;

/** Returns the fields in `changes` the customer may not edit while the salon has this status. */
export function lockedSalonFields(status: VerificationStatus, changes: Record<string, unknown>): string[] {
  const editableAll = status === 'NOT_SUBMITTED' || status === 'CLARIFICATION_REQUIRED';
  if (editableAll) return [];
  return SALON_VERIFIED_FIELDS.filter((f) => changes[f] !== undefined);
}

/* ---------------- Storage paths ---------------- */

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

export function extensionFor(contentType: string): string | null {
  return EXTENSIONS[contentType] ?? null;
}

/** `<userId>/<salonId|identity>/<kind>-<random>.<ext>` - every path starts with the owner's id. */
export function documentPath(
  userId: string,
  salonId: string | null,
  kind: DocumentKind,
  contentType: string,
  random: string,
): string {
  const ext = extensionFor(contentType);
  if (!ext) throw new Error(`Unsupported content type ${contentType}`);
  return `${userId}/${salonId ?? 'identity'}/${kind.toLowerCase()}-${random}.${ext}`;
}

/** A customer may only attach files from their own folder (and the right salon sub-folder). */
export function pathBelongsTo(path: string, userId: string, salonId: string | null): boolean {
  if (path.includes('..') || path.startsWith('/')) return false;
  return path.startsWith(`${userId}/${salonId ?? 'identity'}/`);
}

/* ---------------- Phone OTP ---------------- */

export const OTP_TTL_MS = 10 * 60 * 1000;
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_MAX_PER_HOUR = 5;

export function generateOtp(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, '0');
}

/** Hash bound to the user and phone, so a code can't be replayed for another number. */
export function hashOtp(code: string, userId: string, phone: string): string {
  return createHash('sha256').update(`${userId}:${phone}:${code}`).digest('hex');
}

export function otpMatches(code: string, userId: string, phone: string, storedHash: string): boolean {
  const a = Buffer.from(hashOtp(code, userId, phone), 'hex');
  const b = Buffer.from(storedHash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

/* ---------------- Small helpers ---------------- */

export function toNumber(value: { toNumber(): number } | null | undefined): number | null {
  return value ? value.toNumber() : null;
}
