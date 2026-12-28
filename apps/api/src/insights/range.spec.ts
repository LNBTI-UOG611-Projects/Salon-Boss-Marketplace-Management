import { bucketOf, buckets, change, defaultStep, periodRange } from './range';

// 28 Dec 2026, 01:00 in Sri Lanka (still 27 Dec in UTC)
const now = new Date('2026-12-27T19:30:00Z');

describe('periodRange', () => {
  it('uses the Sri Lanka day, not the UTC day', () => {
    const r = periodRange('TODAY', undefined, undefined, now);
    expect(r.from).toBe('2026-12-27T18:30:00.000Z');
    expect(r.to).toBe('2026-12-28T18:30:00.000Z');
    expect(r.days).toBe(1);
  });

  it('gives a previous window of the same length', () => {
    const r = periodRange('LAST_7', undefined, undefined, now);
    expect(r.days).toBe(7);
    expect(r.previousTo).toBe(r.from);
    expect(r.previousFrom).toBe('2026-12-14T18:30:00.000Z');
  });

  it('goes back to December for last month in January', () => {
    const r = periodRange('LAST_MONTH', undefined, undefined, new Date('2027-01-10T06:00:00Z'));
    expect(r.from).toBe('2026-11-30T18:30:00.000Z');
    expect(r.to).toBe('2026-12-31T18:30:00.000Z');
  });

  it('includes the end date of a custom period and rejects bad ones', () => {
    expect(periodRange('CUSTOM', '2026-11-01', '2026-11-30', now).days).toBe(30);
    expect(() => periodRange('CUSTOM', '2026-11-30', '2026-11-01', now)).toThrow('before the end date');
    expect(() => periodRange('CUSTOM', undefined, '2026-11-01', now)).toThrow('Choose a start and an end date');
    expect(() => periodRange('CUSTOM', '2024-01-01', '2026-11-01', now)).toThrow('at most 400 days');
  });
});

describe('series helpers', () => {
  it('puts a date in the week that starts on Monday', () => {
    expect(bucketOf('2026-12-27', 'WEEK')).toBe('2026-12-21');
    expect(bucketOf('2026-12-28', 'WEEK')).toBe('2026-12-28');
  });

  it('fills every bucket and picks a sensible step', () => {
    expect(buckets(periodRange('LAST_7', undefined, undefined, now), 'DAY')).toHaveLength(7);
    expect([defaultStep(30), defaultStep(90), defaultStep(365)]).toEqual(['DAY', 'WEEK', 'MONTH']);
  });

  it('has no percentage change from zero', () => {
    expect(change(150, 100)).toBe(50);
    expect(change(10, 0)).toBeNull();
  });
});
