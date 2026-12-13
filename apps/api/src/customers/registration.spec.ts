import { isAppLanguage, isValidBirthday, normalizeUsername } from '@bossone/shared';

describe('usernames', () => {
  it('accepts 3-30 letters, numbers and underscores and stores them lower-case', () => {
    expect(normalizeUsername(' Glow_Studio1 ')).toBe('glow_studio1');
    expect(normalizeUsername('abc')).toBe('abc');
  });

  it('rejects short, long and punctuated names', () => {
    expect(normalizeUsername('ab')).toBeNull();
    expect(normalizeUsername('a'.repeat(31))).toBeNull();
    expect(normalizeUsername('glow.studio')).toBeNull();
    expect(normalizeUsername('glow studio')).toBeNull();
  });
});

describe('birthdays (day and month only)', () => {
  it('accepts real dates, including 29 February', () => {
    expect(isValidBirthday(31, 1)).toBe(true);
    expect(isValidBirthday(29, 2)).toBe(true);
  });

  it('rejects impossible dates', () => {
    expect(isValidBirthday(30, 2)).toBe(false);
    expect(isValidBirthday(31, 4)).toBe(false);
    expect(isValidBirthday(0, 5)).toBe(false);
    expect(isValidBirthday(10, 13)).toBe(false);
    expect(isValidBirthday(1.5, 3)).toBe(false);
  });
});

describe('preferred language', () => {
  it('only allows English and Sinhala', () => {
    expect(isAppLanguage('en')).toBe(true);
    expect(isAppLanguage('si')).toBe(true);
    expect(isAppLanguage('ta')).toBe(false);
    expect(isAppLanguage('EN')).toBe(false);
    expect(isAppLanguage(null)).toBe(false);
  });
});
