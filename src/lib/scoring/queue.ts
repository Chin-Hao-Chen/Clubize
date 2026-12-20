import type { GameEvent, StoredEvent } from '@/lib/scoring/engine';

// 記分員手機上的待送佇列：新增一筆事件，或刪掉某個序號（上一步）
export type Op = { op: 'ins'; seq: number; ev: GameEvent; inning: number; half: 'top' | 'bottom' } | { op: 'del'; seq: number };

// 伺服器上的事件套用佇列後，就是記分員畫面上的事件
export function applyOps(events: StoredEvent[], ops: Op[]): StoredEvent[] {
  let list = [...events];
  for (const o of ops) {
    if (o.op === 'ins') {
      if (!list.some((e) => e.seq === o.seq)) list.push({ seq: o.seq, ev: o.ev });
    } else list = list.filter((e) => e.seq !== o.seq);
  }
  return list.sort((a, b) => a.seq - b.seq);
}

// 上一步：事件還在佇列裡就直接拿掉；已送出（或第一筆正在上傳）就排一筆刪除
export function dropPendingInsert(ops: Op[], seq: number, firstInFlight: boolean): Op[] {
  const i = ops.findIndex((o) => o.op === 'ins' && o.seq === seq);
  if (i >= 0 && !(i === 0 && firstInFlight)) return ops.filter((_, k) => k !== i);
  return [...ops, { op: 'del', seq }];
}

// 伺服器回傳的 jsonb 鍵順序和送出時不同，比對內容時要先把鍵排好
const canonical = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(canonical)
    : v && typeof v === 'object'
      ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, canonical((v as Record<string, unknown>)[k])]))
      : v;

export const sameEvent = (a: unknown, b: unknown) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
