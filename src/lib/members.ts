import type { Member, Player } from '@/data/types';
import { ROLES } from '@/lib/roles';

/** 成員清單的順序：管理員、教練職員、成員，同一種再依名字。 */
export function sortMembers(members: Member[]): Member[] {
  return [...members].sort((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role) || a.name.localeCompare(b.name));
}

/** 新增小孩時可選的球員：同一人在多隊只列一次，依名字排序。 */
export function rosterChoices(players: Player[]): Player[] {
  const seen = new Set<string>();
  return players
    .filter((p) => !seen.has(p.id) && !!seen.add(p.id))
    .sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`));
}

/** 成員詳情頁能做什麼：只有管理員能改角色與移除；最後一位管理員不能被降級或移除；教練職員可以綁定球員與家長。 */
export function memberActions(
  target: Member,
  me: { userId: string; role: Member['role'] },
  adminCount: number,
): { canChangeRole: boolean; canRemove: boolean; canLink: boolean; lastAdmin: boolean } {
  const admin = me.role === 'admin';
  const lastAdmin = target.role === 'admin' && adminCount <= 1;
  return { canChangeRole: admin && !lastAdmin, canRemove: admin && !lastAdmin, canLink: admin || me.role === 'staff', lastAdmin };
}

/** 背號欄位：空白代表沒有背號；只接受 0 到 99 的整數。 */
export function parseJersey(text: string): { ok: true; value: number | null } | { ok: false } {
  const s = text.trim();
  if (!s) return { ok: true, value: null };
  if (!/^\d{1,2}$/.test(s)) return { ok: false };
  return { ok: true, value: Number(s) };
}
