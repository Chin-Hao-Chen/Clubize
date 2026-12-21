// 攻守紀錄表（Box Score）：從重播出的比賽狀態算出一隊的打者表與投手表。
import { type GameState, type Pos, type Side } from '@/lib/scoring/engine';
import { aggregate } from '@/lib/scoring/stats';

export type BoxBatter = { pid: string; slot: number; sub: boolean; pos: Pos[]; entry: 'ph' | 'pr' | null; ab: number; h: number; rbi: number; hr: number; e: number };
export type BoxPitcher = { pid: string; o: number; k: number; bb: number; r: number; er: number };

// 個人失誤：守方失誤上壘時記下的守備員
export function errorsBy(s: GameState): Map<string, number> {
  const m = new Map<string, number>();
  for (const p of s.plays) if (p.k === 'err' && p.fielder) m.set(p.fielder, (m.get(p.fielder) ?? 0) + 1);
  return m;
}

export function boxScore(s: GameState, side: Side): { batters: BoxBatter[]; pitchers: BoxPitcher[] } {
  const team = s.teams[side];
  const totals = aggregate([{ id: '', teams: ['0', '1'], state: s, final: false }]);
  const errs = errorsBy(s);
  // 打者依棒次，代打、代跑、替補排在原本那一棒下面
  const batters: BoxBatter[] = team.slots.flatMap((list, slot) =>
    list.map((pid, i) => {
      const b = totals.get(pid)?.bat;
      return { pid, slot, sub: i > 0, pos: team.hist[pid] ?? [], entry: team.entry[pid] ?? null, ab: b?.ab ?? 0, h: b?.h ?? 0, rbi: b?.rbi ?? 0, hr: b?.hr ?? 0, e: errs.get(pid) ?? 0 };
    }),
  );
  // 投手依上場順序
  const order: string[] = [];
  for (const p of s.plays) if (p.bat !== side && p.pitcher && !order.includes(p.pitcher)) order.push(p.pitcher);
  const pitchers = order.map((pid) => {
    const q = totals.get(pid)!.pit;
    return { pid, o: q.o, k: q.k, bb: q.bb, r: q.r, er: q.er };
  });
  return { batters, pitchers };
}
