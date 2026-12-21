import type { SeasonStats } from '@/data/types';
import { totalsFrom, type StatRow } from '@/lib/scoring/totals';

// player_season_stats 的加總列 → 球員頁的每季成績（新的年份在前；沒出賽的那一類是 null）
export function toSeasonStats(rows: StatRow[]): SeasonStats[] {
  const years = [...new Set(rows.map((r) => r.year).filter((y): y is number => typeof y === 'number'))].sort((a, b) => b - a);
  return years.map((season) => {
    const { bat, pit } = totalsFrom(rows.filter((r) => r.year === season));
    return {
      season,
      batting: bat.g
        ? { g: bat.g, ab: bat.ab, r: bat.r, h: bat.h, doubles: bat.b2, triples: bat.b3, hr: bat.hr, rbi: bat.rbi, bb: bat.bb, hbp: bat.hbp, sf: bat.sf, so: bat.k, sb: bat.sb }
        : null,
      pitching: pit.g ? { g: pit.g, outs: pit.o, h: pit.h, r: pit.r, er: pit.er, bb: pit.bb, so: pit.k, w: pit.w, l: pit.l, sv: pit.sv } : null,
    };
  });
}
