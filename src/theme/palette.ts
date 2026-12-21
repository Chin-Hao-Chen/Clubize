/** Colours from the phase 1 prototype. Club brand colours can override `navy` later. */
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
};

export const lightPalette: Palette = {
  bg: '#F4F5F7',
  card: '#FFFFFF',
  ink: '#13294B',
  muted: '#5B6472',
  line: '#E3E6EB',
  line2: '#EEF0F3',
  navy: '#13294B',
  onNavy: '#FFFFFF',
  accentText: '#C2410C',
  danger: '#B42318',
  orangeBg: '#FDEBE3',
  orangeFg: '#9A3412',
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
  bg: '#0F141B',
  card: '#1A212B',
  ink: '#E7ECF3',
  muted: '#A3ADBB',
  line: '#2C3542',
  line2: '#242C37',
  navy: '#24426F',
  onNavy: '#FFFFFF',
  accentText: '#F59A6E',
  danger: '#F97066',
  orangeBg: '#4A2412',
  orangeFg: '#FDBA9A',
  okBg: '#183A26',
  okFg: '#9BE0B4',
  warnBg: '#3D3010',
  warnFg: '#F5D27A',
  blueBg: '#1C2D4A',
  blueFg: '#A9C4EE',
  purpleBg: '#2E2347',
  purpleFg: '#C9B6F2',
  badge: '#E5484D',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
export const radius = { sm: 8, md: 12, lg: 16, pill: 999 } as const;
export const fontSize = { xs: 12, sm: 14, md: 16, lg: 18, xl: 22, xxl: 28 } as const;
