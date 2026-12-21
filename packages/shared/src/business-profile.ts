export const BUSINESS_PROFILE_KEY = 'business.profile';
export interface BusinessProfile {
  tradingName: string | null;
  legalName: string | null;
  registrationNo: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  /** Printed on invoices, receipts and credit notes when set. */
  vatNo: string | null;
  svatNo: string | null;
}
