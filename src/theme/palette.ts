import { Colors } from '@/constants/theme';

/** 舊版的配色欄位；`navy` 是頂欄與主色，`lamp` 是黃色重點色（目前分頁、進行中）。 */
export type Palette = {
  bg: string;
  card: string;
  ink: string;
  muted: string;
  line: string;
  line2: string;
  navy: string;
  onNavy: string;
  accentText: string;
  danger: string;
  orangeBg: string;
  orangeFg: string;
  okBg: string;
  okFg: string;
  warnBg: string;
  warnFg: string;
  blueBg: string;
  blueFg: string;
  purpleBg: string;
  purpleFg: string;
  badge: string;
  lamp: string;
  /** 頂欄：淺色模式是黑底白字，深色模式用深灰底淺字（不跟著主色變成淺灰）。 */
  header: string;
  onHeader: string;
  /** 開關打開時的底色：白色圓鈕和卡片底色都要看得清楚，所以不用會變成淺灰的主色。 */
  switchOn: string;
};

type Scheme = (typeof Colors)['light' | 'dark'];

/** 舊版欄位名稱沿用，數值一律取自新版色票（src/constants/theme.ts）。 */
const fromColors = (c: Scheme, dark: boolean): Palette => ({
  header: dark ? c.backgroundElement : c.brand,
  onHeader: dark ? c.text : c.textOnBrand,
  switchOn: dark ? '#3B8A66' : c.success,
  bg: c.background,
  card: c.backgroundElement,
  ink: c.text,
  muted: c.textSecondary,
  line: c.border,
  line2: c.backgroundSelected,
  navy: c.brand,
  onNavy: c.textOnBrand,
  accentText: c.brand,
  danger: c.accent,
  orangeBg: c.accentSoft,
  orangeFg: c.accent,
  okBg: c.successSoft,
  okFg: c.success,
  warnBg: c.warningSoft,
  warnFg: c.warning,
  blueBg: c.brandSoft,
  blueFg: c.text,
  purpleBg: c.lampSoft,
  purpleFg: c.text,
  badge: c.accent,
  lamp: c.lamp,
});

export const lightPalette: Palette = fromColors(Colors.light, false);
export const darkPalette: Palette = fromColors(Colors.dark, true);

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
export const radius = { sm: 8, md: 12, lg: 16, pill: 999 } as const;
export const fontSize = { xs: 12, sm: 14, md: 16, lg: 18, xl: 22, xxl: 28 } as const;
