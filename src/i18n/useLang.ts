import { useTranslation } from 'react-i18next';

import { lookup } from './lookup';
import { isLang } from './index';

/**
 * 目前語言與翻譯。`t` 是舊版畫面的 i18next 文字；`t2` 是新版字典（記分、行事曆、通知等）。
 */
export function useLang() {
  const { t, i18n } = useTranslation();
  const lang = isLang(i18n.language) ? i18n.language : 'en';
  return { t, lang, t2: (key: string, params?: Record<string, string | number>) => lookup(lang, key, params) };
}
