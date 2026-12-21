import { addDays, formatDateInput, parseDateInput, upcomingRange, clubDateKey, clubWallTimeToIso, currentSeason, formatRelative, formatTime } from '@/lib/dates';

describe('club time zone', () => {
  it('converts Taipei wall time to UTC (UTC+8, no daylight saving)', () => {
    expect(clubWallTimeToIso('2026-12-20', '08:00')).toBe('2026-12-20T00:00:00.000Z');
    expect(clubWallTimeToIso('2026-07-04', '08:00')).toBe('2026-07-04T00:00:00.000Z');
  });

  it('formats times in club time whatever the device zone', () => {
    expect(formatTime('2026-12-20T00:00:00.000Z', 'de')).toBe('08:00');
    expect(formatTime('2026-12-20T00:00:00.000Z', 'zh-Hant')).toBe('08:00');
  });

  it('uses the Taipei calendar day', () => {
    expect(clubDateKey(new Date('2026-12-12T16:30:00Z'))).toBe('2026-12-13');
    expect(clubDateKey(new Date('2026-12-12T15:30:00Z'))).toBe('2026-12-12');
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
  });

  it('counts January and February as the previous season', () => {
    expect(currentSeason(new Date('2027-02-10T12:00:00Z'))).toBe(2026);
    expect(currentSeason(new Date('2027-03-01T12:00:00Z'))).toBe(2027);
  });
});

describe('relative times', () => {
  const now = new Date('2026-12-13T12:00:00Z');
  it('uses Intl.RelativeTimeFormat when available', () => {
    expect(formatRelative('2026-12-13T11:25:00Z', 'en', now)).toBe('35 minutes ago');
  });
  it('falls back when the engine has no RelativeTimeFormat (Hermes on iOS)', () => {
    const original = Intl.RelativeTimeFormat;
    Object.defineProperty(Intl, 'RelativeTimeFormat', { value: undefined, configurable: true, writable: true });
    try {
      expect(formatRelative('2026-12-13T11:25:00Z', 'en', now)).toBe('35 min ago');
      expect(formatRelative('2026-12-12T12:00:00Z', 'zh-Hant', now)).toBe('昨天');
      expect(formatRelative('2026-12-13T11:59:30Z', 'de', now)).toBe('gerade eben');
    } finally {
      Object.defineProperty(Intl, 'RelativeTimeFormat', { value: original, configurable: true, writable: true });
    }
  });
});

describe('upcomingRange', () => {
  it('runs from the start of the current hour to midnight Taipei time N days later', () => {
    expect(upcomingRange(new Date('2026-12-21T10:42:13Z'), 60)).toEqual({
      from: '2026-12-21T10:00:00.000Z',
      to: '2027-02-18T16:00:00.000Z',
    });
  });
});

describe('date input', () => {
  it('reads Taiwanese year-first dates and the older day-first form', () => {
    expect(parseDateInput('2026/12/23')).toBe('2026-12-23');
    expect(parseDateInput('2026-1-5')).toBe('2026-01-05');
    expect(parseDateInput('23.12.2026')).toBe('2026-12-23');
    expect(parseDateInput('2026/2/30')).toBeNull();
    expect(parseDateInput('明天')).toBeNull();
  });
  it('writes dates year-first', () => {
    expect(formatDateInput('2026-12-23')).toBe('2026/12/23');
  });
});
