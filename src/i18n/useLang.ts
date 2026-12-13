import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import type { Localized } from '@/data/types';

import { useClubSport } from '@/sports/SportContext';

import { isFallback, isLang, pickLocalized } from './index';

/**
 * The current UI language plus helpers for multi-language content.
 * `t` uses the club's sport as i18n context: in a judo club, `tabs.teams` reads `tabs.teams_judo`
 * when that key exists (Groups instead of Teams) and the plain key otherwise.
 */
export function useLang() {
  const { t: plainT, i18n } = useTranslation();
  const sport = useClubSport();
  const lang = isLang(i18n.language) ? i18n.language : 'en';
  const t = useMemo(() => {
    if (sport === 'baseball') return plainT;
    const withSport = (key: string | string[], opts?: unknown) =>
      plainT(key as string, { context: sport, ...(typeof opts === 'object' && opts ? opts : {}) } as Record<string, unknown>);
    return withSport as unknown as typeof plainT;
  }, [plainT, sport]);
  return {
    t,
    lang,
    L: (value: Localized | null | undefined) => pickLocalized(value, lang),
    isFallback: (value: Localized | null | undefined) => isFallback(value, lang),
  };
}
