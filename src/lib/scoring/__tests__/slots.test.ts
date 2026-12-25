import { boxScore } from '@/lib/scoring/box';
import { recordStats, slotPlayers, type GameContext } from '@/lib/scoring/data';
import { pitcherOf, replay, type GameEvent, type LineupInput, type StoredEvent } from '@/lib/scoring/engine';
import { fieldErrors, hasSlotPitchers, isSlot, slotFielderId, slotLineup, slotPitcherIds } from '@/lib/scoring/slots';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));

const POS = ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'] as const;
const our: LineupInput = { order: POS.map((_, i) => `a${i + 1}`), bench: [], def: Object.fromEntries(POS.map((p, i) => [`a${i + 1}`, p])), pitcher: null };
const LU: [LineupInput, LineupInput] = [our, slotLineup(1, 9)];
const [P1, P2, P3, P4] = slotPitcherIds(1);
const run = (evs: GameEvent[], lu = LU) => replay(lu, 7, evs.map((ev, i): StoredEvent => ({ seq: i + 1, ev })));
const ball: GameEvent = { t: 'pitch', k: 'ball' };
const out: GameEvent = { t: 'play', k: 'go', batter: 0, runners: [] };
const to = (pid: string): GameEvent => ({ t: 'sub', kind: 'pit', side: 1, pid });
const err = (fielder: string | null): GameEvent => ({ t: 'play', k: 'err', batter: 1, runners: [], fielder });

test('對手有四位投手，由投手 1 先發，不在打序裡', () => {
  expect(new Set([P1, P2, P3, P4]).size).toBe(4);
  const s = run([]);
  expect(pitcherOf(s, 1)).toBe(P1);
  expect(s.teams[1].lu.slice(0, s.teams[1].n)).toHaveLength(9);
  expect(s.teams[1].lu).not.toContain(P1);
});

test('可以直接換到任一位，換回時用球數與成績接著累計', () => {
  const s = run([ball, ball, to(P3), ball, out, to(P1), ball, out]);
  expect(pitcherOf(s, 1)).toBe(P1);
  expect(s.pc).toMatchObject({ [P1]: 4, [P3]: 2 });
  expect(boxScore(s, 1).pitchers).toMatchObject([{ pid: P3, o: 1 }, { pid: P1, o: 1 }]);
});

test('對手失誤依守位計次，沒選守位的不算', () => {
  const s = run([err(slotFielderId(1, 'SS')), out, err(slotFielderId(1, 'SS')), err(slotFielderId(1, '1B')), err(null)]);
  expect(s.errors).toEqual([0, 4]);
  expect(fieldErrors(s, 1)).toEqual([{ pos: '1B', n: 1 }, { pos: 'SS', n: 2 }]);
  expect(fieldErrors(s, 0)).toEqual([]);
});

test('臨時投手、打者和失誤守位都不存成個人成績', () => {
  const s = run([err(slotFielderId(1, 'SS')), out, out, out, to(P2), out]);
  const names = { batter: (n: number) => `B${n}`, pitcher: (n: number) => `P${n}` };
  const list = [...our.order.map((id) => ({ id, name: id, number: null, positions: [] })), ...slotPlayers(1, 9, names)];
  const ctx = { game: { id: 'g', away_team_id: 'A', home_team_id: 'H' }, players: Object.fromEntries(list.map((p) => [p.id, p])) } as unknown as GameContext;
  expect(ctx.players[P4].name).toBe('P4');
  const ids = recordStats(ctx, s).map((r) => r.player_id);
  expect(ids).toContain('a1');
  expect(ids.filter((id) => !our.order.includes(id))).toEqual([]);
  expect([P1, slotFielderId(1, 'SS')].every(isSlot)).toBe(true);
});

test('改版前存下的設定（守位填在棒次上）重播結果不變', () => {
  const order = POS.map((_, i) => `slot:1:${i + 1}`);
  const old: LineupInput = { order, bench: [], def: Object.fromEntries(order.map((id, i) => [id, POS[i]])), pitcher: null };
  expect(hasSlotPitchers(old)).toBe(false);
  expect(hasSlotPitchers(LU[1])).toBe(true);
  expect(hasSlotPitchers(our)).toBe(false);
  const s = run([ball, out, to('slot:1:2'), out], [our, old]);
  expect(pitcherOf(s, 1)).toBe('slot:1:2');
  expect(s.pc).toEqual({ 'slot:1:1': 2, 'slot:1:2': 1 });
  expect(s.teams[1].def).toMatchObject({ 'slot:1:1': 'C', 'slot:1:2': 'P' });
});
