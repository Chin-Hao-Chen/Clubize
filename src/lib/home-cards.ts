import { myPlayers, type ClubEvent, type MyContext, type Player } from '@/data/types';
import { canCoach } from '@/lib/roles';

/** 這一隊下一個沒取消的活動（events 已依時間排序）。 */
export function nextEventFor(teamId: string, events: ClubEvent[]): ClubEvent | null {
  return events.find((e) => !e.cancelled && e.teamIds.includes(teamId)) ?? null;
}

/** 首頁的角色卡：每位小孩（或本人球員）一張、教練職員與管理員一張待辦卡。 */
export function homeCards(me: MyContext, events: ClubEvent[]): { children: { player: Player; event: ClubEvent | null }[]; coach: boolean } {
  return {
    children: myPlayers(me).map((player) => ({ player, event: nextEventFor(player.teamId, events) })),
    coach: canCoach(me.role),
  };
}
