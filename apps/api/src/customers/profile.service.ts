import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { isValidBirthday, maskNic, normalizeSriLankanPhone, normalizeUsername, type CustomerProfileDto } from '@bossone/shared';
import { DataRequestStatus, Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { loadEnv } from '../config/env';
import type { AuthUser } from '../auth/auth-user';
import { SmsService } from '../common/sms/sms.service';
import { SupabaseAdminService } from '../common/supabase/supabase-admin.service';
import { PrismaService } from '../prisma/prisma.service';
import type { DataRequestDto, UpdateProfileDto } from './dto';
import {
  OTP_MAX_ATTEMPTS,
  OTP_MAX_PER_HOUR,
  OTP_RESEND_COOLDOWN_MS,
  OTP_TTL_MS,
  generateOtp,
  hashOtp,
  otpMatches,
} from './rules';
import { VerificationService } from './verification.service';

@Injectable()
export class ProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly verification: VerificationService,
    private readonly sms: SmsService,
    private readonly supabase: SupabaseAdminService,
    private readonly audit: AuditService,
  ) {}

  async get(user: AuthUser): Promise<CustomerProfileDto> {
    const profile = await this.verification.ensureProfile(user.id);
    const record = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    return {
      userId: record.id,
      username: profile.username,
      preferredLanguage: profile.preferredLanguage,
      birthDay: profile.birthDay,
      birthMonth: profile.birthMonth,
      birthdayGreetings: profile.birthdayGreetings,
      marketingOptIn: profile.marketingOptIn,
      email: record.email,
      phone: record.phone,
      fullName: record.fullName,
      fullLegalName: profile.fullLegalName,
      nicMasked: maskNic(profile.nicNumber),
      designation: profile.designation,
      deskPhone: profile.deskPhone,
      identityStatus: profile.identityStatus,
      activeSalonId: profile.activeSalonId,
      emailVerified: await this.supabase.isEmailConfirmed(user.authUserId),
      phoneVerified: !!record.phoneVerifiedAt,
    };
  }

  async update(user: AuthUser, dto: UpdateProfileDto): Promise<CustomerProfileDto> {
    let deskPhone: string | undefined;
    if (dto.deskPhone) {
      deskPhone = normalizeSriLankanPhone(dto.deskPhone) ?? undefined;
      if (!deskPhone) throw new BadRequestException('Enter a valid desk phone number');
    }
    let username: string | undefined;
    if (dto.username !== undefined) {
      username = normalizeUsername(dto.username.replace(/^@/, '')) ?? undefined;
      if (!username) throw new BadRequestException('Use 3-30 letters, numbers or underscores');
      const taken = await this.prisma.customerProfile.findFirst({ where: { username, NOT: { userId: user.id } }, select: { userId: true } });
      if (taken) throw new ConflictException('This username is already taken');
    }
    // Birthday: both parts together, or both cleared.
    let birthday: { birthDay: number | null; birthMonth: number | null } | undefined;
    if (dto.birthDay !== undefined || dto.birthMonth !== undefined) {
      const day = dto.birthDay ?? null;
      const month = dto.birthMonth ?? null;
      if ((day === null) !== (month === null)) throw new BadRequestException('Choose both the day and the month');
      if (day !== null && month !== null && !isValidBirthday(day, month)) throw new BadRequestException('That date does not exist');
      birthday = { birthDay: day, birthMonth: month };
    }
    await this.verification.ensureProfile(user.id);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: user.id }, data: { fullName: dto.fullName?.trim() } }),
      this.prisma.customerProfile.update({
        where: { userId: user.id },
        data: {
          ...(username ? { username } : {}),
          ...(birthday ?? {}),
          designation: dto.designation?.trim(),
          deskPhone,
          preferredLanguage: dto.preferredLanguage,
          birthdayGreetings: dto.birthdayGreetings,
          marketingOptIn: dto.marketingOptIn,
        },
      }),
    ]);
    return this.get(user);
  }

  /* ---------------- Phone verification (our own OTP; SMS provider pluggable) ---------------- */

  async sendPhoneOtp(user: AuthUser, rawPhone: string) {
    const phone = this.phone(rawPhone);
    const taken = await this.prisma.user.findFirst({
      where: { phone, phoneVerifiedAt: { not: null }, NOT: { id: user.id } },
    });
    if (taken) throw new ConflictException('This phone number is already verified on another account');

    const now = Date.now();
    const recent = await this.prisma.phoneOtp.findMany({
      where: { userId: user.id, createdAt: { gte: new Date(now - 60 * 60 * 1000) } },
      orderBy: { createdAt: 'desc' },
    });
    if (recent[0] && now - recent[0].createdAt.getTime() < OTP_RESEND_COOLDOWN_MS) {
      const wait = Math.ceil((OTP_RESEND_COOLDOWN_MS - (now - recent[0].createdAt.getTime())) / 1000);
      throw new HttpException(`Wait ${wait}s before requesting another code`, HttpStatus.TOO_MANY_REQUESTS);
    }
    if (recent.length >= OTP_MAX_PER_HOUR) {
      throw new HttpException('Too many codes requested. Try again in an hour.', HttpStatus.TOO_MANY_REQUESTS);
    }

    const code = generateOtp();
    await this.prisma.phoneOtp.create({
      data: {
        userId: user.id,
        phone,
        codeHash: hashOtp(code, user.id, phone),
        expiresAt: new Date(now + OTP_TTL_MS),
      },
    });
    const sent = await this.sms.send(phone, `Your BOSSONE.LK verification code is ${code}. It expires in 10 minutes.`);
    if (!sent) throw new ServiceUnavailableException('Could not send the SMS. Try again shortly.');
    return {
      phone,
      expiresInSeconds: OTP_TTL_MS / 1000,
      resendInSeconds: OTP_RESEND_COOLDOWN_MS / 1000,
      // Development only (no SMS provider): lets testers fill the code without reading the API console.
      ...(loadEnv().NODE_ENV !== 'production' ? { devCode: code } : {}),
    };
  }

  async verifyPhoneOtp(user: AuthUser, rawPhone: string, code: string): Promise<CustomerProfileDto> {
    const phone = this.phone(rawPhone);
    // Only the latest issued challenge for this account may be used. Never
    // fall back to an older challenge after the newest is consumed or expires.
    const otp = await this.prisma.phoneOtp.findFirst({
      where: { userId: user.id },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    if (!otp || otp.phone !== phone || otp.consumedAt || otp.expiresAt <= new Date()) {
      throw new BadRequestException('The code has expired. Request a new one.');
    }
    if (otp.attempts >= OTP_MAX_ATTEMPTS) {
      throw new BadRequestException('Too many wrong attempts. Request a new code.');
    }
    const usable = {
      id: otp.id,
      userId: user.id,
      phone,
      consumedAt: null,
      expiresAt: { gt: new Date() },
      attempts: { lt: OTP_MAX_ATTEMPTS },
    };
    if (!otpMatches(code, user.id, phone, otp.codeHash)) {
      await this.prisma.phoneOtp.updateMany({ where: usable, data: { attempts: { increment: 1 } } });
      throw new BadRequestException('Incorrect code');
    }
    try {
      await this.prisma.$transaction(async (tx) => {
        const now = new Date();
        const claimed = await tx.phoneOtp.updateMany({
          where: { ...usable, expiresAt: { gt: now } },
          data: { consumedAt: now },
        });
        if (claimed.count !== 1) {
          throw new BadRequestException('The code is no longer valid. Request a new one.');
        }
        await tx.user.update({ where: { id: user.id }, data: { phone, phoneVerifiedAt: now } });
        await this.audit.record(
          { actorId: user.id, action: 'account.phone.verify', entityType: 'User', entityId: user.id, newValues: { phone } },
          tx,
        );
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('This phone number is already in use on another account');
      }
      throw err;
    }
    return this.get(user);
  }

  /* ---------------- Privacy requests (A12) ---------------- */

  async dataRequests(user: AuthUser) {
    const rows = await this.prisma.dataRequest.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => ({
      id: r.id,
      type: r.type,
      status: r.status,
      createdAt: r.createdAt.toISOString(),
      completedAt: r.completedAt?.toISOString() ?? null,
    }));
  }

  async createDataRequest(user: AuthUser, dto: DataRequestDto) {
    const open = await this.prisma.dataRequest.findFirst({
      where: {
        userId: user.id,
        type: dto.type,
        status: { in: [DataRequestStatus.REQUESTED, DataRequestStatus.IN_PROGRESS] },
      },
    });
    if (open) throw new ConflictException('You already have an open request of this type');
    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.dataRequest.create({
        data: { userId: user.id, type: dto.type, reason: dto.reason?.trim() },
      });
      await this.audit.record(
        { actorId: user.id, action: `privacy.${dto.type.toLowerCase()}.request`, entityType: 'DataRequest', entityId: row.id },
        tx,
      );
      return row;
    });
    return { id: created.id, type: created.type, status: created.status, createdAt: created.createdAt.toISOString(), completedAt: null };
  }

  private phone(input: string): string {
    const phone = normalizeSriLankanPhone(input);
    if (!phone) throw new BadRequestException('Enter a valid Sri Lankan mobile number');
    return phone;
  }
}
