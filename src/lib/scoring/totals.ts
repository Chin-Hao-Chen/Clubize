import { emptyBatting, emptyPitching, type Batting, type Pitching } from '@/lib/scoring/stats';

export type StatRow = { stat: string; total: number; year?: number };

// 把 'batting.h' 這類加總還原成打擊與投球成績
export function totalsFrom(rows: StatRow[]): { bat: Batting; pit: Pitching } {
  const bat = emptyBatting() as Record<string, number>;
  const pit = emptyPitching() as Record<string, number>;
  for (const r of rows) {
    const [kind, key] = r.stat.split('.');
    const target = kind === 'batting' ? bat : kind === 'pitching' ? pit : null;
    if (target && key in target) target[key] += Number(r.total);
  }
  return { bat: bat as Batting, pit: pit as Pitching };
}
