import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import {
  REQUIRED_IDENTITY_DOCUMENTS,
  isValidBirthday,
  maskNic,
  normalizeNic,
  normalizeUsername,
  type AppLanguage,
  type DocumentKind,
  type PreferenceOptionsDto,
  type PreferencesDto,
  type RegistrationStatusDto,
  type RegistrationStep,
} from '@bossone/shared';
import { VerificationStatus as DbStatus } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth-user';
import { BRAND_FILES_BUCKET, StorageService } from '../common/storage/storage.service';
import { SupabaseAdminService } from '../common/supabase/supabase-admin.service';
import { PrismaService } from '../prisma/prisma.service';
import { VISIBLE } from '../products/products.service';
import type { PreferencesBodyDto, ShoppingPreferencesDto, RegistrationDetailsDto } from './dto';
import { VerificationService } from './verification.service';

/** Top-level category group used for the "hair product interests" options. */
const INTEREST_GROUP = 'Hair';

/**
 * The customer sign-up journey (R01-R05).
 *
 * There is no manual approval step: the account works as soon as the email and mobile are verified.
 * Identity documents (NIC + selfie) are submitted at R03 and reviewed by staff in the background;
 * customers can order while they are PENDING_REVIEW (see canPlaceOrders in @bossone/shared).
 */
