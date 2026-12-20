// 行事曆的純函式：每週重複的日期、月曆格子、出席率

// 從 first 起每週同一時間，直到 until 那天（含）為止，最多 max 筆。用 setDate 保留當地鐘點（跨夏令時間也一樣）。
export function weeklyDates(first: Date, until: Date | null, max = 52): Date[] {
  const out = [first];
  if (!until) return out;
  const last = new Date(until.getFullYear(), until.getMonth(), until.getDate(), 23, 59, 59);
  for (let i = 1; out.length < max; i++) {
    const d = new Date(first);
    d.setDate(first.getDate() + 7 * i);
    if (d > last) break;
    out.push(d);
  }
  return out;
}

// 一個月的格子：每列 7 天，週一開始（weekStartsOn=1），月初之前與月底之後補 null
export function monthGrid(year: number, month: number, weekStartsOn = 1): (Date | null)[][] {
  const lead = (new Date(year, month, 1).getDay() - weekStartsOn + 7) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = [...Array(lead).fill(null)];
  for (let d = 1; d <= days; d++) cells.push(new Date(year, month, d));
  while (cells.length % 7) cells.push(null);
  const rows: (Date | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
  return rows;
}

// 本地日期 YYYY-MM-DD
export function dayKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// 出席率（整數百分比）；沒有點名紀錄時為 null
export function attendanceRate(expected: number, present: number): number | null {
  return expected > 0 ? Math.round((present / expected) * 100) : null;
}
