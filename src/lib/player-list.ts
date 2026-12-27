import type { Player } from '@/data/types';

const jersey = (p: Player) => (p.jerseyNumber === null ? Infinity : Number(p.jerseyNumber));
const fullName = (p: Player) => `${p.firstName} ${p.lastName}`.trim();
const squash = (s: string) => s.toLowerCase().replace(/\s+/g, '');

/** 選單「球員」的清單：在球隊名單上的球員，依背號排（沒有背號的在後），可搜尋姓名或背號。 */
export function playerList(players: Player[], query: string): Player[] {
  const q = squash(query);
  const number = q.replace(/^#/, '');
  const matches = (p: Player) =>
    !q || p.jerseyNumber === number || squash(p.firstName + p.lastName).includes(q) || squash(p.lastName + p.firstName).includes(q);
  return players
    .filter((p) => p.teamIds.length > 0 && matches(p))
    .sort((a, b) => (jersey(a) === jersey(b) ? fullName(a).localeCompare(fullName(b)) : jersey(a) - jersey(b)));
}
