import { useTranslation } from 'react-i18next';

import type { Localized } from '@/data/types';

import { isFallback, isLang, pickLocalized } from './index';

/** The current UI language plus helpers for multi-language content. */
export function useLang() {
  const { t, i18n } = useTranslation();
  const lang = isLang(i18n.language) ? i18n.language : 'en';
  return {
    t,
    lang,
    L: (value: Localized | null | undefined) => pickLocalized(value, lang),
    isFallback: (value: Localized | null | undefined) => isFallback(value, lang),
  };
}
