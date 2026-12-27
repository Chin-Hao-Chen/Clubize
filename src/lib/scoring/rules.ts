// 比賽規則：友誼賽可以自己設定，聯賽比賽沿用聯賽的規則。存在 games.rules / competitions.rules（jsonb）。
export type GameRules = { innings: number; reentry: boolean; flexLineup: boolean; timeLimit: number | null };

// 彈性打序：最少 7 人、最多 20 人；正式規則固定 9 人
export const FLEX_MIN = 7;
export const FLEX_MAX = 20;

export const INNING_CHOICES = [5, 6, 7, 9];

export const battersRange = (r: GameRules): [number, number] => (r.flexLineup ? [FLEX_MIN, FLEX_MAX] : [9, 9]);
