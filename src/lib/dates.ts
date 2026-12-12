import type { Lang } from '../data/types';

/** Clubs are in Switzerland; schedule times are shown in club time whatever the phone's zone. */
export const CLUB_TIME_ZONE = 'Europe/Zurich';

const LOCALES: Record<Lang, string> = { en: 'en-GB', fr: 'fr-CH', de: 'de-CH', ja: 'ja-JP' };
export const localeFor = (lang: Lang) => LOCALES[lang];

/** YYYY-MM-DD of a date, as seen in the club's time zone. */
export function clubDateKey(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: CLUB_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** Offset of the club zone from UTC at a given instant, in minutes. */
function zoneOffsetMinutes(at: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: CLUB_TIME_ZONE, hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(at);
  const n = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second'));
  return Math.round((asUtc - at.getTime()) / 60000);
}

/** Converts a wall-clock time in the club zone to an ISO instant. */
export function clubWallTimeToIso(dateKey: string, hhmm: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const [hh, mm] = hhmm.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const offset = zoneOffsetMinutes(new Date(guess));
  let iso = guess - offset * 60000;
  // Re-check once in case the guess crossed a DST change.
  const offset2 = zoneOffsetMinutes(new Date(iso));
  if (offset2 !== offset) iso = guess - offset2 * 60000;
  return new Date(iso).toISOString();
}

/** Adds days to a YYYY-MM-DD key. */
export function addDays(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

const fmt = (lang: Lang, opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(localeFor(lang), { timeZone: CLUB_TIME_ZONE, ...opts });

export const formatDayMonth = (iso: string, lang: Lang) => fmt(lang, { day: 'numeric', month: 'short' }).format(new Date(iso));
export const formatWeekday = (iso: string, lang: Lang) => fmt(lang, { weekday: 'short' }).format(new Date(iso));
export const formatTime = (iso: string, lang: Lang) => fmt(lang, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso));
export const formatFullDate = (iso: string, lang: Lang) =>
  fmt(lang, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso));
/** Swiss-style numeric date, e.g. 20.12.2026 (or 2026/12/20 in Japanese). */
export const formatNumericDate = (iso: string, lang: Lang) =>
  fmt(lang, { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(iso));

export function formatTimeRange(startIso: string, endIso: string | null, lang: Lang): string {
  return endIso ? `${formatTime(startIso, lang)}–${formatTime(endIso, lang)}` : formatTime(startIso, lang);
}

/** "5 min ago", "Yesterday"… using Intl.RelativeTimeFormat. */
export function formatRelative(iso: string, lang: Lang, now: Date = new Date()): string {
  const diffSec = Math.round((new Date(iso).getTime() - now.getTime()) / 1000);
  const rtf = new Intl.RelativeTimeFormat(localeFor(lang), { numeric: 'auto' });
  const abs = Math.abs(diffSec);
  if (abs < 60) return rtf.format(0, 'second');
  if (abs < 3600) return rtf.format(Math.round(diffSec / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), 'hour');
  if (abs < 86400 * 7) return rtf.format(Math.round(diffSec / 86400), 'day');
  return formatDayMonth(iso, lang);
}

/** Swiss baseball seasons run spring to autumn; January–February still count as the previous season. */
export function currentSeason(now: Date = new Date()): number {
  const [y, m] = clubDateKey(now).split('-').map(Number);
  return m <= 2 ? y - 1 : y;
}
