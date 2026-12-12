import type { BattingLine, PitchingLine, SeasonStats } from '../data/types';

export const emptyBatting = (): BattingLine => ({
  g: 0, ab: 0, r: 0, h: 0, doubles: 0, triples: 0, hr: 0, rbi: 0, bb: 0, hbp: 0, sf: 0, so: 0, sb: 0,
});

export const emptyPitching = (): PitchingLine => ({
  g: 0, outs: 0, h: 0, r: 0, er: 0, bb: 0, so: 0, w: 0, l: 0, sv: 0,
});

function addLines<T extends Record<string, number>>(a: T, b: T): T {
  const out = { ...a };
  for (const k of Object.keys(b) as (keyof T)[]) {
    out[k] = ((a[k] ?? 0) + (b[k] ?? 0)) as T[keyof T];
  }
  return out;
}

/** Baseball rate format: .333, 1.000, or — when undefined. */
export function formatRate(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  const s = value.toFixed(3);
  return s.startsWith('0') ? s.slice(1) : s;
}

export function battingAverage(b: BattingLine): number | null {
  return b.ab > 0 ? b.h / b.ab : null;
}

/** OBP = (H + BB + HBP) / (AB + BB + HBP + SF) */
export function onBasePct(b: BattingLine): number | null {
  const denom = b.ab + b.bb + b.hbp + b.sf;
  return denom > 0 ? (b.h + b.bb + b.hbp) / denom : null;
}

export function totalBases(b: BattingLine): number {
  const singles = b.h - b.doubles - b.triples - b.hr;
  return singles + 2 * b.doubles + 3 * b.triples + 4 * b.hr;
}

export function sluggingPct(b: BattingLine): number | null {
  return b.ab > 0 ? totalBases(b) / b.ab : null;
}

export function ops(b: BattingLine): number | null {
  const o = onBasePct(b);
  const s = sluggingPct(b);
  return o === null || s === null ? null : o + s;
}

/** Innings pitched in scorebook notation: 64 outs → "21.1". */
export function inningsPitched(outs: number): string {
  return `${Math.floor(outs / 3)}.${outs % 3}`;
}

/** ERA = ER × 9 / IP. Default game length is 9 innings; youth leagues often use 6 or 7. */
export function era(p: PitchingLine, inningsPerGame = 9): number | null {
  return p.outs > 0 ? (p.er * inningsPerGame * 3) / p.outs : null;
}

export function whip(p: PitchingLine): number | null {
  return p.outs > 0 ? ((p.bb + p.h) * 3) / p.outs : null;
}

export function formatFixed(value: number | null, digits = 2): string {
  return value === null || !Number.isFinite(value) ? '—' : value.toFixed(digits);
}

/** Sums all seasons into a career line. Seasons without batting/pitching data are skipped. */
export function careerTotals(seasons: SeasonStats[]): { batting: BattingLine | null; pitching: PitchingLine | null } {
  let batting: BattingLine | null = null;
  let pitching: PitchingLine | null = null;
  for (const s of seasons) {
    if (s.batting) batting = addLines(batting ?? emptyBatting(), s.batting);
    if (s.pitching) pitching = addLines(pitching ?? emptyPitching(), s.pitching);
  }
  return { batting, pitching };
}
