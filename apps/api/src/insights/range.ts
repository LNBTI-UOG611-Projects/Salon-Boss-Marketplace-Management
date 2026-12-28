import { BadRequestException } from '@nestjs/common';
import type { Change, Period, PeriodRangeDto, SeriesStep } from '@bossone/shared';
import { colomboDayStart, colomboToday, DAY } from '../common/actor';

/** Longest custom window (keeps the reports quick). */
const MAX_DAYS = 400;

const shift = (date: string, days: number) => new Date(colomboDayStart(date).getTime() + days * DAY + 6 * 3_600_000).toISOString().slice(0, 10);
const validDate = (d?: string) => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(colomboDayStart(d).getTime());

/**
 * Turns a reporting period into exact start/end instants in Sri Lanka time, plus the window of the
 * same length just before it (for "vs previous period").
 */
export function periodRange(period: Period = 'LAST_30', from?: string, to?: string, now = new Date()): PeriodRangeDto {
  const today = colomboToday(now);
  const [y, m] = today.split('-').map(Number);
  const monthStart = (yy: number, mm: number) => `${yy}-${String(mm).padStart(2, '0')}-01`;
  let start: string;
  let endExclusive: string;
  switch (period) {
    case 'TODAY':
      start = today;
      endExclusive = shift(today, 1);
      break;
    case 'LAST_7':
      start = shift(today, -6);
      endExclusive = shift(today, 1);
      break;
    case 'LAST_90':
      start = shift(today, -89);
      endExclusive = shift(today, 1);
      break;
    case 'THIS_MONTH':
      start = monthStart(y, m);
      endExclusive = shift(today, 1);
      break;
    case 'LAST_MONTH': {
      const py = m === 1 ? y - 1 : y;
      const pm = m === 1 ? 12 : m - 1;
      start = monthStart(py, pm);
      endExclusive = monthStart(y, m);
      break;
    }
    case 'THIS_YEAR':
      start = `${y}-01-01`;
      endExclusive = shift(today, 1);
      break;
    case 'CUSTOM':
      if (!validDate(from) || !validDate(to)) throw new BadRequestException('Choose a start and an end date');
      if (from! > to!) throw new BadRequestException('The start date must be before the end date');
      start = from!;
      endExclusive = shift(to!, 1);
      break;
    default:
      start = shift(today, -29);
      endExclusive = shift(today, 1);
  }
  const fromAt = colomboDayStart(start);
  const toAt = colomboDayStart(endExclusive);
  const days = Math.max(1, Math.round((toAt.getTime() - fromAt.getTime()) / DAY));
  if (days > MAX_DAYS) throw new BadRequestException(`Choose a period of at most ${MAX_DAYS} days`);
  const previousFrom = new Date(fromAt.getTime() - days * DAY);
  return { period, from: fromAt.toISOString(), to: toAt.toISOString(), previousFrom: previousFrom.toISOString(), previousTo: fromAt.toISOString(), days };
}

/** Percentage change, one decimal. Null when the previous value is zero (no fair comparison). */
export function change(current: number, previous: number): Change {
  if (!previous) return null;
  return Math.round(((current - previous) / Math.abs(previous)) * 1000) / 10;
}

/** Sensible default step for a window length. */
export function defaultStep(days: number): SeriesStep {
  if (days <= 45) return 'DAY';
  if (days <= 200) return 'WEEK';
  return 'MONTH';
}

/** Bucket keys (YYYY-MM-DD, Sri Lanka time) covering a range, for filling empty days with zero. */
export function buckets(range: PeriodRangeDto, step: SeriesStep): string[] {
  const keys: string[] = [];
  const start = new Date(new Date(range.from).getTime() + 330 * 60_000).toISOString().slice(0, 10);
  const end = new Date(new Date(range.to).getTime() + 330 * 60_000).toISOString().slice(0, 10);
  let cursor = bucketOf(start, step);
  while (cursor < end && keys.length < 500) {
    keys.push(cursor);
    if (step === 'DAY') cursor = shift(cursor, 1);
    else if (step === 'WEEK') cursor = shift(cursor, 7);
    else {
      const [yy, mm] = cursor.split('-').map(Number);
      cursor = mm === 12 ? `${yy + 1}-01-01` : `${yy}-${String(mm + 1).padStart(2, '0')}-01`;
    }
  }
  return keys;
}

/** The bucket a Sri Lanka date (YYYY-MM-DD) belongs to: the day, the Monday of its week, or the 1st of its month. */
export function bucketOf(date: string, step: SeriesStep): string {
  if (step === 'DAY') return date;
  if (step === 'MONTH') return `${date.slice(0, 7)}-01`;
  const day = new Date(`${date}T12:00:00Z`).getUTCDay(); // 0 = Sunday
  return shift(date, -((day + 6) % 7));
}

/** Postgres date_trunc unit for a step. */
export const truncUnit = (step: SeriesStep) => (step === 'DAY' ? 'day' : step === 'WEEK' ? 'week' : 'month');
