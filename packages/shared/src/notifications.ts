/**
 * Notification centre (H18). The server stores a `kind` plus parameters; the web app writes
 * the sentence in the customer's language. Keep NOTIFICATION_CATEGORIES in sync with the Prisma enum.
 */
export const NOTIFICATION_CATEGORIES = ['ORDERS', 'PAYMENTS', 'DELIVERY', 'SUPPORT', 'PRODUCTS', 'ACCOUNT'] as const;
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

/** Order and payment notices can't be switched off: they are needed to run the account. */
export const REQUIRED_NOTIFICATION_CATEGORIES: readonly NotificationCategory[] = ['ORDERS', 'PAYMENTS'];

export const NOTIFICATION_KINDS = [
  'ORDER_PLACED',
  'ORDER_PICKED',
  'ORDER_QC_PASSED',
  'ORDER_OUT_FOR_DELIVERY',
  'ORDER_DELIVERED',
  'ORDER_CANCELLED',
  'PAYMENT_CONFIRMED',
  'PAYMENT_FAILED',
  'SUPPORT_REPLY',
  'PRODUCT_BACK_IN_STOCK',
  'IDENTITY_VERIFIED',
  'IDENTITY_REJECTED',
  'SALON_VERIFIED',
  'SALON_REJECTED',
  'CANCEL_APPROVED',
  'CANCEL_REJECTED',
  'DELIVERY_ARRIVED',
  'COD_PARTLY_COLLECTED',
  'CREDIT_NOTE_ISSUED',
  'LOYALTY_POINTS_EARNED',
  'RETURN_REQUESTED',
  'RETURN_DECIDED',
  'RETURN_COMPLETED',
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export const NOTIFICATION_CATEGORY_OF: Record<NotificationKind, NotificationCategory> = {
  ORDER_PLACED: 'ORDERS',
  ORDER_PICKED: 'ORDERS',
  ORDER_QC_PASSED: 'ORDERS',
  ORDER_OUT_FOR_DELIVERY: 'DELIVERY',
  ORDER_DELIVERED: 'DELIVERY',
  ORDER_CANCELLED: 'ORDERS',
  PAYMENT_CONFIRMED: 'PAYMENTS',
  PAYMENT_FAILED: 'PAYMENTS',
  SUPPORT_REPLY: 'SUPPORT',
  PRODUCT_BACK_IN_STOCK: 'PRODUCTS',
  IDENTITY_VERIFIED: 'ACCOUNT',
  IDENTITY_REJECTED: 'ACCOUNT',
  SALON_VERIFIED: 'ACCOUNT',
  SALON_REJECTED: 'ACCOUNT',
  CANCEL_APPROVED: 'ORDERS',
  CANCEL_REJECTED: 'ORDERS',
  DELIVERY_ARRIVED: 'DELIVERY',
  COD_PARTLY_COLLECTED: 'PAYMENTS',
  CREDIT_NOTE_ISSUED: 'PAYMENTS',
  LOYALTY_POINTS_EARNED: 'ACCOUNT',
  RETURN_REQUESTED: 'ORDERS',
  RETURN_DECIDED: 'ORDERS',
  RETURN_COMPLETED: 'ORDERS',
};

/** Shown under "Important notices": things the salon may need to act on. */
export const PRIORITY_KINDS: readonly NotificationKind[] = [
  'ORDER_CANCELLED',
  'PAYMENT_FAILED',
  'IDENTITY_REJECTED',
  'SALON_REJECTED',
  'ORDER_OUT_FOR_DELIVERY',
  'DELIVERY_ARRIVED',
  'CANCEL_REJECTED',
  'RETURN_DECIDED',
];

/** Values the web app puts into the sentence and the link. All optional. */
export interface NotificationParams {
  orderId?: string;
  orderNumber?: string;
  total?: string;
  threadId?: string;
  threadKind?: 'ORDER' | 'SUPPORT';
  threadNumber?: string;
  subject?: string;
  staffName?: string;
  productId?: string;
  productName?: string;
  price?: string;
  salonId?: string;
  salonName?: string;
  reason?: string;
  amount?: string;
  due?: string;
  points?: string;
  creditNoteNumber?: string;
  /** Return case reference, e.g. RT-00012. */
  returnReference?: string;
  /** What the customer asked for, or what the Accountant decided. */
  outcome?: string;
}

export interface NotificationDto {
  id: string;
  kind: NotificationKind;
  category: NotificationCategory;
  params: NotificationParams;
  priority: boolean;
  read: boolean;
  createdAt: string;
}

export const NOTIFICATION_FILTERS = ['all', 'unread', ...NOTIFICATION_CATEGORIES] as const;
export type NotificationFilter = (typeof NOTIFICATION_FILTERS)[number];

export interface NotificationListDto {
  items: NotificationDto[];
  /** More older notifications exist: pass `before` = the last item's createdAt. */
  hasMore: boolean;
  counts: Record<NotificationFilter, number>;
  priority: number;
}

export interface NotificationSettingsDto {
  categories: { category: NotificationCategory; enabled: boolean; required: boolean }[];
}

/** How long notifications are kept. */
export const NOTIFICATION_KEEP_DAYS = 180;
export const NOTIFICATION_PAGE = 20;
