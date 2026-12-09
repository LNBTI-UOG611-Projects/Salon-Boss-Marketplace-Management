import type { OrderStatus, PaymentStatus } from './orders';

/**
 * Conversations between salons and the BOSSONE team (designs H08 and H10).
 *
 * One model covers both screens:
 * - ORDER threads: one per order ("Order Chat"), opened from the order.
 * - SUPPORT threads: general requests ("My Support Requests"), opened from the Help Centre.
 *
 * Must match the enums in apps/api/prisma/schema.prisma.
 */
export const THREAD_KINDS = ['ORDER', 'SUPPORT'] as const;
export type ThreadKind = (typeof THREAD_KINDS)[number];

/** OPEN = waiting for the team, WAITING_CUSTOMER = the team replied, RESOLVED = closed. */
export const THREAD_STATUSES = ['OPEN', 'WAITING_CUSTOMER', 'RESOLVED'] as const;
export type ThreadStatus = (typeof THREAD_STATUSES)[number];

export const SUPPORT_ISSUE_CATEGORIES = [
  'DAMAGED_PRODUCT',
  'MISSING_ITEMS',
  'WRONG_PRODUCT',
  'PRODUCT_QUALITY',
  'DELIVERY_ISSUE',
  'PAYMENT_INVOICE',
  'OTHER',
] as const;
export type SupportIssueCategory = (typeof SUPPORT_ISSUE_CATEGORIES)[number];
export const SUPPORT_ISSUE_REASONS = [
  'deliveryDelayed',
  'changeTiming',
  'unableToReceive',
  'otherDelivery',
  'billing',
  'invoice',
] as const;

/** Help Centre topics (H09); also the topic of a support request. */
export const HELP_TOPICS = ['ACCOUNT', 'SHOPPING', 'PRODUCTS', 'PAYMENTS', 'WEBSITE', 'OTHER'] as const;
export type HelpTopic = (typeof HELP_TOPICS)[number];

export const MESSAGE_AUTHORS = ['CUSTOMER', 'STAFF', 'SYSTEM'] as const;
export type MessageAuthor = (typeof MESSAGE_AUTHORS)[number];

/**
 * Events shown as small centred notes in a conversation. The text is translated in the app;
 * for ORDER_STATUS the message body holds the new order status.
 */
export const THREAD_EVENTS = ['CHAT_STARTED', 'REQUEST_CREATED', 'RESOLVED', 'REOPENED', 'ORDER_STATUS'] as const;
export type ThreadEvent = (typeof THREAD_EVENTS)[number];

/** Files that can be attached to a message (stored in the private support-attachments bucket). */
export const ATTACHMENT_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
] as const;
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
export const MAX_MESSAGE_LENGTH = 4000;
export const MAX_SUBJECT_LENGTH = 120;

/** Display number of a support request: HELP-00125. Order threads show the order number instead. */
export function requestNumber(n: number): string {
  return `HELP-${String(n).padStart(5, '0')}`;
}

/** Status after a new message: a customer message waits for the team, a team reply waits for the customer. */
export function statusAfterMessage(author: MessageAuthor, current: ThreadStatus): ThreadStatus {
  if (author === 'CUSTOMER') return 'OPEN';
  if (author === 'STAFF') return 'WAITING_CUSTOMER';
  return current;
}

/** Customers may close their own support requests; order chats stay open while the order exists. */
export function customerCanResolve(kind: ThreadKind, status: ThreadStatus): boolean {
  return kind === 'SUPPORT' && status !== 'RESOLVED';
}

export interface AttachmentDto {
  name: string;
  contentType: string;
  size: number;
  /** Short-lived signed download link; null if the file could not be signed. */
  url: string | null;
}

export interface MessageDto {
  id: string;
  author: MessageAuthor;
  /** Name shown above the bubble (customer's or team member's); null for system notes. */
  authorName: string | null;
  /** True when the signed-in user wrote it. */
  mine: boolean;
  body: string;
  event: ThreadEvent | null;
  attachment: AttachmentDto | null;
  at: string;
  /** Internal staff note (team only). Customers never receive these. */
  internal?: boolean;
}

export interface ThreadOrderDto {
  id: string;
  number: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  total: string;
  itemCount: number;
  unitCount: number;
  deliverTo: string;
  /** Up to three product names, for the order strip at the top of the chat. */
  productNames: string[];
}

export interface ThreadSummaryDto {
  id: string;
  kind: ThreadKind;
  /** HELP-00125 for requests, BO-2026-00125 for order chats. */
  number: string;
  subject: string;
  topic: HelpTopic | null;
  issueCategory?: SupportIssueCategory | null;
  status: ThreadStatus;
  order: ThreadOrderDto | null;
  lastMessage: { body: string; author: MessageAuthor; event: ThreadEvent | null; hasAttachment: boolean; at: string } | null;
  /** Messages the viewer has not read yet. */
  unread: number;
  assignedTo: string | null;
  customerName: string;
  salonName: string | null;
  createdAt: string;
  lastMessageAt: string;
}

export interface ThreadDto extends ThreadSummaryDto {
  messages: MessageDto[];
  canReply: boolean;
  canResolve: boolean;
  issueReason?: string | null;
  reportedLines?: ReportedOrderLineDto[];
}

export interface ThreadListDto {
  items: ThreadSummaryDto[];
  counts: { all: number; unread: number; open: number; resolved: number; active: number };
  page?: number;
  pageSize?: number;
  hasMore?: boolean;
}

export interface ReportedOrderLineDto {
  orderItemId: string;
  productName: string;
  variantName: string;
  sku: string;
  packLabel: string | null;
  quantity: number;
}

export interface UnreadCountsDto {
  orders: number;
  support: number;
}

export interface AttachmentInput {
  path: string;
  name: string;
  contentType: string;
  size: number;
}

export interface SendMessageBody {
  body: string;
  attachment?: AttachmentInput;
}

export interface CreateRequestBody {
  subject: string;
  topic: HelpTopic;
  message: string;
  attachment?: AttachmentInput;
  orderId?: string;
  issueCategory?: SupportIssueCategory;
  issueReason?: string;
  affectedLines?: { orderItemId: string; quantity: number }[];
  clientRequestId?: string;
}

export interface AttachmentUploadDto {
  signedUrl: string;
  token: string;
  path: string;
}
