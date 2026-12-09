import { RateLimitStore } from './rate-limit';

describe('RateLimitStore', () => {
  it('allows up to the limit in the window, then asks to wait', () => {
    const store = new RateLimitStore();
    const rule = { limit: 3, windowMs: 10_000 };
    expect(store.hit('a', rule, 1000)).toBe(0);
    expect(store.hit('a', rule, 2000)).toBe(0);
    expect(store.hit('a', rule, 3000)).toBe(0);
    expect(store.hit('a', rule, 4000)).toBe(7);
    expect(store.hit('b', rule, 4000)).toBe(0);
    // The oldest hit leaves the window.
    expect(store.hit('a', rule, 11_001)).toBe(0);
  });
});
