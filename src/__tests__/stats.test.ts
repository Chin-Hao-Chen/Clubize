import { battingAverage, careerTotals, era, formatFixed, formatRate, inningsPitched, onBasePct, ops, sluggingPct, whip } from '@/lib/stats';
import type { BattingLine, PitchingLine } from '@/data/types';

const bat: BattingLine = { g: 11, ab: 38, r: 9, h: 13, doubles: 3, triples: 1, hr: 1, rbi: 9, bb: 6, hbp: 1, sf: 0, so: 8, sb: 4 };
const pit: PitchingLine = { g: 9, outs: 63, h: 17, r: 8, er: 6, bb: 9, so: 24, w: 4, l: 1, sv: 0 };

describe('batting', () => {
  it('computes AVG, OBP, SLG and OPS', () => {
    expect(formatRate(battingAverage(bat))).toBe('.342');
    expect(formatRate(onBasePct(bat))).toBe('.444'); // (13+6+1)/(38+6+1+0)
    expect(formatRate(sluggingPct(bat))).toBe('.553'); // (8 + 6 + 3 + 4) / 38
    expect(formatRate(ops(bat))).toBe('.997');
  });

  it('shows a dash when there are no at-bats', () => {
    expect(formatRate(battingAverage({ ...bat, ab: 0 }))).toBe('—');
  });

  it('keeps 1.000 as is', () => {
    expect(formatRate(1)).toBe('1.000');
  });
});

describe('pitching', () => {
  it('formats innings in scorebook notation', () => {
    expect(inningsPitched(63)).toBe('21.0');
    expect(inningsPitched(64)).toBe('21.1');
    expect(inningsPitched(2)).toBe('0.2');
  });

  it('computes ERA and WHIP', () => {
    expect(formatFixed(era(pit))).toBe('2.57'); // 6 * 9 / 21
    expect(formatFixed(era(pit, 6))).toBe('1.71');
    expect(formatFixed(whip(pit))).toBe('1.24'); // 26 / 21
    expect(formatFixed(era({ ...pit, outs: 0 }))).toBe('—');
  });
});

describe('career totals', () => {
  it('adds up seasons and skips missing lines', () => {
    const total = careerTotals([
      { season: 2025, batting: bat, pitching: null },
      { season: 2026, batting: bat, pitching: pit },
    ]);
    expect(total.batting?.h).toBe(26);
    expect(total.batting?.g).toBe(22);
    expect(total.pitching?.outs).toBe(63);
  });
});
