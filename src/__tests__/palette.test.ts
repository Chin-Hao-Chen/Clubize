import { Colors } from '@/constants/theme';
import { darkPalette, lightPalette, type Palette } from '@/theme/palette';

const MAP: Record<keyof Palette, keyof typeof Colors.light> = {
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
    for (const [field, token] of Object.entries(MAP) as [keyof Palette, keyof typeof Colors.light][]) {
      expect([field, lightPalette[field]]).toEqual([field, Colors.light[token]]);
      expect([field, darkPalette[field]]).toEqual([field, Colors.dark[token]]);
    }
  });

  it('has no legacy blue', () => {
    const all = JSON.stringify(lightPalette) + JSON.stringify(darkPalette);
    expect(all).not.toContain('#13294B');
    expect(all).not.toContain('#24426F');
  });
});
