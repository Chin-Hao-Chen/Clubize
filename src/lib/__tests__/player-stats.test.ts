import { toSeasonStats } from '@/lib/player-stats';

test('依年份整理打擊與投球，名稱轉成球員頁用的欄位', () => {
  const s = toSeasonStats([
    { year: 2027, stat: 'batting.g', total: 3 },
    { year: 2027, stat: 'batting.ab', total: 10 },
    { year: 2027, stat: 'batting.h', total: 4 },
    { year: 2027, stat: 'batting.b2', total: 1 },
    { year: 2027, stat: 'batting.k', total: 2 },
    { year: 2027, stat: 'pitching.g', total: 1 },
    { year: 2027, stat: 'pitching.o', total: 9 },
    { year: 2027, stat: 'pitching.k', total: 5 },
    { year: 2026, stat: 'batting.g', total: 1 },
    { year: 2026, stat: 'batting.hr', total: 1 },
    { year: 2026, stat: 'fielding.e', total: 2 },
  ]);
  expect(s.map((x) => x.season)).toEqual([2027, 2026]);
  expect(s[0].batting).toMatchObject({ g: 3, ab: 10, h: 4, doubles: 1, so: 2 });
  expect(s[0].pitching).toMatchObject({ g: 1, outs: 9, so: 5 });
  expect(s[1].batting).toMatchObject({ g: 1, hr: 1 });
  expect(s[1].pitching).toBeNull();
});
