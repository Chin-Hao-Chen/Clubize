// Hermes on iOS has no Intl.PluralRules; i18next needs it for _one/_other keys.
import 'intl-pluralrules';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';

import { LANGS, type Lang } from '@/data/types';

import de from './locales/de.json';
import en from './locales/en.json';
import fr from './locales/fr.json';
import zhHant from './locales/zh-Hant.json';
import { pickLanguage } from './pick-language';

export const LANGUAGE_NAMES: Record<Lang, string> = { 'zh-Hant': '繁體中文', en: 'English', fr: 'Français', de: 'Deutsch' };
const STORAGE_KEY = 'clubize.language';

export const isLang = (v: unknown): v is Lang => typeof v === 'string' && (LANGS as readonly string[]).includes(v);

/** 跟隨手機語言：中文一律繁中，不支援的語言用英文。 */
export function deviceLanguage(): Lang {
  return pickLanguage(getLocales().map((l) => l.languageTag));
}

const i18n = createInstance();

i18n.use(initReactI18next).init({
  resources: { 'zh-Hant': { translation: zhHant }, en: { translation: en }, fr: { translation: fr }, de: { translation: de } },
  lng: deviceLanguage(),
  fallbackLng: 'en',
  supportedLngs: [...LANGS],
  interpolation: { escapeValue: false },
  returnNull: false,
});

/** Applies the language the user picked in Me, if any. Call once at startup. */
export async function restoreLanguage(): Promise<void> {
  const saved = await AsyncStorage.getItem(STORAGE_KEY);
  if (isLang(saved) && saved !== i18n.language) await i18n.changeLanguage(saved);
}

export async function setLanguage(lang: Lang): Promise<void> {
  await i18n.changeLanguage(lang);
  await AsyncStorage.setItem(STORAGE_KEY, lang);
}

export function currentLang(): Lang {
  return isLang(i18n.language) ? i18n.language : 'en';
}
export default i18n;
