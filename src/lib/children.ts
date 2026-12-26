import type { ChildPick, ChildRequest, LinkRelation, MyContext, Player } from '@/data/types';
import { rosterChoices } from '@/lib/members';

export type ChildForm = {
  /** pick：從全俱樂部名單選；type：名單上沒有，自己選球隊並輸入名字。 */
  mode: 'pick' | 'type';
  player: Player | null;
  teamId: string | null;
  firstName: string;
  lastName: string;
};

/** 連結球員表單 → 要送出的請求，或要顯示的錯誤。從名單選時用那位球員所在的球隊。 */
export function childRequestInput(
  form: ChildForm,
): { ok: true; value: { teamId: string; pick: ChildPick } } | { ok: false; error: 'pickOrType' | 'teamRequired' | 'nameRequired' } {
  if (form.mode === 'pick') {
    return form.player ? { ok: true, value: { teamId: form.player.teamId, pick: { playerId: form.player.id } } } : { ok: false, error: 'pickOrType' };
  }
  if (!form.teamId) return { ok: false, error: 'teamRequired' };
  const firstName = form.firstName.trim();
  if (!firstName) return { ok: false, error: 'nameRequired' };
  return { ok: true, value: { teamId: form.teamId, pick: { firstName, lastName: form.lastName.trim() } } };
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
  const plain = (s: string) => s.toLowerCase().replace(/\s+/g, '');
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
};

/** 連結球員與核准時資料庫錯誤的翻譯鍵；不認得的回傳 null。 */
export function childErrorKey(message: string): string | null {
  const hit = Object.keys(CHILD_ERRORS).find((k) => message.includes(k));
  return hit ? CHILD_ERRORS[hit] : null;
}
