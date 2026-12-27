import type { BattingLine, PitchingLine, Player, SeasonStats } from '@/data/types';
import { battingAverage, careerTotals, era, formatFixed, formatRate, inningsPitched, onBasePct, whip } from '@/lib/stats';

/** 「紀錄」分頁的排行：一列一位球員。 */
export type BoardRow<L> = { player: Player; line: L };
export type StatsByPlayer = Record<string, SeasonStats[]>;
export type Period = number | 'career';

export type Column<L> = {
  key: string;
  /** 翻譯鍵。 */
  label: string;
  /** 排序用的數字；算不出來（沒有打數、沒有局數）是 null。 */
  value: (l: L) => number | null;
  format: (l: L) => string;
  /** 第一次點這一欄時由大到小排（防禦率這類越小越好的是 false）。 */
  desc: boolean;
};

const count = <L,>(key: string, label: string, value: (l: L) => number): Column<L> => ({ key, label, value, format: (l) => String(value(l)), desc: true });

export const BATTING_COLUMNS: Column<BattingLine>[] = [
  count('g', 'stats.g', (b) => b.g),
  count('h', 'stats.h', (b) => b.h),
  count('hr', 'stats.hr', (b) => b.hr),
  count('rbi', 'stats.rbi', (b) => b.rbi),
  { key: 'avg', label: 'stats.avg', value: battingAverage, format: (b) => formatRate(battingAverage(b)), desc: true },
  { key: 'obp', label: 'stats.obp', value: onBasePct, format: (b) => formatRate(onBasePct(b)), desc: true },
];

export const PITCHING_COLUMNS: Column<PitchingLine>[] = [
  count('g', 'stats.g', (p) => p.g),
  { key: 'ip', label: 'stats.ip', value: (p) => p.outs, format: (p) => inningsPitched(p.outs), desc: true },
  { key: 'wl', label: 'stats.wl', value: (p) => p.w, format: (p) => `${p.w}–${p.l}`, desc: true },
  count('k', 'stats.k', (p) => p.so),
  { key: 'era', label: 'stats.era', value: (p) => era(p), format: (p) => formatFixed(era(p)), desc: false },
  { key: 'whip', label: 'stats.whip', value: whip, format: (p) => formatFixed(whip(p)), desc: false },
];

const totals = (seasons: SeasonStats[] | undefined, period: Period) =>
  careerTotals((seasons ?? []).filter((s) => period === 'career' || s.season === period));

const board = <L,>(players: Player[], line: (p: Player) => L | null): BoardRow<L>[] =>
  players.flatMap((player) => {
    const l = line(player);
    return l ? [{ player, line: l }] : [];
  });

export const battingBoard = (players: Player[], stats: StatsByPlayer, period: Period) => board(players, (p) => totals(stats[p.id], period).batting);
export const pitchingBoard = (players: Player[], stats: StatsByPlayer, period: Period) => board(players, (p) => totals(stats[p.id], period).pitching);

const jersey = (p: Player) => (p.jerseyNumber === null ? Number.MAX_SAFE_INTEGER : Number(p.jerseyNumber));

/** 算不出數字的不論方向都排最後；同分依背號。 */
export function sortBoard<L>(rows: BoardRow<L>[], column: Column<L>, desc: boolean): BoardRow<L>[] {
  return [...rows].sort((a, b) => {
    const x = column.value(a.line);
    const y = column.value(b.line);
    if (x === y) return jersey(a.player) - jersey(b.player);
    if (x === null) return 1;
    if (y === null) return -1;
    return desc ? y - x : x - y;
  });
}
