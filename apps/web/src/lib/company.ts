/**
 * Company registration details for the footer, from apps/web/.env.local.
 * Each one is shown only when it is set, so the site never shows made-up registration numbers.
 */
export const COMPANY = {
  name: process.env.NEXT_PUBLIC_COMPANY_NAME?.trim() || 'BOSSONE.LK',
  regNo: process.env.NEXT_PUBLIC_COMPANY_REG_NO?.trim() || null,
  svat: process.env.NEXT_PUBLIC_COMPANY_SVAT_NO?.trim() || null,
  vat: process.env.NEXT_PUBLIC_COMPANY_VAT_NO?.trim() || null,
  /** Seller details printed on invoices. */
  address: process.env.NEXT_PUBLIC_COMPANY_ADDRESS?.trim() || null,
  email: process.env.NEXT_PUBLIC_COMPANY_EMAIL?.trim() || null,
};
