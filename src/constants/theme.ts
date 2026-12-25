/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

// 配色（參考草野球）：淺灰底、白卡片、墨魚黑（偏暖褐的黑）為主色、黃色為重點色（進行中、目前分頁），紅色只用在警示。
// 所有畫面只用這裡的顏色，深色模式自動切換。
export const Colors = {
  light: {
    text: '#26211F',
    textSecondary: '#666666',
    textOnBrand: '#F2F2F2',
    background: '#F2F2F2',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#E8E8E8',
    border: '#D9D9D9',
    brand: '#26211F',
    brandSoft: '#E8E8E8',
    lamp: '#F2B134',
    lampSoft: '#FCEFD3',
    accent: '#C0392B',
    accentSoft: '#F8E3E0',
    success: '#2F6B4F',
    successSoft: '#E2EFE8',
    warning: '#B7791F',
    warningSoft: '#FCEFD3',
    shadow: '#000000',
  },
  dark: {
    text: '#F0F0F0',
    textSecondary: '#9A9A9A',
    textOnBrand: '#171412',
    background: '#171412',
    backgroundElement: '#211D1B',
    backgroundSelected: '#2D2826',
    border: '#3A3431',
    brand: '#F0F0F0',
    brandSoft: '#2D2826',
    lamp: '#F2B134',
    lampSoft: '#3A2D10',
    accent: '#EF7B6D',
    accentSoft: '#3A1D19',
    success: '#6FC297',
    successSoft: '#13291E',
    warning: '#F2B134',
    warningSoft: '#3A2D10',
    shadow: '#000000',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Radius = { sm: 10, md: 12, lg: 14, pill: 999 } as const;

// 草野球的細框線寬
export const Line = 1.5;

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
