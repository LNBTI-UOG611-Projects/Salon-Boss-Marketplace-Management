import type { AuthUser } from '../auth/auth-user';

/** Who did something, for audit rows and timelines. */
export function actorOf(user: AuthUser): { actorId: string; actorRoles: string[] } {
  return { actorId: user.id, actorRoles: [...user.roles] };
}

/** Display name of a user record (never the email of a customer in staff lists unless asked). */
export function personName(u: { fullName?: string | null; email?: string | null } | null | undefined): string | null {
  if (!u) return null;
  return u.fullName?.trim() || u.email || null;
}

/** Trims text from a form; empty becomes null. */
export function clean(text: string | null | undefined): string | null {
  const t = text?.trim();
  return t ? t : null;
}

/** Start of the day (00:00, Sri Lanka time) for a YYYY-MM-DD business date, as a UTC Date. */
export function colomboDayStart(date: string): Date {
  return new Date(`${date}T00:00:00+05:30`);
}

/** Today's business date in Sri Lanka (YYYY-MM-DD). */
export function colomboToday(now = new Date()): string {
  return new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);
}

export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
