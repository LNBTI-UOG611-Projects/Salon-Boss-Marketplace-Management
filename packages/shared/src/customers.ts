import type { LocationSource } from './location';
/** Must match the `VerificationStatus` enum in apps/api/prisma/schema.prisma. */
export const VERIFICATION_STATUSES = [
  'NOT_SUBMITTED',
  'PENDING_REVIEW',
  'VERIFIED',
  'CLARIFICATION_REQUIRED',
  'REJECTED',
] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export const VERIFICATION_STATUS_LABELS: Record<VerificationStatus, string> = {
  NOT_SUBMITTED: 'Not submitted',
  PENDING_REVIEW: 'Pending review',
  VERIFIED: 'Verified',
  CLARIFICATION_REQUIRED: 'Clarification required',
  REJECTED: 'Rejected',
};

export const DOCUMENT_KINDS = [
  'NIC_FRONT',
  'NIC_BACK',
  'SELFIE',
  'SALON_PHOTO',
  'BUSINESS_DOCUMENT',
  'CLARIFICATION',
] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

/** Identity documents required before the customer can submit for review. */
export const REQUIRED_IDENTITY_DOCUMENTS: readonly DocumentKind[] = ['NIC_FRONT', 'NIC_BACK', 'SELFIE'];
/**
 * Salon documents required before a salon can be submitted. None: registration (R02/R03) only asks
 * for the salon location, and a business document is optional. Staff can still ask for a photo.
 */
export const REQUIRED_SALON_DOCUMENTS: readonly DocumentKind[] = [];

export const ALLOWED_UPLOAD_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] as const;
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/**
 * Workflow 01 ordering rule:
 * - may order while identity and salon are PENDING_REVIEW or VERIFIED
 * - blocked while CLARIFICATION_REQUIRED, REJECTED or not yet submitted
 */
const ORDERABLE: readonly VerificationStatus[] = ['PENDING_REVIEW', 'VERIFIED'];

export function canPlaceOrders(identity: VerificationStatus, salon: VerificationStatus): boolean {
  return ORDERABLE.includes(identity) && ORDERABLE.includes(salon);
}

export function orderBlockReason(
  identity: VerificationStatus,
  salon: VerificationStatus,
): string | null {
  if (identity === 'NOT_SUBMITTED') return 'Submit your identity verification to start ordering.';
  if (identity === 'CLARIFICATION_REQUIRED') return 'Your identity verification needs clarification.';
  if (identity === 'REJECTED') return 'Your identity verification was rejected. Contact support.';
  if (salon === 'NOT_SUBMITTED') return 'Submit this salon for verification to order for it.';
  if (salon === 'CLARIFICATION_REQUIRED') return 'This salon needs clarification before ordering.';
  if (salon === 'REJECTED') return 'This salon was rejected and cannot be used for orders.';
  return null;
}

/** Staff review actions and the status each one produces. */
export const REVIEW_DECISIONS = {
  approve: 'VERIFIED',
  reject: 'REJECTED',
  clarify: 'CLARIFICATION_REQUIRED',
} as const satisfies Record<string, VerificationStatus>;
export type ReviewDecision = keyof typeof REVIEW_DECISIONS;

/** A customer may (re)submit from these statuses. */
export function canSubmitForReview(status: VerificationStatus): boolean {
  return status === 'NOT_SUBMITTED' || status === 'CLARIFICATION_REQUIRED';
}

/** Staff may only decide on submissions waiting for review. */
export function canReview(status: VerificationStatus): boolean {
  return status === 'PENDING_REVIEW';
}

/* ---------------- Sri Lankan NIC ---------------- */

const OLD_NIC = /^[0-9]{9}[VvXx]$/;
const NEW_NIC = /^[0-9]{12}$/;

/** Accepts old (9 digits + V/X) and new (12 digits) NIC formats. Returns the normalized value or null. */
export function normalizeNic(input: string): string | null {
  const value = input.replace(/\s+/g, '').toUpperCase();
  if (!OLD_NIC.test(value) && !NEW_NIC.test(value)) return null;
  // Day-of-year part (with +500 for females) must be 1-366 or 501-866.
  const days = Number(value.length === 10 ? value.slice(2, 5) : value.slice(4, 7));
  const valid = (days >= 1 && days <= 366) || (days >= 501 && days <= 866);
  return valid ? value : null;
}

