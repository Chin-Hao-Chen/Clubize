/** 俱樂部簡介最長字數（和資料庫的檢查一致）。 */
export const CLUB_DESCRIPTION_MAX = 500;

/** 簡介欄位 → 要存的值：前後空白去掉，空白代表清除。 */
export function clubDescriptionInput(text: string): { ok: true; value: string | null } | { ok: false } {
  const s = text.trim();
  if (!s) return { ok: true, value: null };
  return [...s].length > CLUB_DESCRIPTION_MAX ? { ok: false } : { ok: true, value: s };
}
