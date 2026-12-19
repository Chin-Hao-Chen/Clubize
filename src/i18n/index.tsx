import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { lookup } from '@/i18n/lookup';
import { dictionaries, type Lang } from '@/i18n/strings';

const STORAGE_KEY = 'clubize.language';
const supported = Object.keys(dictionaries) as Lang[];

function deviceLanguage(): Lang {
  for (const locale of getLocales()) {
    const code = locale.languageCode as Lang | null;
    if (code && supported.includes(code)) return code;
  }
  return 'en';
}

type I18n = {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
  locale: string; // 給日期格式用，例如 de-CH
};

const I18nContext = createContext<I18n>({
  lang: 'en',
  setLang: () => {},
  t: (key) => key,
  locale: 'en',
});

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(deviceLanguage);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((saved) => {
      if (saved && supported.includes(saved as Lang)) setLangState(saved as Lang);
    });
  }, []);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    AsyncStorage.setItem(STORAGE_KEY, next);
  }, []);

  const value = useMemo<I18n>(() => {
    const region = getLocales()[0]?.regionCode;
    return {
      lang,
      setLang,
      t: (key, params) => lookup(lang, key, params),
      locale: region ? `${lang}-${region}` : lang,
    };
  }, [lang, setLang]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}
