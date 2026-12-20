import { currentBatter, defaultPlay, replay, type GameEvent, type LineupInput, type StoredEvent } from '@/lib/scoring/engine';
import { aggregate, decisions, ip } from '@/lib/scoring/stats';

const POS = ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'] as const;
const lineup = (p: string): LineupInput => {
  const order = POS.map((_, i) => `${p}${i + 1}`);
  return { order, bench: [`${p}B`], def: Object.fromEntries(order.map((id, i) => [id, POS[i]])), pitcher: null };
};
const LU: [LineupInput, LineupInput] = [lineup('a'), lineup('h')];

// 依引擎預設的跑者推進產生打席事件
function run(evs: (GameEvent | string)[], innings = 7) {
  const stored: StoredEvent[] = [];
  for (const e of evs) {
    const s = replay(LU, innings, stored);
    let ev: GameEvent;
    if (typeof e === 'string') {
      const d = defaultPlay(s, e as never);
      ev = { t: 'play', k: e as never, batter: d.batter, runners: d.runners };
    } else ev = e;
    stored.push({ seq: stored.length + 1, ev });
  }
  return replay(LU, innings, stored);
}
const outs3 = ['k', 'k', 'k'];

test('保送擠壘得分', () => {
  const s = run(['bb', 'bb', 'bb', 'bb']);
  expect(s.score).toEqual([1, 0]);
  expect(s.bases.every((b) => b !== null)).toBe(true);
});

test('滿壘全壘打 4 分、清壘', () => {
  const s = run(['bb', 'bb', 'bb', 'hr']);
  expect(s.score).toEqual([4, 0]);
  expect(s.bases).toEqual([null, null, null]);
  expect(s.hits).toEqual([1, 0]);
});

test('三出局換局，打序接續', () => {
  const s = run([...outs3]);
  expect(s.top).toBe(false);
  expect(s.inning).toBe(1);
  expect(s.outs).toBe(0);
  expect(run([...outs3, ...outs3]).idx[0]).toBe(3);
  expect(currentBatter(run([...outs3, ...outs3]))).toBe('a4');
});

test('三好球三振', () => {
  const p: GameEvent = { t: 'pitch', k: 'strike' };
  const s = run([p, p, p]);
  expect(s.outs).toBe(1);
  expect(s.strikes).toBe(0);
});

test('最後一局上半結束時主隊領先，比賽結束', () => {
  // 1 局制：客隊 0 分，主隊先在下半得分不會發生；改成主隊 1 局下得分後再見結束
  const s = run([...outs3, 'hr'], 1);
  expect(s.score).toEqual([0, 1]);
  expect(s.over).toBe(true);
});

test('最後一局上半主隊已領先，不打下半', () => {
  const s = run([...outs3, 'hr', ...['k', 'k', 'k'], 'k', 'k', 'k'], 2);
  // 1 局下主隊 1 分，2 局上客隊三上三下，主隊領先 → 結束
  expect(s.over).toBe(true);
  expect(s.inning).toBe(2);
});

test('勝敗投與局數格式', () => {
  const s = run([...outs3, 'hr'], 1);
  expect(decisions(s)).toEqual({ w: 'h1', l: 'a1' });
  expect(ip(7)).toBe('2.1');
});

test('個人成績加總', () => {
  const s = run(['h1', 'k', 'hr'], 7);
  const m = aggregate([{ id: 'g', teams: ['A', 'H'], state: s, final: true }]);
  expect(m.get('a1')?.bat.h).toBe(1);
  expect(m.get('a3')?.bat.hr).toBe(1);
  expect(m.get('a3')?.bat.rbi).toBe(2);
  expect(m.get('h1')?.pit.k).toBe(1);
});
