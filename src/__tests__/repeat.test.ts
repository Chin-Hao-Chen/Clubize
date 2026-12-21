import { weeklyDateKeys } from '@/lib/repeat';

describe('weeklyDateKeys', () => {
  it('is just the first date without an end date', () => {
    expect(weeklyDateKeys('2026-12-23', null)).toEqual(['2026-12-23']);
  });
  it('repeats every 7 days up to and including the end date, across months and years', () => {
    expect(weeklyDateKeys('2026-12-23', '2027-01-06')).toEqual(['2026-12-23', '2026-12-30', '2027-01-06']);
    expect(weeklyDateKeys('2026-12-23', '2027-01-05')).toEqual(['2026-12-23', '2026-12-30']);
  });
  it('stops at 52 events', () => {
    const keys = weeklyDateKeys('2026-01-01', '2030-01-01');
    expect(keys).toHaveLength(52);
    expect(keys[51]).toBe('2026-12-24');
  });
  it('ignores an end date before the first date', () => {
    expect(weeklyDateKeys('2026-12-23', '2026-12-01')).toEqual(['2026-12-23']);
  });
});
