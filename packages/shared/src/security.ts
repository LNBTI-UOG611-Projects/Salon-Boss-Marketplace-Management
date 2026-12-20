/**
 * Account security & privacy (H21, H22). Same password rule as registration and reset.
 */
export function passwordProblem(password: string): string | null {
  if (password.length < 8 || !/[0-9]/.test(password) || !/[A-Za-z]/.test(password)) return 'Use at least 8 characters with letters and numbers.';
  if (password.length > 200) return 'Use at most 200 characters.';
  return null;
}

/** Things that must be finished before an account can be deleted. */
export interface DeletionBlockersDto {
  canDelete: boolean;
  /** Orders that are not delivered or cancelled yet. */
  openOrders: { id: string; number: string; status: string }[];
  /** Cash on delivery still owed on delivered orders. */
  unpaidOrders: { id: string; number: string; due: string }[];
  /** Waiting cancellation requests. */
  pendingCancellations: number;
}

/** What is kept and what is removed when an account is deleted (shown before confirming). */
export const DELETION_KEEPS = ['orders', 'invoices', 'payments', 'credit_notes', 'delivery_reports'] as const;
export const DELETION_REMOVES = ['profile', 'contacts', 'salons', 'addresses', 'documents', 'chat_files', 'wishlist', 'preferences', 'notifications', 'sessions'] as const;
