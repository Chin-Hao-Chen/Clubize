import { Colors } from '@/constants/theme';
import { darkPalette, lightPalette } from '@/theme/palette';
import { SCOREBOARD } from '@/theme/scoreboard';

declare const __dirname: string;
const { readdirSync, readFileSync, statSync } = jest.requireActual('fs');
const { join } = jest.requireActual('path');

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
function sources(dir: string): string[] {
  return (readdirSync(dir) as string[]).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === '__tests__' || name === 'legacy-port' ? [] : sources(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

describe('warm squid-ink black', () => {
  it('is the main colour in light mode', () => {
    expect([Colors.light.text, Colors.light.brand]).toEqual(['#26211F', '#26211F']);
  });

  it('gives dark mode warm surfaces instead of neutral black', () => {
    const { background, backgroundElement, backgroundSelected, border } = Colors.dark;
    expect([background, backgroundElement, backgroundSelected, border]).toEqual(['#171412', '#211D1B', '#2D2826', '#3A3431']);
  });

  it('is used by the scoreboard in both modes', () => {
    expect([SCOREBOARD.light.text, SCOREBOARD.light.score]).toEqual([Colors.light.text, Colors.light.text]);
    expect([SCOREBOARD.dark.bg, SCOREBOARD.dark.panel]).toEqual([Colors.dark.background, Colors.dark.backgroundElement]);
  });

  it('shows the score in white on the dark scoreboard and leaves the light one alone', () => {
    expect([SCOREBOARD.dark.score, SCOREBOARD.dark.total]).toEqual([Colors.dark.text, Colors.dark.text]);
    expect([SCOREBOARD.light.score, SCOREBOARD.light.total]).toEqual([Colors.light.text, '#8A5A00']);
  });

  it('leaves no old black or near-black grey hard-coded in the app', () => {
    const old = /#(111111|0A0A0A|1B1B1B|171717|222222|242424|2A2A2A|2E2E2E|333333)\b/i;
    expect(sources(join(__dirname, '..')).filter((f) => old.test(readFileSync(f, 'utf8')))).toEqual([]);
  });

  it('keeps a switched-on switch easy to see: white knob on it, and the switch on the card', () => {
    const low = [lightPalette, darkPalette].flatMap((p) => [contrast('#FFFFFF', p.switchOn), contrast(p.switchOn, p.card)]).filter((c) => c < 3);
    expect(low).toEqual([]);
  });

  it('keeps text readable on the new surfaces', () => {
    const { light, dark } = Colors;
    const pairs = [
      [light.text, light.background], [light.textOnBrand, light.brand], [light.brand, light.lamp],
      [dark.text, dark.backgroundElement], [dark.textOnBrand, dark.brand],
      [dark.textSecondary, dark.backgroundElement], [dark.textSecondary, dark.backgroundSelected],
      [dark.accent, dark.backgroundElement], [dark.success, dark.backgroundSelected],
      [SCOREBOARD.dark.dim, SCOREBOARD.dark.panel], [SCOREBOARD.dark.out, SCOREBOARD.dark.panel],
    ];
    expect(pairs.filter(([a, b]) => contrast(a, b) < 4.5)).toEqual([]);
  });
});
