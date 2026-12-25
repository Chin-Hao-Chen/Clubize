import { canCoach, canManage, type Role } from '@/lib/roles';

export const SHORT_NAME_MAX = 3;

/** 球隊縮寫：去空白、轉大寫；空白等於清空（null）；超過 3 個字不接受。資料庫函式會再檢查一次。 */
export function parseShortName(raw: string): { ok: true; value: string | null } | { ok: false } {
  const value = raw.trim().toUpperCase();
  if ([...value].length > SHORT_NAME_MAX) return { ok: false };
  return { ok: true, value: value || null };
}

/** 能改縮寫的人：管理員，以及負責這一隊的教練。 */
export function canEditShortName(role: Role | undefined, userId: string | undefined, headCoachIds: string[]): boolean {
  return canManage(role) || (canCoach(role) && !!userId && headCoachIds.includes(userId));
}
