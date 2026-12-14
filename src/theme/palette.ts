/**
 * Warm black / grey theme with a terracotta accent.
 * `navy` is the header / hero colour (club brand colours can override it later);
 * `accent` fills primary buttons, switches, checkboxes and selected chips.
 */
export type Palette = {
  bg: string;
  card: string;
  ink: string;
  muted: string;
  line: string;
  line2: string;
  navy: string;
  onNavy: string;
  accent: string;
  onAccent: string;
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
};

export const lightPalette: Palette = {
  bg: '#F5F4ED',
  card: '#FFFFFF',
  ink: '#141413',
  muted: '#6B6A64',
  line: '#E5E3D8',
  line2: '#EFEDE4',
  navy: '#1F1E1D',
  onNavy: '#FAF9F5',
  accent: '#B85A38',
  onAccent: '#FFFFFF',
  accentText: '#A9492A',
  danger: '#B42318',
  orangeBg: '#F6E5DC',
  orangeFg: '#9A3D1E',
  okBg: '#E8F3EC',
  okFg: '#1E5631',
  warnBg: '#FFF4D6',
  warnFg: '#7A4B00',
  blueBg: '#E6EEF8',
  blueFg: '#1F3A66',
  purpleBg: '#EEE8F8',
  purpleFg: '#4B2E83',
  badge: '#E5484D',
};

export const darkPalette: Palette = {
  bg: '#262624',
  card: '#30302E',
  ink: '#FAF9F5',
  muted: '#A8A69E',
  line: '#45443F',
  line2: '#3A3936',
  navy: '#1F1E1D',
  onNavy: '#FAF9F5',
  accent: '#D97757',
  onAccent: '#1F1E1D',
  accentText: '#E08A6B',
  danger: '#F97066',
  orangeBg: '#4A2A1C',
  orangeFg: '#F2B79C',
  okBg: '#1F3527',
  okFg: '#9BE0B4',
  warnBg: '#3D3010',
  warnFg: '#F5D27A',
  blueBg: '#222C3A',
  blueFg: '#A9C4EE',
  purpleBg: '#2E2640',
  purpleFg: '#C9B6F2',
  badge: '#E5484D',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
export const radius = { sm: 8, md: 12, lg: 16, pill: 999 } as const;
export const fontSize = { xs: 12, sm: 14, md: 16, lg: 18, xl: 22, xxl: 28 } as const;
