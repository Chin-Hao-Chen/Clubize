import type { GuardianLink, LinkedPlayer } from '@/lib/relations';
import { supabase } from '@/lib/supabase';
import { fullName } from '@/lib/teams';
import { must } from '@/lib/use-load';

// 俱樂部名單要顯示的關係（誰是哪位球員本人、誰是哪些小孩的家長）
export async function loadMemberLinks(clubId: string): Promise<{ players: LinkedPlayer[]; guardians: GuardianLink[] }> {
  const links = await must<{ user_id: string; player_id: string; kind: 'self' | 'guardian' }[]>(supabase.rpc('club_member_links', { p_club_id: clubId }));
  const ids = [...new Set(links.map((l) => l.player_id))];
  const rows = ids.length
    ? await must<{ id: string; first_name: string; last_name: string }[]>(supabase.from('players').select('id, first_name, last_name').in('id', ids))
    : [];
  const name = new Map(rows.map((r) => [r.id, fullName(r)]));
  const selfOf = new Map(links.filter((l) => l.kind === 'self').map((l) => [l.player_id, l.user_id]));
  return {
    players: ids.map((id) => ({ id, name: name.get(id) ?? '—', user_id: selfOf.get(id) ?? null })),
    guardians: links.filter((l) => l.kind === 'guardian').map((l) => ({ player_id: l.player_id, user_id: l.user_id })),
  };
}

// 球員頁的綁定動作（權限由資料庫函式檢查）
export const linkPlayerUser = (playerId: string, userId: string | null) =>
  supabase.rpc('link_player_user', { p_player_id: playerId, p_user_id: userId });
export const addGuardian = (playerId: string, userId: string) => supabase.rpc('add_guardian', { p_player_id: playerId, p_user_id: userId });
export const removeGuardian = (playerId: string, userId: string) => supabase.rpc('remove_guardian', { p_player_id: playerId, p_user_id: userId });
export const unlinkMe = (playerId: string) => supabase.rpc('unlink_me', { p_player_id: playerId });