/** "199012345678" -> "1990••••••78". Full NIC numbers are never sent back to clients. */
export function maskNic(nic: string | null | undefined): string | null {
  if (!nic) return null;
  if (nic.length <= 6) return '••••';
  return nic.slice(0, 4) + '•'.repeat(nic.length - 6) + nic.slice(-2);
}

/* ---------------- Sri Lankan phone numbers ---------------- */

/** Accepts 07XXXXXXXX, 7XXXXXXXX, +947XXXXXXXX, 0XXXXXXXXX landlines. Returns E.164 (+94...) or null. */
export function normalizeSriLankanPhone(input: string): string | null {
  const digits = input.replace(/[\s()-]/g, '');
  let local: string;
  if (/^\+94[0-9]{9}$/.test(digits)) local = digits.slice(3);
  else if (/^0094[0-9]{9}$/.test(digits)) local = digits.slice(4);
  else if (/^0[0-9]{9}$/.test(digits)) local = digits.slice(1);
  else if (/^[1-9][0-9]{8}$/.test(digits)) local = digits;
  else return null;
  return `+94${local}`;
}

/* ---------------- Provinces and districts ---------------- */

export const SRI_LANKA_DISTRICTS: Record<string, readonly string[]> = {
  Western: ['Colombo', 'Gampaha', 'Kalutara'],
  Central: ['Kandy', 'Matale', 'Nuwara Eliya'],
  Southern: ['Galle', 'Matara', 'Hambantota'],
  Northern: ['Jaffna', 'Kilinochchi', 'Mannar', 'Vavuniya', 'Mullaitivu'],
  Eastern: ['Batticaloa', 'Ampara', 'Trincomalee'],
  'North Western': ['Kurunegala', 'Puttalam'],
  'North Central': ['Anuradhapura', 'Polonnaruwa'],
  Uva: ['Badulla', 'Monaragala'],
  Sabaragamuwa: ['Ratnapura', 'Kegalle'],
};

export const SRI_LANKA_PROVINCES = Object.keys(SRI_LANKA_DISTRICTS);

export function isValidDistrict(province: string, district: string): boolean {
  return SRI_LANKA_DISTRICTS[province]?.includes(district) ?? false;
}

/* ---------------- API contract types ---------------- */

export interface VerificationDocumentDto {
  id: string;
  kind: DocumentKind;
  /** Short-lived signed URL for viewing. */
  url: string | null;
  uploadedAt: string;
}

export interface VerificationEventDto {
  id: string;
  type:
    | 'SUBMITTED'
    | 'RESUBMITTED'
    | 'APPROVED'
    | 'REJECTED'
    | 'CLARIFICATION_REQUESTED'
    | 'CLARIFICATION_RESPONDED';
  message: string | null;
  byStaff: boolean;
  createdAt: string;
}

export interface CustomerProfileDto {
  userId: string;
  username: string | null;
  preferredLanguage: AppLanguage;
  birthDay: number | null;
  birthMonth: number | null;
  birthdayGreetings: boolean;
  marketingOptIn: boolean;
  email: string | null;
  phone: string | null;
  fullName: string | null;
  fullLegalName: string | null;
  nicMasked: string | null;
  designation: string | null;
  deskPhone: string | null;
  identityStatus: VerificationStatus;
  activeSalonId: string | null;
  emailVerified: boolean;
  phoneVerified: boolean;
}

export interface IdentityVerificationDto {
  status: VerificationStatus;
  fullLegalName: string | null;
  nicMasked: string | null;
  submittedAt: string | null;
  documents: VerificationDocumentDto[];
  events: VerificationEventDto[];
}

export interface SalonDto {
  id: string;
  tradeName: string;
  branchTag: string | null;
  phone: string;
  invoiceEmail: string | null;
  businessRegNo: string | null;
  street: string;
  city: string;
  district: string;
  province: string;
  postalCode: string | null;
  latitude: number | null;
  longitude: number | null;
  /** How the branch pin was obtained. Null when there is no pin. */
  locationSource: LocationSource | null;
  /** Set when BOSSONE staff confirmed the branch pin on the ground. */
  locationVerifiedAt: string | null;
  liftGateRequired: boolean;
  groundFloorBay: boolean;
  forkliftAccess: boolean;
  status: VerificationStatus;
  isActive: boolean;
  archived: boolean;
  canOrder: boolean;
  orderBlockReason: string | null;
  submittedAt: string | null;
  documents: VerificationDocumentDto[];
  events: VerificationEventDto[];
}

