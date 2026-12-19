export type Lang = 'zh-Hant' | 'en' | 'fr' | 'de';
export const LANGS: Lang[] = ['zh-Hant', 'en', 'fr', 'de'];

// 依裝置偏好語言（BCP 47，例如 zh-Hant-TW、de-CH）挑第一個支援的介面語言。
// 中文一律用繁體中文；都不支援時用英文。
export function pickLanguage(tags: string[]): Lang {
  for (const tag of tags) {
    const base = tag.toLowerCase().split('-')[0];
    if (base === 'zh') return 'zh-Hant';
    if (base === 'en' || base === 'fr' || base === 'de') return base;
  }
  return 'en';
}
