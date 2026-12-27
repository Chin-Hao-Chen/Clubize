import { myPlayers, type ClubEvent, type MyContext, type Player } from '@/data/types';
import { canCoach } from '@/lib/roles';

/** 這位球員的下一個活動：自己球隊的（多隊看所有隊）；沒有球隊的人看下一場練習或全俱樂部活動。 */
function nextEventForPlayer(p: Player, events: ClubEvent[]): ClubEvent | null {
  const fits = (e: ClubEvent) => (p.teamIds.length ? e.teamIds.some((t) => p.teamIds.includes(t)) : e.kind === 'practice' || !e.teamIds.length);
  return events.find((e) => !e.cancelled && fits(e)) ?? null;
}

/** 首頁的角色卡：每位小孩（或本人球員）一張、教練職員與管理員一張待辦卡。 */
export function homeCards(me: MyContext, events: ClubEvent[]): { children: { player: Player; event: ClubEvent | null }[]; coach: boolean } {
  return {
    children: myPlayers(me).map((player) => ({ player, event: nextEventForPlayer(player, events) })),
    coach: canCoach(me.role),
  };
}
