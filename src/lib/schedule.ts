import type { ClubEvent } from '@/data/types';

import { addDays, clubDateKey, clubWallTimeToIso } from './dates';

/** 月曆上每一天的標記（俱樂部時區的日期）：有比賽標 game，其他活動標 event；取消的不算。 */
export function dayMarks(events: ClubEvent[]): Map<string, 'game' | 'event'> {
  const marks = new Map<string, 'game' | 'event'>();
  for (const e of events) {
    if (e.cancelled) continue;
    const key = clubDateKey(new Date(e.startsAt));
    if (e.kind === 'game') marks.set(key, 'game');
    else if (!marks.has(key)) marks.set(key, 'event');
  }
  return marks;
}

/** 某個月（month 從 0 起算）在俱樂部時區的起訖。 */
export function monthRange(year: number, month: number): { from: string; to: string } {
  const first = `${year}-${String(month + 1).padStart(2, '0')}-01`;
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return { from: clubWallTimeToIso(first, '00:00'), to: clubWallTimeToIso(addDays(first, days), '00:00') };
}
