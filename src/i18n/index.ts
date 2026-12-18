// Hermes on iOS has no Intl.PluralRules; i18next needs it for _one/_other keys.
import 'intl-pluralrules';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';

import { LANGS, type Lang, type Localized } from '@/data/types';

import de from './locales/de.json';
import en from './locales/en.json';
import fr from './locales/fr.json';
import ja from './locales/ja.json';

export const LANGUAGE_NAMES: Record<Lang, string> = { en: 'English', fr: 'Français', de: 'Deutsch', ja: '日本語' };
const STORAGE_KEY = 'clubize.language';

export const isLang = (v: unknown): v is Lang => typeof v === 'string' && (LANGS as readonly string[]).includes(v);

/** English by default; French, German or Japanese when the phone uses one of them. */
export function deviceLanguage(): Lang {
  for (const locale of getLocales()) {
    if (isLang(locale.languageCode)) return locale.languageCode;
  }
  return 'en';
}

const i18n = createInstance();

i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, fr: { translation: fr }, de: { translation: de }, ja: { translation: ja } },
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

/** Picks the user's language from multi-language content, falling back to English. */
export function pickLocalized(value: Localized | null | undefined, lang: Lang): string {
  if (!value) return '';
  return value[lang] ?? value.en;
}

/** True when content has no translation in the user's language (and English is shown instead). */
export function isFallback(value: Localized | null | undefined, lang: Lang): boolean {
  return !!value && lang !== 'en' && !value[lang];
}

export default i18n;

/**
 * Writes text typed in one language into a localized value. English is required, so a
 * new value gets the text as English too; when editing, English follows along only if it
 * was a copy of this language's text.
 */
export function withLocalized(prev: Localized | null | undefined, lang: Lang, text: string): Localized {
  if (!prev) return lang === 'en' ? { en: text } : { en: text, [lang]: text };
  // The field was shown in English and left as it was: no translation was written.
  if (lang !== 'en' && prev[lang] === undefined && text === prev.en) return prev;
  const next: Localized = { ...prev, [lang]: text };
  // A first translation never replaces the English original.
  if (lang !== 'en' && prev[lang] !== undefined && prev.en === prev[lang]) next.en = text;
  return next;
}
