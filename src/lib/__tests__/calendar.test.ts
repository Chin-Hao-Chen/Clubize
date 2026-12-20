import { attendanceRate, dayKey, monthGrid, weeklyDates } from '@/lib/calendar';

describe('weeklyDates', () => {
  it('repeats weekly across month and year, keeping the local time', () => {
    const first = new Date(2026, 11, 28, 18, 30);
    const out = weeklyDates(first, new Date(2027, 0, 20));
    expect(out.map(dayKey)).toEqual(['2026-12-28', '2027-01-04', '2027-01-11', '2027-01-18']);
    expect(out.every((d) => d.getHours() === 18 && d.getMinutes() === 30)).toBe(true);
  });
  it('keeps the same clock time across a daylight saving change', () => {
    const out = weeklyDates(new Date(2027, 2, 20, 19, 0), new Date(2027, 3, 10));
    expect(out.every((d) => d.getHours() === 19)).toBe(true);
  });
  it('returns only the first date when until is missing or earlier', () => {
    const first = new Date(2027, 0, 5, 10, 0);
    expect(weeklyDates(first, null)).toEqual([first]);
    expect(weeklyDates(first, new Date(2027, 0, 1))).toEqual([first]);
  });
  it('includes the until day itself', () => {
    expect(weeklyDates(new Date(2027, 0, 5, 20, 0), new Date(2027, 0, 12)).length).toBe(2);
  });
  it('stops at the maximum', () => {
    expect(weeklyDates(new Date(2027, 0, 1, 10, 0), new Date(2030, 0, 1)).length).toBe(52);
  });
});

describe('monthGrid', () => {
  it('starts weeks on Monday and pads with null', () => {
    const grid = monthGrid(2027, 1); // 2027 年 2 月，1 日是星期一
    expect(grid[0][0] && dayKey(grid[0][0])).toBe('2027-02-01');
    expect(grid.flat().filter(Boolean).length).toBe(28);
    expect(grid.every((w) => w.length === 7)).toBe(true);
  });
  it('pads before the first day', () => {
    const grid = monthGrid(2026, 11); // 2026/12/1 是星期二
    expect(grid[0][0]).toBeNull();
    expect(grid[0][1] && dayKey(grid[0][1])).toBe('2026-12-01');
  });
});

describe('attendanceRate', () => {
  it('rounds to a whole percent and handles no data', () => {
    expect(attendanceRate(0, 0)).toBeNull();
    expect(attendanceRate(3, 2)).toBe(67);
    expect(attendanceRate(4, 4)).toBe(100);
  });
});
