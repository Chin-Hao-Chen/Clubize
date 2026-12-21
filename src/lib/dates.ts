import type { Lang } from '../data/types';

/** 行程時間跟隨手機所在時區（與新版相同）；台灣的使用者看到的就是台灣時間。 */
export const CLUB_TIME_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Taipei';

const LOCALES: Record<Lang, string> = { 'zh-Hant': 'zh-TW', en: 'en-GB', fr: 'fr-CH', de: 'de-CH' };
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
/** 週幾（短）。iPhone 的 Hermes 對 zh-TW 會給簡體的「周」，改成「週」。 */
export const formatWeekday = (iso: string, lang: Lang) => {
  const s = fmt(lang, { weekday: 'short' }).format(new Date(iso));
  return lang === 'zh-Hant' ? s.replace('周', '週') : s;
};
export const formatTime = (iso: string, lang: Lang) => fmt(lang, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso));
/** 完整日期。繁中寫成「2026年12月22日 週二」，與列表的週幾一致。 */
export const formatFullDate = (iso: string, lang: Lang) =>
  lang === 'zh-Hant'
    ? `${fmt(lang, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso))} ${formatWeekday(iso, lang)}`
    : fmt(lang, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso));
/** Numeric date, e.g. 20.12.2026 (or 2026/12/20 in 繁體中文). */
export const formatNumericDate = (iso: string, lang: Lang) =>
  fmt(lang, { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(iso));

export function formatTimeRange(startIso: string, endIso: string | null, lang: Lang): string {
  return endIso ? `${formatTime(startIso, lang)}–${formatTime(endIso, lang)}` : formatTime(startIso, lang);
}

type Unit = 'second' | 'minute' | 'hour' | 'day';

/** Used where the JS engine lacks Intl.RelativeTimeFormat (Hermes on iOS). */
const RELATIVE_FALLBACK: Record<Lang, { now: string } & Record<Exclude<Unit, 'second'>, (n: number) => string>> = {
  en: { now: 'just now', minute: (n) => `${n} min ago`, hour: (n) => `${n} h ago`, day: (n) => (n === 1 ? 'yesterday' : `${n} days ago`) },
  fr: { now: "à l'instant", minute: (n) => `il y a ${n} min`, hour: (n) => `il y a ${n} h`, day: (n) => (n === 1 ? 'hier' : `il y a ${n} jours`) },
  de: { now: 'gerade eben', minute: (n) => `vor ${n} Min.`, hour: (n) => `vor ${n} Std.`, day: (n) => (n === 1 ? 'gestern' : `vor ${n} Tagen`) },
  'zh-Hant': { now: '剛剛', minute: (n) => `${n} 分鐘前`, hour: (n) => `${n} 小時前`, day: (n) => (n === 1 ? '昨天' : `${n} 天前`) },
};

function relative(value: number, unit: Unit, lang: Lang): string {
  if (typeof Intl.RelativeTimeFormat === 'function') {
    return new Intl.RelativeTimeFormat(localeFor(lang), { numeric: 'auto' }).format(value, unit);
  }
  const f = RELATIVE_FALLBACK[lang];
  return unit === 'second' ? f.now : f[unit](Math.abs(value));
}

/** "5 min ago", "yesterday"… for past times; older than a week shows the date. */
export function formatRelative(iso: string, lang: Lang, now: Date = new Date()): string {
  const diffSec = Math.round((new Date(iso).getTime() - now.getTime()) / 1000);
  const abs = Math.abs(diffSec);
  if (abs < 60) return relative(0, 'second', lang);
  if (abs < 3600) return relative(Math.round(diffSec / 60), 'minute', lang);
  if (abs < 86400) return relative(Math.round(diffSec / 3600), 'hour', lang);
  if (abs < 86400 * 7) return relative(Math.round(diffSec / 86400), 'day', lang);
  return formatDayMonth(iso, lang);
}

/** Swiss baseball seasons run spring to autumn; January–February still count as the previous season. */
export function currentSeason(now: Date = new Date()): number {
  const [y, m] = clubDateKey(now).split('-').map(Number);
  return m <= 2 ? y - 1 : y;
}

/** Parses a Swiss date as typed (20.12.2026, 20.12.26, 1.3.2027) into YYYY-MM-DD, or null. */
export function parseSwissDate(text: string): string | null {
  const m = text.trim().match(/^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{2}|\d{4})$/);
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** YYYY-MM-DD → 20.12.2026 (how dates are written in Switzerland). */
export function toSwissDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-');
  return `${d}.${m}.${y}`;
}

/** Parses a 24-hour time as typed (9:30, 09.30, 0930, 18) into HH:MM, or null. */
export function parseTime(text: string): string | null {
  const m = text.trim().match(/^(\d{1,2})(?:[:.h]?(\d{2}))?$/);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = m[2] ? Number(m[2]) : 0;
  if (hh > 23 || mm > 59) return null;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/** The club-time date (YYYY-MM-DD) and time (HH:MM) of an instant, for editing. */
export function clubParts(iso: string): { date: string; time: string } {
  const at = new Date(iso);
  const time = new Intl.DateTimeFormat('en-GB', { timeZone: CLUB_TIME_ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at);
  return { date: clubDateKey(at), time };
}

/** Whole years between a birth date and a day (both YYYY-MM-DD). */
export function ageOn(birthKey: string, dayKey: string): number {
  const [by, bm, bd] = birthKey.split('-').map(Number);
  const [y, m, d] = dayKey.split('-').map(Number);
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
}

/** 查詢「接下來 N 天」的範圍：從目前整點起，到 N 天後的俱樂部午夜。以整點為準，讓查詢鍵在重繪之間不變。 */
export function upcomingRange(now: Date, days: number): { from: string; to: string } {
  const from = new Date(now);
  from.setUTCMinutes(0, 0, 0);
  return { from: from.toISOString(), to: clubWallTimeToIso(addDays(clubDateKey(now), days), '00:00') };
}

/** 讀使用者輸入的日期：台灣習慣的 2026/12/23（或 2026-12-23），也接受舊的 23.12.2026。回傳 YYYY-MM-DD 或 null。 */
export function parseDateInput(text: string): string | null {
  const m = text.trim().match(/^(\d{4})[\/.-](\d{1,2})[\/.-](\d{1,2})$/);
  if (!m) return parseSwissDate(text);
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** YYYY-MM-DD → 2026/12/23。 */
export const formatDateInput = (dateKey: string) => dateKey.replaceAll('-', '/');
