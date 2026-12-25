import { Colors } from '@/constants/theme';

// 比賽頁的計分板配色：深色是墨魚黑底、比分白字、黃色標重點的電子計分板，淺色是白底深色字、黃色只標重點；跟著 App 的外觀設定（沒設定時跟系統）
const INK: string = Colors.light.text;
const { background: BG, backgroundElement: PANEL, backgroundSelected: SELECTED, border: BORDER }: Record<'background' | 'backgroundElement' | 'backgroundSelected' | 'border', string> = Colors.dark;
const DARK = {
  bg: BG, panel: PANEL, line: BORDER, text: '#F0F0F0', dim: '#9A9A9A', off: BORDER,
  lamp: '#F2B134', onLamp: BG, score: Colors.dark.text as string, total: Colors.dark.text as string, ball: '#3FBF6F', out: '#EA6350', glow: true,
  curBg: '#3A2C0C', curFg: '#F2B134', baseEmpty: '#5C544F', plate: '#5C544F', btnLine: BORDER,
  ballBg: '#17361F', strikeBg: '#3A2C0C', strikeFg: '#F2B134', foulBg: SELECTED,
  outBg: '#4A1C17', outFg: '#FF8A7A', runBg: '#13263A', runFg: '#7DB8F0', team: '#F2B134',
};
const LIGHT: typeof DARK = {
  bg: '#F2F2F2', panel: '#FFFFFF', line: '#D9D9D9', text: INK, dim: '#666666', off: '#E2E2E2',
  lamp: '#F2B134', onLamp: INK, score: INK, total: '#8A5A00', ball: '#2F6B4F', out: '#C0392B', glow: false,
  curBg: '#FCEFD3', curFg: '#8A5A00', baseEmpty: '#BBBBBB', plate: '#999999', btnLine: '#D9D9D9',
  ballBg: '#E2EFE8', strikeBg: '#FCEFD3', strikeFg: '#8A5A00', foulBg: '#EAEAEA',
  outBg: '#F8E3E0', outFg: '#C0392B', runBg: '#E3EEF8', runFg: '#1F5F99', team: '#8A5A00',
};
export type SBPalette = typeof DARK;
export const SCOREBOARD = { light: LIGHT, dark: DARK };
