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