@Injectable()
export class RegistrationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly verification: VerificationService,
    private readonly supabase: SupabaseAdminService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  /* ---------------- Status ---------------- */

  async status(user: AuthUser): Promise<RegistrationStatusDto> {
    const profile = await this.verification.ensureProfile(user.id);
    const [record, salon, docs, interests, brands, regular, emailVerified] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({ where: { id: user.id } }),
      this.prisma.salon.findFirst({ where: { ownerId: user.id, archivedAt: null }, orderBy: { createdAt: 'asc' } }),
      this.prisma.verificationDocument.findMany({
        where: { userId: user.id, salonId: null, supersededAt: null },
        select: { kind: true },
      }),
      this.prisma.customerInterest.count({ where: { userId: user.id } }),
      this.prisma.customerPreferredBrand.count({ where: { userId: user.id } }),
      this.prisma.regularProduct.count({ where: { userId: user.id } }),
      this.supabase.isEmailConfirmed(user.authUserId),
    ]);

    const documents = [...new Set<DocumentKind>(docs.map((d) => d.kind as DocumentKind))];
    const detailsDone = !!(profile.username && profile.fullLegalName && profile.nicNumber && profile.termsAcceptedAt && profile.privacyAcceptedAt);
    const contactDone = emailVerified && !!record.phone && !!record.phoneVerifiedAt && !!salon;
    const identityDone = profile.identityStatus !== 'NOT_SUBMITTED' && !!salon && salon.status !== DbStatus.NOT_SUBMITTED;
    const onboardingComplete = detailsDone && contactDone && identityDone && !!profile.onboardingCompletedAt;

    let nextStep: RegistrationStep = 'done';
    if (!detailsDone) nextStep = 'details';
    else if (!contactDone) nextStep = 'contact';
    else if (!identityDone) nextStep = 'identity';
    else if (!onboardingComplete) nextStep = 'preferences';

    return {
      username: profile.username,
      fullLegalName: profile.fullLegalName,
      nicMasked: maskNic(profile.nicNumber),
      email: record.email,
      phone: record.phone,
      emailVerified,
      phoneVerified: !!record.phoneVerifiedAt,
      preferredLanguage: profile.preferredLanguage,
      salon: salon
        ? {
            id: salon.id,
            tradeName: salon.tradeName,
            street: salon.street,
            city: salon.city,
            district: salon.district,
            province: salon.province,
            postalCode: salon.postalCode,
            latitude: salon.latitude ? Number(salon.latitude) : null,
            longitude: salon.longitude ? Number(salon.longitude) : null,
            phone: salon.phone,
            status: salon.status,
          }
        : null,
      identityStatus: profile.identityStatus,
      documents,
      preferencesSaved: interests + brands + regular > 0 || !!profile.restockFrequency,
      onboardingComplete,
      nextStep,
    };
  }

  /* ---------------- R01: account details ---------------- */

  async usernameAvailable(raw: string, exceptUserId?: string): Promise<{ valid: boolean; available: boolean }> {
    const username = normalizeUsername(raw);
    if (!username) return { valid: false, available: false };
    const taken = await this.prisma.customerProfile.findFirst({
      where: { username, ...(exceptUserId ? { NOT: { userId: exceptUserId } } : {}) },
      select: { userId: true },
    });
    return { valid: true, available: !taken };
  }

  /**
   * Saves the R01 details once the account exists (right after the email is verified at R02).
   * Identity details are locked after submission, so this is refused once identity is under review.
   */
  async saveDetails(user: AuthUser, dto: RegistrationDetailsDto): Promise<RegistrationStatusDto> {
    if (!dto.acceptTerms || !dto.acceptPrivacy) {
      throw new BadRequestException('Accept the terms and conditions and the privacy policy to continue');
    }
    const username = normalizeUsername(dto.username);
    if (!username) throw new BadRequestException('Use 3-30 letters, numbers or underscores for your username');
    const nic = normalizeNic(dto.nicNumber);
    if (!nic) throw new BadRequestException('Enter a valid NIC number (e.g. 199012345678 or 901234567V)');
    const hasDay = dto.birthDay !== undefined && dto.birthDay !== null;
    const hasMonth = dto.birthMonth !== undefined && dto.birthMonth !== null;
    if (hasDay !== hasMonth) throw new BadRequestException('Choose both the day and the month of your birthday, or neither');
    if (hasDay && !isValidBirthday(dto.birthDay!, dto.birthMonth!)) throw new BadRequestException('That date does not exist');

    const profile = await this.verification.ensureProfile(user.id);
    if (profile.identityStatus !== 'NOT_SUBMITTED' && profile.nicNumber && profile.nicNumber !== nic) {
      throw new ConflictException('Your NIC is locked while your identity is under review or verified');
    }
    if (!(await this.usernameAvailable(username, user.id)).available) {
      throw new ConflictException('That username is already taken. Go back to step 1 and choose another.');
    }

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: user.id }, data: { fullName: dto.fullLegalName.trim() } });
      await tx.customerProfile.update({
        where: { userId: user.id },
        data: {
          username,
          fullLegalName: dto.fullLegalName.trim(),
          nicNumber: nic,
          birthDay: hasDay ? dto.birthDay : null,
          birthMonth: hasMonth ? dto.birthMonth : null,
          birthdayGreetings: hasDay ? dto.birthdayGreetings : false,
          marketingOptIn: dto.marketingOptIn,
          termsAcceptedAt: profile.termsAcceptedAt ?? now,
          privacyAcceptedAt: profile.privacyAcceptedAt ?? now,
          preferredLanguage: dto.preferredLanguage,
        },
      });
      await this.audit.record(
        {
          actorId: user.id,
          action: 'account.registration.details',
          entityType: 'CustomerProfile',
          entityId: user.id,
          newValues: { username, marketingOptIn: dto.marketingOptIn, preferredLanguage: dto.preferredLanguage },
        },
        tx,
      );
    });
    return this.status(user);
  }

  /** Enforce the registration sequence on the server, not only in the clients. */
  private async requireRegistrationContact(user: AuthUser): Promise<RegistrationStatusDto> {
    const status = await this.status(user);
    if (status.nextStep === 'details' || status.nextStep === 'contact') {
      throw new BadRequestException('Complete account details, verify email and mobile, and register your salon first');
    }
    return status;
  }

  private async requireRegistrationIdentity(user: AuthUser): Promise<void> {
    const status = await this.requireRegistrationContact(user);
    if (status.nextStep === 'identity') {
      throw new BadRequestException('Submit your identity and salon documents before completing registration');
    }
  }

  /* ---------------- R03: identity ---------------- */

  /**
   * Submits identity (and the registration salon) for background review.
   * The R03 screen states that continuing confirms the documents are the customer's own,
   * which is the declaration the review flow requires.
   * Safe to call again: anything already submitted is left as it is.
   */
  async completeIdentity(user: AuthUser): Promise<RegistrationStatusDto> {
    await this.requireRegistrationContact(user);
    const profile = await this.verification.ensureProfile(user.id);
    if (profile.identityStatus === 'NOT_SUBMITTED') {
      const docs = await this.prisma.verificationDocument.findMany({
        where: { userId: user.id, salonId: null, supersededAt: null },
        select: { kind: true },
      });
      const missing = REQUIRED_IDENTITY_DOCUMENTS.filter((k) => !docs.some((d) => d.kind === k));
      if (missing.length) {
        throw new BadRequestException('Upload both sides of your NIC and take your photo to continue');
      }
      await this.verification.submitIdentity(user, { declaration: true });
    }
    const salons = await this.prisma.salon.findMany({
      where: { ownerId: user.id, archivedAt: null, status: DbStatus.NOT_SUBMITTED },
      select: { id: true },
    });
    for (const s of salons) await this.verification.submitSalon(user, s.id, { declaration: true });
    return this.status(user);
  }

  /* ---------------- R04: shopping preferences ---------------- */

  async preferenceOptions(): Promise<PreferenceOptionsDto> {
    const [categories, brands, brandPairs] = await Promise.all([
      this.prisma.category.findMany({ where: { customerVisible: true }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] }),
      this.prisma.brand.findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] }),
      this.prisma.product.groupBy({ by: ['brandId', 'categoryId'], where: { ...VISIBLE, brandId: { not: null } } }),
    ]);
    const hairTops = new Set(categories.filter((c) => !c.parentId && c.groupName === INTEREST_GROUP).map((c) => c.id));
    const hairIds = new Set(categories.filter((c) => hairTops.has(c.id) || (c.parentId && hairTops.has(c.parentId))).map((c) => c.id));
    const hairBrands = new Set(brandPairs.filter((p) => p.categoryId && hairIds.has(p.categoryId)).map((p) => p.brandId!));

    return {
      interests: categories
        .filter((c) => c.parentId && hairTops.has(c.parentId))
        .map((c) => ({ slug: c.slug, name: c.name, description: c.shortDescription, icon: c.icon })),
      brands: brands
        .filter((b) => hairBrands.size === 0 || hairBrands.has(b.id))
        .map((b) => ({
          slug: b.slug,
          name: b.name,
          wordmark: b.wordmark ?? b.name.split(' ')[0].toUpperCase(),
          wordmarkSub: b.wordmarkSub ?? b.name,
          logoUrl: b.logoPath ? this.storage.publicUrl(BRAND_FILES_BUCKET, b.logoPath) : null,
        })),
    };
  }

  async preferences(user: AuthUser): Promise<PreferencesDto> {
    const profile = await this.verification.ensureProfile(user.id);
    const [interests, brands, regular] = await Promise.all([
      this.prisma.customerInterest.findMany({ where: { userId: user.id }, include: { category: { select: { slug: true } } } }),
      this.prisma.customerPreferredBrand.findMany({ where: { userId: user.id }, include: { brand: { select: { slug: true } } } }),
      this.prisma.regularProduct.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: 'asc' },
        include: { product: { select: { id: true, name: true, brand: { select: { name: true } } } } },
      }),
    ]);
    return {
      interests: interests.map((i) => i.category.slug),
      brands: brands.map((b) => b.brand.slug),
      regularProducts: regular.map((r) => ({ id: r.product.id, name: r.product.name, brandName: r.product.brand?.name ?? null })),
      restockFrequency: profile.restockFrequency,
    };
  }

  /** Replaces all preferences and marks registration complete. Every field is optional (empty lists allowed). */
  async savePreferences(user: AuthUser, dto: PreferencesBodyDto): Promise<PreferencesDto> {
    await this.requireRegistrationIdentity(user);
    await this.verification.ensureProfile(user.id);
    const [categories, brands, products] = await Promise.all([
      this.prisma.category.findMany({ where: { slug: { in: dto.interests } }, select: { id: true } }),
      this.prisma.brand.findMany({ where: { slug: { in: dto.brands } }, select: { id: true } }),
      this.prisma.product.findMany({ where: { id: { in: dto.regularProducts }, ...VISIBLE }, select: { id: true } }),
    ]);
    if (products.length !== new Set(dto.regularProducts).size) {
      throw new BadRequestException('One of your regular products is no longer available. Remove it and try again.');
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.customerInterest.deleteMany({ where: { userId: user.id } });
      await tx.customerPreferredBrand.deleteMany({ where: { userId: user.id } });
      await tx.regularProduct.deleteMany({ where: { userId: user.id } });
      if (categories.length) await tx.customerInterest.createMany({ data: categories.map((c) => ({ userId: user.id, categoryId: c.id })) });
      if (brands.length) await tx.customerPreferredBrand.createMany({ data: brands.map((b) => ({ userId: user.id, brandId: b.id })) });
      if (products.length) await tx.regularProduct.createMany({ data: products.map((p) => ({ userId: user.id, productId: p.id })) });
      await tx.customerProfile.update({
        where: { userId: user.id },
        data: { restockFrequency: dto.restockFrequency ?? null, onboardingCompletedAt: new Date() },
      });
    });
    return this.preferences(user);
  }

  /**
   * My Shopping Preferences (H12): replaces interests, favourite brands and restock frequency.
   * Leaves My Regular Products and the registration status alone.
   */
  async saveShoppingPreferences(user: AuthUser, dto: ShoppingPreferencesDto): Promise<PreferencesDto> {
    await this.verification.ensureProfile(user.id);
    const [categories, brands] = await Promise.all([
      this.prisma.category.findMany({ where: { slug: { in: dto.interests } }, select: { id: true } }),
      this.prisma.brand.findMany({ where: { slug: { in: dto.brands } }, select: { id: true } }),
    ]);
    await this.prisma.$transaction(async (tx) => {
      await tx.customerInterest.deleteMany({ where: { userId: user.id } });
      await tx.customerPreferredBrand.deleteMany({ where: { userId: user.id } });
      if (categories.length) await tx.customerInterest.createMany({ data: categories.map((c) => ({ userId: user.id, categoryId: c.id })) });
      if (brands.length) await tx.customerPreferredBrand.createMany({ data: brands.map((b) => ({ userId: user.id, brandId: b.id })) });
      await tx.customerProfile.update({ where: { userId: user.id }, data: { restockFrequency: dto.restockFrequency ?? null } });
    });
    return this.preferences(user);
  }

  /** "Skip for now" on R04: preferences stay empty, registration still completes. */
  async skipPreferences(user: AuthUser): Promise<RegistrationStatusDto> {
    await this.requireRegistrationIdentity(user);
    await this.verification.ensureProfile(user.id);
    await this.prisma.customerProfile.update({
      where: { userId: user.id },
      data: { onboardingCompletedAt: new Date() },
    });
    return this.status(user);
  }

  /* ---------------- Language ---------------- */

  async setLanguage(user: AuthUser, language: AppLanguage): Promise<{ preferredLanguage: AppLanguage }> {
    await this.verification.ensureProfile(user.id);
    await this.prisma.customerProfile.update({ where: { userId: user.id }, data: { preferredLanguage: language } });
    return { preferredLanguage: language };
  }
}
