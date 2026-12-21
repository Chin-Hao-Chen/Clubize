import { myPlayers, type ClubEvent, type MyContext } from '@/data/types';
import { canCoach } from '@/lib/roles';

/** 這個人在這個活動上能做什麼：回覆出席（自己或小孩在活動的球隊上、活動未結束）、點名與編輯（教練職員、管理員）。取消的活動不能回覆、點名，但教練仍可編輯（恢復或刪除）。 */
export function eventActions(e: ClubEvent, me: MyContext, now: Date): { canReply: boolean; canCheckIn: boolean; canEdit: boolean } {
  const coach = canCoach(me.role);
  if (e.cancelled) return { canReply: false, canCheckIn: false, canEdit: coach };
  const over = new Date(e.endsAt ?? e.startsAt).getTime() <= now.getTime();
  return {
    canReply: !over && myPlayers(me).some((p) => p.teamIds.some((t) => e.teamIds.includes(t))),
    canCheckIn: coach,
    canEdit: coach,
  };
}
