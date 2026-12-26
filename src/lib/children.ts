import type { ChildRequest, LinkRelation, MyContext, Player } from '@/data/types';
import { rosterChoices } from '@/lib/members';

const plain = (s: string) => s.toLowerCase().replace(/\s+/g, '');

/** 俱樂部裡同名的球員（不分大小寫、空格與姓名順序），新建前先提示，避免同一個人建兩次。 */
export function sameName(players: Player[], firstName: string, lastName: string): Player[] {
  const name = plain(firstName + lastName);
  if (!name) return [];
  return rosterChoices(players).filter((p) => plain(p.firstName + p.lastName) === name || plain(p.lastName + p.firstName) === name);
}

/** 能不能申請「球員本人」：還沒有本人、也沒有待核准的本人請求。資料還沒載入時先不顯示。 */
export function canAddSelf(me: Pick<MyContext, 'userId' | 'ownPlayers'> | undefined, requests: ChildRequest[] | undefined): boolean {
  if (!me || !requests || me.ownPlayers.length) return false;
  return !requests.some((r) => r.relation === 'self' && r.status === 'pending' && r.requestedBy === me.userId);
}

/** 可以選的球員，依搜尋文字過濾；已經綁定的照樣列出但標記起來，免得使用者以為名單上沒有。 */
export function playerOptions(
  players: Player[],
  me: Pick<MyContext, 'children' | 'ownPlayers'>,
  relation: LinkRelation,
  query: string,
): { player: Player; linked: boolean }[] {
  const mine = new Set([...me.ownPlayers, ...me.children].map((p) => p.id));
  const q = plain(query);
  return rosterChoices(players)
    .filter((p) => plain(p.firstName + p.lastName).includes(q) || plain(p.lastName + p.firstName).includes(q))
    .map((player) => ({ player, linked: relation === 'self' ? player.userId !== null : mine.has(player.id) }));
}

/** 帳號相關錯誤的翻譯鍵；不認得的錯誤回傳 null，照原文顯示。 */
export function accountErrorKey(message: string): string | null {
  return /last admin/.test(message) ? 'me.deleteLastAdmin' : null;
}

const CHILD_ERRORS: Record<string, string> = {
  'team archived': 'requests.teamArchived',
  'requester left': 'requests.requesterLeft',
  'already decided': 'requests.alreadyDecided',
  'already linked': 'addChild.alreadyLinked',
  'not on team': 'addChild.notOnTeam',
  'player taken': 'addChild.playerTaken',
  'already player': 'addChild.alreadyPlayer',
  'self pending': 'addChild.selfPending',
  'not in club': 'addChild.notInClub',
  'not linked': 'requests.notLinked',
  'already on team': 'join.alreadyOnTeam',
};

/** 連結球員與核准時資料庫錯誤的翻譯鍵；不認得的回傳 null。 */
export function childErrorKey(message: string): string | null {
  const hit = Object.keys(CHILD_ERRORS).find((k) => message.includes(k));
  return hit ? CHILD_ERRORS[hit] : null;
}
