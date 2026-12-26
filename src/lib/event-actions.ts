import { myPlayers, type ClubEvent, type MyContext, type Player } from '@/data/types';
import { canCoach } from '@/lib/roles';

/** 這個活動要由我回覆的球員：練習是我所有的球員（不管哪一隊、有沒有球隊），其他活動只有該隊的球員。 */
export function repliers(e: ClubEvent, me: MyContext): Player[] {
  return myPlayers(me).filter((p) => e.kind === 'practice' || p.teamIds.some((t) => e.teamIds.includes(t)));
}

/** 這個人在這個活動上能做什麼：回覆出席（有可以回覆的球員、活動未結束）、點名與編輯（教練職員、管理員）。取消的活動不能回覆、點名，但教練仍可編輯（恢復或刪除）。 */
export function eventActions(e: ClubEvent, me: MyContext, now: Date): { canReply: boolean; canCheckIn: boolean; canEdit: boolean } {
  const coach = canCoach(me.role);
  if (e.cancelled) return { canReply: false, canCheckIn: false, canEdit: coach };
  const over = new Date(e.endsAt ?? e.startsAt).getTime() <= now.getTime();
  return {
    canReply: !over && repliers(e, me).length > 0,
    canCheckIn: coach,
    canEdit: coach,
  };
}