export interface AddressDto {
  id: string;
  salonId: string | null;
  salonName: string | null;
  label: string;
  recipientName: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  district: string;
  province: string;
  postalCode: string | null;
  /** ISO 3166-1 alpha-2. 'LK' for every address today. */
  countryCode: string;
  /** One-line address exactly as the customer confirmed it, when they gave one. */
  formattedAddress: string | null;
  /** Opaque reference for a future Places lookup. Never shown to the customer. */
  googlePlaceId: string | null;
  latitude: number | null;
  longitude: number | null;
  /** How the pin was obtained. Null when there is no pin. */
  locationSource: LocationSource | null;
  driverNotes: string | null;
  isDefault: boolean;
}

export interface UploadUrlDto {
  /** PUT the file to this URL (Supabase signed upload). */
  signedUrl: string;
  token: string;
  /** Pass this back when attaching the document. */
  path: string;
}

/* ================= Registration, preferences & language ================= */

/** Interface languages for customer screens. Must match the `AppLanguage` enum in schema.prisma. */
export const APP_LANGUAGES = ['en', 'si'] as const;
export type AppLanguage = (typeof APP_LANGUAGES)[number];

export function isAppLanguage(value: unknown): value is AppLanguage {
  return typeof value === 'string' && (APP_LANGUAGES as readonly string[]).includes(value);
}

/** Must match the `RestockFrequency` enum in schema.prisma. */
export const RESTOCK_FREQUENCIES = ['WEEKLY', 'EVERY_TWO_WEEKS', 'MONTHLY', 'EVERY_FEW_MONTHS', 'WHEN_NEEDED'] as const;
export type RestockFrequency = (typeof RESTOCK_FREQUENCIES)[number];

/** Usernames: 3-30 letters, numbers or underscores. Stored lower-case. */
export const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,30}$/;

export function normalizeUsername(input: string): string | null {
  const value = input.trim();
  return USERNAME_PATTERN.test(value) ? value.toLowerCase() : null;
}

/** Day 1-31 and month 1-12 that can exist together (29 Feb allowed). */
export function isValidBirthday(day: number, month: number): boolean {
  if (!Number.isInteger(day) || !Number.isInteger(month) || month < 1 || month > 12 || day < 1) return false;
  const max = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return day <= max;
}

/** Registration steps R01-R04, in order (R05 is the success page). */
export const REGISTRATION_STEPS = ['details', 'contact', 'identity', 'preferences'] as const;
export type RegistrationStep = (typeof REGISTRATION_STEPS)[number] | 'done';

/** Response of GET /account/registration: where the customer is in the sign-up journey. */
export interface RegistrationStatusDto {
  username: string | null;
  fullLegalName: string | null;
  nicMasked: string | null;
  email: string | null;
  phone: string | null;
  emailVerified: boolean;
  phoneVerified: boolean;
  preferredLanguage: AppLanguage;
  salon: Pick<
    SalonDto,
    'id' | 'tradeName' | 'street' | 'city' | 'district' | 'province' | 'postalCode' | 'latitude' | 'longitude' | 'phone' | 'status'
  > | null;
  identityStatus: VerificationStatus;
  /** Identity document kinds already uploaded (current files only). */
  documents: DocumentKind[];
  preferencesSaved: boolean;
  onboardingComplete: boolean;
  /** First step that still needs the customer. */
  nextStep: RegistrationStep;
}

export interface PreferenceOptionsDto {
  /** Hair product types for "What products are you interested in?" */
  interests: { slug: string; name: string; description: string | null; icon: string | null }[];
  /** Brands for "Which brands do you prefer?" */
  brands: { slug: string; name: string; wordmark: string; wordmarkSub: string; logoUrl: string | null }[];
}

export interface PreferencesDto {
  interests: string[];
  brands: string[];
  regularProducts: { id: string; name: string; brandName: string | null }[];
  restockFrequency: RestockFrequency | null;
}
