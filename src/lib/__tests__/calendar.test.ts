import { attendanceRate, dayKey, monthGrid } from '@/lib/calendar';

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
