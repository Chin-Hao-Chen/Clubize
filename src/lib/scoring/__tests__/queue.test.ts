import { applyOps, dropPendingInsert, type Op } from '@/lib/scoring/queue';

const ev = { t: 'pitch', k: 'ball' } as const;
const ins = (seq: number): Op => ({ op: 'ins', seq, ev, inning: 1, half: 'top' });

test('ins 加在後面並照序號排', () => {
  expect(applyOps([{ seq: 1, ev }], [ins(3), ins(2)]).map((e) => e.seq)).toEqual([1, 2, 3]);
});

test('ins 序號已存在時不重複', () => {
  expect(applyOps([{ seq: 1, ev }], [ins(1)])).toHaveLength(1);
});

test('del 拿掉該序號', () => {
  expect(applyOps([{ seq: 1, ev }, { seq: 2, ev }], [{ op: 'del', seq: 2 }]).map((e) => e.seq)).toEqual([1]);
});

test('上一步：還沒送出的 ins 直接從佇列拿掉', () => {
  expect(dropPendingInsert([ins(2), ins(3)], 3, false)).toEqual([ins(2)]);
});

test('上一步：已送出的事件排一筆 del', () => {
  expect(dropPendingInsert([], 3, false)).toEqual([{ op: 'del', seq: 3 }]);
});

test('上一步：第一筆正在上傳時改排 del', () => {
  expect(dropPendingInsert([ins(3)], 3, true)).toEqual([ins(3), { op: 'del', seq: 3 }]);
});

test('比對事件內容時不受 jsonb 鍵順序影響', () => {
  const { sameEvent } = jest.requireActual('@/lib/scoring/queue') as typeof import('@/lib/scoring/queue');
  expect(sameEvent({ k: 'ball', t: 'pitch' }, { t: 'pitch', k: 'ball' })).toBe(true);
  expect(sameEvent({ t: 'play', k: 'h1', batter: 1, runners: [{ base: 1, dest: 2 }] }, { runners: [{ dest: 2, base: 1 }], batter: 1, k: 'h1', t: 'play' })).toBe(true);
  expect(sameEvent({ t: 'pitch', k: 'ball' }, { t: 'pitch', k: 'strike' })).toBe(false);
  expect(sameEvent(null, { t: 'pitch', k: 'ball' })).toBe(false);
});
