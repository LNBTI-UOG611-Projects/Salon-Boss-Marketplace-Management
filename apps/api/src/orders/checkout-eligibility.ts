import { canPlaceOrders } from '@bossone/shared';
import type { Prisma } from '@prisma/client';

type EligibilityDb = Pick<Prisma.TransactionClient, 'user' | 'salon'>;

/** The same ordering policy for web and mobile; submission is enough, staff approval is not required. */
export async function checkoutEligibility(db: EligibilityDb, userId: string, emailVerified: boolean): Promise<{ problem: string | null; salonIds: string[] }> {
  const blocked = (problem: string) => ({ problem, salonIds: [] });
  const account = await db.user.findUnique({
    where: { id: userId },
    select: {
      userType: true, status: true, deletedAt: true, email: true, phone: true, phoneVerifiedAt: true,
      customerProfile: { select: {
        username: true, fullLegalName: true, nicNumber: true,
        termsAcceptedAt: true, privacyAcceptedAt: true, identityStatus: true,
      } },
    },
  });
  if (!account || account.userType !== 'CUSTOMER' || account.status !== 'ACTIVE' || account.deletedAt) {
    return blocked('An active customer account is required to order');
  }
  if (!emailVerified || !account.email || !account.phone || !account.phoneVerifiedAt) {
    return blocked('Verify your email and mobile number before ordering');
  }
  const profile = account.customerProfile;
  if (!profile?.username || !profile.fullLegalName || !profile.nicNumber || !profile.termsAcceptedAt || !profile.privacyAcceptedAt) {
    return blocked('Complete your account details before ordering');
  }
  const salons = await db.salon.findMany({
    where: { ownerId: userId, archivedAt: null },
    select: { id: true, status: true },
  });
  const salonIds = salons.filter((salon) => canPlaceOrders(profile.identityStatus, salon.status)).map((salon) => salon.id);
  if (!salonIds.length) {
    return blocked('Submit your identity and salon documents or resolve any outstanding verification issues before ordering');
  }
  return { problem: null, salonIds };
}
