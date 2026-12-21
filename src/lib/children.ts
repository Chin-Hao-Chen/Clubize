import type { ChildPick } from '@/data/types';

export type ChildForm = {
  teamId: string | null;
  /** pick：從名單選；type：名單上沒有，自己輸入名字。 */
  mode: 'pick' | 'type';
  playerId: string | null;
  firstName: string;
  lastName: string;
};

/** 新增小孩表單 → 要送出的請求，或要顯示的錯誤。 */
export function childRequestInput(
  form: ChildForm,
): { ok: true; value: { teamId: string; pick: ChildPick } } | { ok: false; error: 'pickOrType' | 'nameRequired' } {
  if (!form.teamId) return { ok: false, error: 'pickOrType' };
  if (form.mode === 'pick') {
    return form.playerId ? { ok: true, value: { teamId: form.teamId, pick: { playerId: form.playerId } } } : { ok: false, error: 'pickOrType' };
  }
  const firstName = form.firstName.trim();
  if (!firstName) return { ok: false, error: 'nameRequired' };
  return { ok: true, value: { teamId: form.teamId, pick: { firstName, lastName: form.lastName.trim() } } };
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
};

/** 新增小孩與核准時資料庫錯誤的翻譯鍵；不認得的回傳 null。 */
export function childErrorKey(message: string): string | null {
  const hit = Object.keys(CHILD_ERRORS).find((k) => message.includes(k));
  return hit ? CHILD_ERRORS[hit] : null;
}
