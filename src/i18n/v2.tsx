import { getLocales } from 'expo-localization';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { isLang, setLanguage } from '@/i18n';
import { lookup } from '@/i18n/lookup';
import type { Lang } from '@/i18n/pick-language';

/**
 * 從新版搬來的畫面用的翻譯：文字來自新版字典（strings.ts），語言跟 i18next 同步，
 * 所以在「我」切換語言時兩邊一起變。
 */
export function useI18n() {
  const { i18n } = useTranslation();
  const lang: Lang = isLang(i18n.language) ? i18n.language : 'en';
  return useMemo(() => {
    const region = getLocales()[0]?.regionCode;
    return {
      lang,
      setLang: (next: Lang) => void setLanguage(next),
      t: (key: string, params?: Record<string, string | number>) => lookup(lang, key, params),
      locale: region ? `${lang}-${region}` : lang,
    };
  }, [lang]);
}
