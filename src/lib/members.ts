import type { Member, Player } from '@/data/types';
import { canCoach, canManage, ROLES, type Role } from '@/lib/roles';

/** 成員清單的順序：管理員、教練職員、成員，同一種再依名字。 */
export function sortMembers(members: Member[]): Member[] {
  return [...members].sort((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role) || a.name.localeCompare(b.name));
}

/** 連結球員時可選的球員：同一人在多隊只列一次，依名字排序。 */
export function rosterChoices(players: Player[]): Player[] {
  const seen = new Set<string>();
  return players
    .filter((p) => !seen.has(p.id) && !!seen.add(p.id))
    .sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`));
}

/**
 * 成員詳情頁能做什麼。
 * 管理員可以改所有人（最後一位管理員除外）與移除；教練職員只能讓別人在「成員」與「教練職員」之間調整，
 * 不能碰管理員，也不能改自己（避免誤觸後改不回來）。兩者都能綁定球員與家長；指派負責球隊只有管理員可以。
 */
export function memberActions(
  target: Member,
  me: { userId: string; role: Member['role'] },
  adminCount: number,
): { canChangeRole: boolean; canRemove: boolean; canLink: boolean; canAssignTeams: boolean; lastAdmin: boolean; roleOptions: Role[] } {
  const admin = canManage(me.role);
  const coach = canCoach(me.role);
  const lastAdmin = target.role === 'admin' && adminCount <= 1;
  const staffMayChange = me.role === 'staff' && target.role !== 'admin' && target.userId !== me.userId;
  const roleOptions = admin && !lastAdmin ? ROLES : staffMayChange ? ROLES.filter((r) => r !== 'admin') : [];
  return {
    canChangeRole: roleOptions.length > 0,
    canRemove: admin && !lastAdmin,
    canLink: coach,
    canAssignTeams: admin && target.role !== 'member',
    lastAdmin,
    roleOptions,
  };
}

/** 背號欄位：空白代表沒有背號；只接受 0 到 99 的整數。 */
export function parseJersey(text: string): { ok: true; value: number | null } | { ok: false } {
  const s = text.trim();
  if (!s) return { ok: true, value: null };
  if (!/^\d{1,2}$/.test(s)) return { ok: false };
  return { ok: true, value: Number(s) };
}
