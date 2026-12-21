import { fitInCircle, headerTitleWidth, overflowMargin } from '@/lib/logo-fit';

const diagonal = (r: { width: number; height: number }) => Math.hypot(r.width, r.height);

describe('fitInCircle', () => {
  it.each([1.7, 1, 0.5, 6])('keeps the whole logo (ratio %p) inside the circle', (ratio) => {
    const r = fitInCircle(ratio, 76);
    expect(r.width / r.height).toBeCloseTo(ratio);
    expect(diagonal(r)).toBeLessThanOrEqual(76);
    expect(diagonal(r)).toBeGreaterThan(68);
  });

  it.each([0, NaN, Infinity, -1])('treats an unknown ratio (%p) as square', (ratio) => {
    expect(fitInCircle(ratio, 48)).toEqual(fitInCircle(1, 48));
  });
});

describe('overflowMargin', () => {
  it('cancels the extra height so the layout stays as tall as before', () => {
    expect(76 + 2 * overflowMargin(76, 56)).toBe(56);
    expect(48 + 2 * overflowMargin(48, 32)).toBe(32);
  });
  it('is zero when the circle already fits', () => {
    expect(overflowMargin(40, 40)).toBe(0);
    expect(overflowMargin(30, 40)).toBe(0);
  });
});

describe('headerTitleWidth', () => {
  it('leaves room for the bell on both sides so a long name stays centered', () => {
    expect(headerTitleWidth(402)).toBe(402 - 2 * 64);
    expect(headerTitleWidth(320)).toBe(320 - 2 * 64);
  });
});
