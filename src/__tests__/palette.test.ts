import { Colors } from '@/constants/theme';
import { darkPalette, lightPalette, type Palette } from '@/theme/palette';

const MAP: Record<Exclude<keyof Palette, 'header' | 'onHeader' | 'switchOn'>, keyof typeof Colors.light> = {
  bg: 'background',
  card: 'backgroundElement',
  ink: 'text',
  muted: 'textSecondary',
  line: 'border',
  line2: 'backgroundSelected',
  navy: 'brand',
  onNavy: 'textOnBrand',
  accentText: 'brand',
  danger: 'accent',
  orangeBg: 'accentSoft',
  orangeFg: 'accent',
  okBg: 'successSoft',
  okFg: 'success',
  warnBg: 'warningSoft',
  warnFg: 'warning',
  blueBg: 'brandSoft',
  blueFg: 'text',
  purpleBg: 'lampSoft',
  purpleFg: 'text',
  badge: 'accent',
  lamp: 'lamp',
};

describe('palette', () => {
  it('maps every palette value from Colors', () => {
    for (const [field, token] of Object.entries(MAP) as [Exclude<keyof Palette, 'header' | 'onHeader' | 'switchOn'>, keyof typeof Colors.light][]) {
      expect([field, lightPalette[field]]).toEqual([field, Colors.light[token]]);
      expect([field, darkPalette[field]]).toEqual([field, Colors.dark[token]]);
    }
  });

  it('keeps the header bar dark in both modes, with light text on it', () => {
    expect([lightPalette.header, lightPalette.onHeader]).toEqual([Colors.light.brand, Colors.light.textOnBrand]);
    expect([darkPalette.header, darkPalette.onHeader]).toEqual([Colors.dark.backgroundElement, Colors.dark.text]);
  });

  it('has no legacy blue', () => {
    const all = JSON.stringify(lightPalette) + JSON.stringify(darkPalette);
    expect(all).not.toContain('#13294B');
    expect(all).not.toContain('#24426F');
  });
});
