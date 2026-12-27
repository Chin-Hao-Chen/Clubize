import type { BattingLine, PitchingLine, Player, SeasonStats } from '@/data/types';
import { battingBoard, BATTING_COLUMNS, pitchingBoard, PITCHING_COLUMNS, sortBoard } from '@/lib/leaderboard';
import { emptyBatting, emptyPitching } from '@/lib/stats';

const p = (id: string, jerseyNumber: string | null = null): Player => ({
  id, teamId: 't', teamIds: ['t'], firstName: id, lastName: '', jerseyNumber, position: null, bats: null, throws: null, userId: null,
});
const bat = (x: Partial<BattingLine>): BattingLine => ({ ...emptyBatting(), g: 1, ...x });
const pit = (x: Partial<PitchingLine>): PitchingLine => ({ ...emptyPitching(), g: 1, ...x });
const year = (season: number, batting: BattingLine | null, pitching: PitchingLine | null = null): SeasonStats => ({ season, batting, pitching });
const batCol = (key: string) => BATTING_COLUMNS.find((c) => c.key === key)!;
const pitCol = (key: string) => PITCHING_COLUMNS.find((c) => c.key === key)!;
const ids = (rows: { player: Player }[]) => rows.map((r) => r.player.id);

const players = [p('low'), p('walker'), p('high'), p('idle')];
const stats = {
  low: [year(2026, bat({ ab: 10, h: 2 })), year(2025, bat({ ab: 10, h: 9 }))],
  walker: [year(2026, bat({ bb: 2 }))],
  high: [year(2026, bat({ ab: 10, h: 4 }))],
  idle: [year(2025, bat({ ab: 4, h: 1 }))],
};

test('lists only players who batted in the chosen year', () => {
  expect(ids(battingBoard(players, stats, 2026))).toEqual(['low', 'walker', 'high']);
});

test('adds up all years for career', () => {
  const low = battingBoard(players, stats, 'career').find((r) => r.player.id === 'low')!;
  expect([low.line.g, low.line.ab, low.line.h]).toEqual([2, 20, 11]);
});

test('a player without stats does not appear', () => {
  expect(battingBoard([p('new')], stats, 'career')).toEqual([]);
});

test('keeps a player without at bats last in both directions', () => {
  const rows = battingBoard(players, stats, 2026);
  expect(ids(sortBoard(rows, batCol('avg'), true))).toEqual(['high', 'low', 'walker']);
  expect(ids(sortBoard(rows, batCol('avg'), false))).toEqual(['low', 'high', 'walker']);
  expect(batCol('avg').format(rows[1].line)).toBe('—');
});

test('ranks pitchers by lowest ERA first, and nobody without an out ahead of them', () => {
  const s = {
    a: [year(2026, null, pit({ outs: 27, er: 4 }))],
    b: [year(2026, null, pit({ outs: 27, er: 1 }))],
    c: [year(2026, null, pit({ outs: 0, er: 3 }))],
  };
  const col = pitCol('era');
  expect(col.desc).toBe(false);
  expect(ids(sortBoard(pitchingBoard([p('c'), p('a'), p('b')], s, 2026), col, col.desc))).toEqual(['b', 'a', 'c']);
});

test('ties go by jersey number', () => {
  const s = { x: [year(2026, bat({ h: 1, ab: 2 }))], y: [year(2026, bat({ h: 1, ab: 2 }))] };
  expect(ids(sortBoard(battingBoard([p('x', '10'), p('y', '9')], s, 2026), batCol('h'), true))).toEqual(['y', 'x']);
});

test('shows the agreed columns', () => {
  expect(BATTING_COLUMNS.map((c) => c.key)).toEqual(['g', 'h', 'hr', 'rbi', 'avg', 'obp']);
  expect(PITCHING_COLUMNS.map((c) => c.key)).toEqual(['g', 'ip', 'wl', 'k', 'era', 'whip']);
});
