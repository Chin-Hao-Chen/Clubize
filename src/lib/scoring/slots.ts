// 沒有名單的一方（外部對手）：打者是「第 N 棒」，投手是「投手 1～4」，失誤只記守位。
// 這些臨時選手只存在這場比賽的賽前設定與事件裡，id 都以 slot: 開頭，不會存成真的球員。
import { errorsBy } from '@/lib/scoring/box';
import { POSITIONS, type GameState, type LineupInput, type Pos, type Side } from '@/lib/scoring/engine';

const PITCHERS = 4;

export const isSlot = (id: string) => id.startsWith('slot:');
export const slotId = (side: Side, n: number) => `slot:${side}:${n}`;
const pitcherId = (side: Side, n: number) => `slot:${side}:P${n}`;
export const slotPitcherIds = (side: Side): string[] => Array.from({ length: PITCHERS }, (_, i) => pitcherId(side, i + 1));

// 失誤的守備員：對手只記守位
const fielderPrefix = (side: Side) => `slot:${side}:@`;
export const slotFielderId = (side: Side, pos: Pos) => `${fielderPrefix(side)}${pos}`;

// 打序與投手分開，不替對手編守位
export function slotLineup(side: Side, n: number): LineupInput {
  return { order: Array.from({ length: n }, (_, i) => slotId(side, i + 1)), bench: [], def: {}, pitcher: pitcherId(side, 1) };
}

// 有臨時投手的設定；改版前存下的設定（守位填在棒次上）沒有，照原本的方式記
export const hasSlotPitchers = (l: LineupInput) => !!l.pitcher && isSlot(l.pitcher);

// 對手的失誤，依守位順序列出次數
export function fieldErrors(s: GameState, side: Side): { pos: Pos; n: number }[] {
  const errs = errorsBy(s);
  return POSITIONS.flatMap((pos) => {
    const n = errs.get(slotFielderId(side, pos));
    return n ? [{ pos, n }] : [];
  });
}
