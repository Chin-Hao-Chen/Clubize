/** 每週重複最多建立幾次。 */
export const MAX_REPEAT = 52;

/** 從第一天起每 7 天一次，直到結束日（含）；沒有結束日就只有第一天。日期格式 YYYY-MM-DD。 */
export function weeklyDateKeys(first: string, until: string | null, max = MAX_REPEAT): string[] {
  const out = [first];
  if (!until) return out;
  const [y, m, d] = first.split('-').map(Number);
  for (let i = 1; out.length < max; i++) {
    const key = new Date(Date.UTC(y, m - 1, d + 7 * i)).toISOString().slice(0, 10);
    if (key > until) break;
    out.push(key);
  }
  return out;
}
