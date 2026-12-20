import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  Max,
  Min,
  IsBoolean,
  IsEmail,
  IsIn,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  APP_LANGUAGES,
  LOCATION_SOURCES,
  type LocationSource,
  RESTOCK_FREQUENCIES,
  ALLOWED_UPLOAD_TYPES,
  DOCUMENT_KINDS,
  MAX_REGULAR_PRODUCTS,
  REVIEW_DECISIONS,
  SRI_LANKA_PROVINCES,
  type AppLanguage,
  type DocumentKind,
  type RestockFrequency,
  type ReviewDecision,
} from '@bossone/shared';

const PHONE = /^(\+94|0094|0)?[0-9]{9}$/;
const PHONE_MESSAGE = 'Enter a Sri Lankan phone number, e.g. 0771234567';
const POSTAL = /^[0-9]{5}$/;

/* ---------------- Profile ---------------- */

export class UpdateProfileDto {
  @ApiPropertyOptional({ example: 'Chamari Perera' })
  @IsOptional()
  @IsString()
  @Length(2, 120)
  fullName?: string;

  @ApiPropertyOptional({ example: 'Salon Director' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  designation?: string;

  @ApiPropertyOptional({ example: '0112345678' })
  @IsOptional()
  @Matches(PHONE, { message: PHONE_MESSAGE })
  deskPhone?: string;

  @ApiPropertyOptional({ enum: APP_LANGUAGES })
  @IsOptional()
  @IsIn(APP_LANGUAGES)
  preferredLanguage?: AppLanguage;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  birthdayGreetings?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  marketingOptIn?: boolean;

  @ApiPropertyOptional({ example: 'aura_salon', description: '3-30 letters, numbers or underscores' })
  @IsOptional()
  @Matches(/^@?[A-Za-z0-9_]{3,30}$/, { message: 'Use 3-30 letters, numbers or underscores' })
  username?: string;

  @ApiPropertyOptional({ description: 'Birthday day (1-31); send with birthMonth, or both null to clear', nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(31)
  birthDay?: number | null;

  @ApiPropertyOptional({ description: 'Birthday month (1-12)', nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  birthMonth?: number | null;
}

/** My Shopping Preferences (H12). Regular products are managed on their own page. */
export class ShoppingPreferencesDto {
  @ApiProperty({ type: [String], description: 'Category slugs' })
  @IsArray()
  @ArrayMaxSize(30)
  @Matches(/^[a-z0-9-]{1,80}$/, { each: true })
  interests: string[];

  @ApiProperty({ type: [String], description: 'Brand slugs' })
  @IsArray()
  @ArrayMaxSize(40)
  @Matches(/^[a-z0-9-]{1,80}$/, { each: true })
  brands: string[];

  @ApiPropertyOptional({ enum: RESTOCK_FREQUENCIES, nullable: true })
  @IsOptional()
  @IsIn(RESTOCK_FREQUENCIES)
  restockFrequency?: RestockFrequency | null;
}

export class LanguageDto {
  @ApiProperty({ enum: APP_LANGUAGES })
  @IsIn(APP_LANGUAGES, { message: 'Choose English or Sinhala' })
  preferredLanguage: AppLanguage;
}

/* ---------------- Registration (R01) ---------------- */

export class RegistrationDetailsDto {
  @ApiProperty({ example: 'salon_elegance_lk' })
  @Matches(/^[A-Za-z0-9_]{3,30}$/, { message: 'Use 3-30 letters, numbers or underscores' })
  username: string;

  @ApiProperty({ example: 'Chamari Perera' })
  @IsString()
  @Length(3, 120)
  fullLegalName: string;

  @ApiProperty({ example: '199012345678' })
  @IsString()
  @Length(10, 12)
  nicNumber: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 31 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(31)
  birthDay?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 12 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  birthMonth?: number;

  @ApiProperty()
  @IsBoolean()
  birthdayGreetings: boolean;

  @ApiProperty()
  @IsBoolean()
  marketingOptIn: boolean;

  @ApiProperty({ description: 'Must be true' })
  @IsBoolean()
  acceptTerms: boolean;

  @ApiProperty({ description: 'Must be true' })
  @IsBoolean()
  acceptPrivacy: boolean;

  @ApiProperty({ enum: APP_LANGUAGES })
  @IsIn(APP_LANGUAGES)
  preferredLanguage: AppLanguage;
}

/* ---------------- Shopping preferences (R04) ---------------- */

export class PreferencesBodyDto {
  @ApiProperty({ type: [String], description: 'Category slugs' })
  @IsArray()
  @ArrayMaxSize(30)
  @Matches(/^[a-z0-9-]{1,80}$/, { each: true })
  interests: string[];

  @ApiProperty({ type: [String], description: 'Brand slugs' })
  @IsArray()
  @ArrayMaxSize(40)
  @Matches(/^[a-z0-9-]{1,80}$/, { each: true })
  brands: string[];

  @ApiProperty({ type: [String], description: 'Product ids for My Regular Products' })
  @IsArray()
  @ArrayMaxSize(MAX_REGULAR_PRODUCTS)
  @IsUUID('all', { each: true })
  regularProducts: string[];

  @ApiPropertyOptional({ enum: RESTOCK_FREQUENCIES, nullable: true })
  @IsOptional()
  @IsIn(RESTOCK_FREQUENCIES)
  restockFrequency?: RestockFrequency | null;
}

export class SendPhoneOtpDto {
  @ApiProperty({ example: '0771234567' })
  @Matches(PHONE, { message: PHONE_MESSAGE })
  phone: string;
}

export class VerifyPhoneOtpDto extends SendPhoneOtpDto {
  @ApiProperty({ example: '123456' })
  @Matches(/^[0-9]{6}$/, { message: 'Enter the 6-digit code' })
  code: string;
}

/* ---------------- Verification documents ---------------- */

export class UploadUrlRequestDto {
  @ApiProperty({ enum: DOCUMENT_KINDS })
  @IsIn(DOCUMENT_KINDS)
  kind: DocumentKind;

  @ApiProperty({ enum: ALLOWED_UPLOAD_TYPES })
  @IsIn(ALLOWED_UPLOAD_TYPES)
  contentType: string;

  @ApiPropertyOptional({ description: 'Set for salon documents; omit for identity documents' })
  @IsOptional()
  @IsUUID()
  salonId?: string;
}

export class AttachDocumentDto {
  @ApiProperty({ enum: DOCUMENT_KINDS })
  @IsIn(DOCUMENT_KINDS)
  kind: DocumentKind;

  @ApiProperty({ description: 'The `path` returned by the upload-url call' })
  @IsString()
  @MaxLength(300)
  path: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  salonId?: string;
}

export class SaveIdentityDto {
  @ApiPropertyOptional({ example: 'Chamari Dilrukshi Perera' })
  @IsOptional()
  @IsString()
  @Length(3, 160)
  fullLegalName?: string;

  @ApiPropertyOptional({ example: '199012345678' })
  @IsOptional()
  @IsString()
  @MaxLength(14)
  nicNumber?: string;
}

export class SubmitDto {
  @ApiPropertyOptional({ description: 'Required when answering a clarification request' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  message?: string;

  @ApiProperty({ description: 'Customer confirms the details are true' })
  @IsBoolean()
  declaration: boolean;
}

/* ---------------- Salons ---------------- */

export class CreateSalonDto {
  @ApiProperty({ example: 'Aura Luxury Salon & Spa' })
  @IsString()
  @Length(2, 160)
  tradeName: string;

  @ApiPropertyOptional({ example: 'Flagship' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  branchTag?: string;

  @ApiProperty({ example: '0112345678' })
  @Matches(PHONE, { message: PHONE_MESSAGE })
  phone: string;

  @ApiPropertyOptional({ example: 'accounts@aurasalon.lk' })
  @IsOptional()
  @IsEmail()
  invoiceEmail?: string;

  @ApiPropertyOptional({ example: 'PV00293481' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  businessRegNo?: string;

  @ApiProperty({ example: 'No. 48/2, Ward Place' })
  @IsString()
  @Length(3, 200)
  street: string;

  @ApiProperty({ example: 'Colombo 07' })
  @IsString()
  @Length(2, 80)
  city: string;

  @ApiProperty({ example: 'Colombo' })
  @IsString()
  district: string;

  @ApiProperty({ example: 'Western', enum: SRI_LANKA_PROVINCES })
  @IsIn(SRI_LANKA_PROVINCES)
  province: string;

  @ApiPropertyOptional({ example: '00700' })
  @IsOptional()
  @Matches(POSTAL, { message: 'Postal code is 5 digits' })
  postalCode?: string;

  @ApiPropertyOptional({ example: 6.9147 })
  @IsOptional()
  @IsLatitude()
  latitude?: number;

  @ApiPropertyOptional({ example: 79.8668 })
  @IsOptional()
  @IsLongitude()
  longitude?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  liftGateRequired?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  groundFloorBay?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  forkliftAccess?: boolean;
}

/** All fields optional; which ones may change depends on the salon's status (see rules.ts). */
export class UpdateSalonDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(2, 160) tradeName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) branchTag?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(PHONE, { message: PHONE_MESSAGE }) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() invoiceEmail?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) businessRegNo?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(3, 200) street?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(2, 80) city?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() district?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(SRI_LANKA_PROVINCES) province?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(POSTAL, { message: 'Postal code is 5 digits' }) postalCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsLatitude() latitude?: number;
  @ApiPropertyOptional() @IsOptional() @IsLongitude() longitude?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() liftGateRequired?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() groundFloorBay?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() forkliftAccess?: boolean;
}

/* ---------------- Addresses ---------------- */

export class AddressDto {
  @ApiProperty({ example: 'Ward Place salon' })
  @IsString()
  @Length(2, 60)
  label: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  salonId?: string;

  @ApiProperty({ example: 'Nimal Silva' })
  @IsString()
  @Length(2, 120)
  recipientName: string;

  @ApiProperty({ example: '0771234567' })
  @Matches(PHONE, { message: PHONE_MESSAGE })
  phone: string;

  @ApiProperty({ example: 'No. 48/2, Ward Place' })
  @IsString()
  @Length(3, 200)
  line1: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  line2?: string;

  @ApiProperty({ example: 'Colombo 07' })
  @IsString()
  @Length(2, 80)
  city: string;

  @ApiProperty({ example: 'Colombo' })
  @IsString()
  district: string;

  @ApiProperty({ example: 'Western', enum: SRI_LANKA_PROVINCES })
  @IsIn(SRI_LANKA_PROVINCES)
  province: string;

  @ApiPropertyOptional({ example: '00700' })
  @IsOptional()
  @Matches(POSTAL, { message: 'Postal code is 5 digits' })
  postalCode?: string;

  @ApiPropertyOptional() @IsOptional() @IsLatitude() latitude?: number;
  @ApiPropertyOptional() @IsOptional() @IsLongitude() longitude?: number;

  @ApiPropertyOptional({ enum: LOCATION_SOURCES, description: 'How the pin was obtained' })
  @IsOptional()
  @IsIn(LOCATION_SOURCES)
  locationSource?: LocationSource;

  @ApiPropertyOptional({ example: 'LK', description: 'ISO 3166-1 alpha-2' })
  @IsOptional()
  @IsString()
  @Length(2, 2)
  countryCode?: string;

  @ApiPropertyOptional({ example: 'No. 48/2, Ward Place, Colombo 07, Sri Lanka' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  formattedAddress?: string;

  @ApiPropertyOptional({ description: 'Opaque Places reference, kept for a future provider lookup' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  googlePlaceId?: string;

  @ApiPropertyOptional({ example: 'Narrow lane - small vans only' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  driverNotes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}

/* ---------------- Privacy ---------------- */

export class DataRequestDto {
  @ApiProperty({ enum: ['EXPORT', 'DELETION'] })
  @IsIn(['EXPORT', 'DELETION'])
  type: 'EXPORT' | 'DELETION';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}

/* ---------------- Staff review ---------------- */

export class ReviewDecisionDto {
  @ApiProperty({ enum: Object.keys(REVIEW_DECISIONS) })
  @IsIn(Object.keys(REVIEW_DECISIONS))
  decision: ReviewDecision;

  @ApiPropertyOptional({ description: 'Required for reject and clarify; shown to the customer' })
  @IsOptional()
  @IsString()
  @MinLength(5)
  @MaxLength(2000)
  message?: string;
}
