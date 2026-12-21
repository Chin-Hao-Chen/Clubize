import { CLUB_TIME_ZONE, addDays, formatFullDate, formatWeekday, formatDateInput, parseDateInput, upcomingRange, clubDateKey, clubWallTimeToIso, currentSeason, formatRelative, formatTime } from '@/lib/dates';

describe('club time zone', () => {
  it("follows the phone's time zone (these tests run in Taipei)", () => {
    expect(CLUB_TIME_ZONE).toBe('Asia/Taipei');
    const spy = jest.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({ timeZone: 'Europe/Zurich' } as Intl.ResolvedDateTimeFormatOptions);
    try {
      jest.isolateModules(() => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports -- 要在換掉時區後重新載入模組
        expect(require('@/lib/dates').CLUB_TIME_ZONE).toBe('Europe/Zurich');
      });
    } finally {
      spy.mockRestore();
    }
  });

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

describe('weekday names', () => {
  it('writes 週 in Traditional Chinese, in lists as on the event page', () => {
    expect(formatWeekday('2026-12-23T02:00:00Z', 'zh-Hant')).toBe('週三');
  });
  it('fixes the simplified 周 that the iPhone engine (Hermes) returns for zh-TW', () => {
    // format 是 getter：讓它回傳一個總是給「周三」的函式
    const proto = Intl.DateTimeFormat.prototype as unknown as { format: string };
    const spy = jest.spyOn(proto, 'format', 'get').mockReturnValue((() => '周三') as unknown as string);
    try {
      expect(formatWeekday('2026-12-23T02:00:00Z', 'zh-Hant')).toBe('週三');
    } finally {
      spy.mockRestore();
    }
  });
});

describe('full dates', () => {
  it('uses 週 on the event page too, matching the lists', () => {
    expect(formatFullDate('2026-12-22T10:00:00Z', 'zh-Hant')).toBe('2026年12月22日 週二');
  });
});
