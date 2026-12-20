import { totalsFrom } from '@/lib/scoring/totals';

test('把資料庫加總還原成打擊與投球成績', () => {
  const x = totalsFrom([
    { stat: 'batting.h', total: 3 },
    { stat: 'batting.h', total: 2 },
    { stat: 'batting.ab', total: 10 },
    { stat: 'pitching.o', total: 9 },
    { stat: 'fielding.e', total: 1 },
    { stat: 'batting.unknown', total: 5 },
  ]);
  expect(x.bat.h).toBe(5);
  expect(x.bat.ab).toBe(10);
  expect(x.pit.o).toBe(9);
  expect('unknown' in x.bat).toBe(false);
});
