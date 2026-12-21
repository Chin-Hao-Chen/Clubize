import { boxScore } from '@/lib/scoring/box';
import { recordStats, type GameContext } from '@/lib/scoring/data';
import { defaultPlay, replay, type GameEvent, type LineupInput, type StoredEvent } from '@/lib/scoring/engine';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));

const POS = ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'] as const;
const lineup = (p: string): LineupInput => {
  const order = POS.map((_, i) => `${p}${i + 1}`);
  return { order, bench: [`${p}B`, `${p}R`], def: Object.fromEntries(order.map((id, i) => [id, POS[i]])), pitcher: null };
};
const LU: [LineupInput, LineupInput] = [lineup('a'), lineup('h')];

type Step = GameEvent | string | { err: string | null };
function run(evs: Step[]) {
  const stored: StoredEvent[] = [];
  for (const e of evs) {
    const s = replay(LU, 7, stored);
    let ev: GameEvent;
    if (typeof e === 'string' || 'err' in e) {
      const k = typeof e === 'string' ? e : 'err';
      const d = defaultPlay(s, k as never);
      ev = { t: 'play', k: k as never, batter: d.batter, runners: d.runners };
      if (typeof e !== 'string') ev = { ...ev, fielder: e.err };
    } else ev = e;
    stored.push({ seq: stored.length + 1, ev });
  }
  return replay(LU, 7, stored);
}

test('失誤事件記下守備員，其他打席沒有', () => {
  const s = run([{ err: 'h6' }, 'h1']);
  expect(s.plays[0].fielder).toBe('h6');
  expect(s.plays[1].fielder).toBeNull();
});

test('打者依棒次列出守位、打數、安打、打點、全壘打', () => {
  const s = run(['hr', 'h1', 'k', 'h3']);
  const b = boxScore(s, 0).batters;
  expect(b.map((x) => x.pid)).toEqual(['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8', 'a9']);
  expect(b[0]).toMatchObject({ pos: ['P'], slot: 0, sub: false, ab: 1, h: 1, rbi: 1, hr: 1 });
  expect(b[1]).toMatchObject({ ab: 1, h: 1, rbi: 0 });
  expect(b[2]).toMatchObject({ ab: 1, h: 0 });
  expect(b[3]).toMatchObject({ ab: 1, h: 1, rbi: 1 });
});

test('代打排在原本那一棒下面', () => {
  const s = run(['k', { t: 'sub', kind: 'ph', side: 0, slot: 1, pid: 'aB' }, 'h1']);
  const b = boxScore(s, 0).batters;
  expect(b.map((x) => x.pid).slice(0, 4)).toEqual(['a1', 'a2', 'aB', 'a3']);
  expect(b[2]).toMatchObject({ slot: 1, sub: true, ab: 1, h: 1 });
  expect(b[1]).toMatchObject({ sub: false, ab: 0 });
});

test('失誤算在守備員身上，沒選守備員的不算個人', () => {
  const s = run([{ err: 'h6' }, { err: null }, 'k', 'k', 'k', { err: 'a4' }]);
  expect(s.errors).toEqual([1, 2]);
  expect(boxScore(s, 1).batters.find((x) => x.pid === 'h6')?.e).toBe(1);
  expect(boxScore(s, 1).batters.reduce((n, x) => n + x.e, 0)).toBe(1);
  expect(boxScore(s, 0).batters.find((x) => x.pid === 'a4')?.e).toBe(1);
});

test('投手依上場順序列出局數、三振、保送、失分、責失分', () => {
  const s = run([
    'k', 'h3', { err: 'h5' }, 'ibb', 'hr',
    { t: 'sub', kind: 'pit', side: 1, pid: 'hB' },
    'k', 'k',
  ]);
  const p = boxScore(s, 1).pitchers;
  expect(p.map((x) => x.pid)).toEqual(['h1', 'hB']);
  expect(p[0]).toMatchObject({ o: 1, k: 1, bb: 1, r: 4, er: 3 });
  expect(p[1]).toMatchObject({ o: 2, k: 2, bb: 0, r: 0, er: 0 });
});

test('完成比賽時個人失誤一起存', () => {
  const s = run([{ err: 'h6' }]);
  const players = Object.fromEntries(['a1', 'h6', 'h1'].map((id) => [id, { id, name: id, number: null, positions: [] }]));
  const ctx = { game: { id: 'g', away_team_id: 'A', home_team_id: 'H' }, players } as unknown as GameContext;
  const rows = recordStats(ctx, s);
  expect(rows.find((r) => r.player_id === 'h6')?.fielding).toEqual({ e: 1 });
  expect(rows.find((r) => r.player_id === 'h1')?.fielding).toEqual({});
});

test('指定打擊列在守位裡', () => {
  const dh: LineupInput = { order: ['d1', 'd2'], bench: [], def: { d1: 'C', d2: 'DH' }, pitcher: 'dp' };
  const s = replay([dh, lineup('h')], 7, [{ seq: 1, ev: { t: 'pitch', k: 'ball' } }, { seq: 2, ev: { t: 'pitch', k: 'ball' } }]);
  expect(boxScore(s, 0).batters.find((x) => x.pid === 'd2')?.pos).toEqual(['DH']);
});

test('一個打席記到的出局數不會讓一局超過 3 個出局', () => {
  const s = run(['k', 'k', 'bb', { t: 'play', k: 'go', batter: 0, runners: [{ base: 1, dest: 0 }] }]);
  expect(boxScore(s, 1).pitchers[0].o).toBe(3);
  expect(s.top).toBe(false);
});

test('守位依序列出：先發投手換到二壘就是 P、2B', () => {
  const s = run(['k', { t: 'sub', kind: 'pit', side: 1, pid: 'h4' }, 'k']);
  const b = boxScore(s, 1).batters;
  expect(b.find((x) => x.pid === 'h1')?.pos).toEqual(['P', '2B']);
  expect(b.find((x) => x.pid === 'h4')?.pos).toEqual(['2B', 'P']);
});

test('代打、代跑沒有守位時標成代打、代跑', () => {
  const s = run([{ t: 'sub', kind: 'ph', side: 0, slot: 0, pid: 'aB' }, 'h1', { t: 'sub', kind: 'pr', side: 0, slot: 1, pid: 'aR' }]);
  const b = boxScore(s, 0).batters;
  expect(b.find((x) => x.pid === 'aB')).toMatchObject({ entry: 'ph' });
  expect(b.find((x) => x.pid === 'aR')).toMatchObject({ entry: 'pr' });
  expect(b.find((x) => x.pid === 'a1')).toMatchObject({ entry: null });
});
