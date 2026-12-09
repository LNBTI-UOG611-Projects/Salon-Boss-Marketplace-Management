/** Contact details from apps/web/.env.local. Empty values hide the matching buttons. */
export const SUPPORT = {
  phone: process.env.NEXT_PUBLIC_SUPPORT_PHONE?.trim() || null,
  email: process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim() || null,
  hours: process.env.NEXT_PUBLIC_SUPPORT_HOURS?.trim() || null,
};

export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;
