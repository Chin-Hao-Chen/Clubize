import { supabase } from '@/lib/supabase';
import { must } from '@/lib/use-load';

export type Team = { id: string; club_id: string; name: string; color: string | null };
export type RosterPlayer = { id: string; name: string; number: string | null; positions: string[]; bats?: string | null; throws?: string | null };

type RosterRow = {
  player_id: string;
  jersey_number: number | null;
  position: string | null;
};
type PlayerRow = { id: string; first_name: string; last_name: string; bats: string | null; throws: string | null };

export const byNumber = (a: RosterPlayer, b: RosterPlayer) =>
  Number(a.number ?? 999) - Number(b.number ?? 999) || a.name.localeCompare(b.name);

export const fullName = (p: { first_name: string; last_name: string }) => `${p.first_name} ${p.last_name}`.trim();

// 俱樂部自己的球隊（不含代管的訪客俱樂部球隊）
export async function loadTeams(clubId: string): Promise<Team[]> {
  return must<Team[]>(
    supabase.from('teams').select('id, club_id, name, color').eq('club_id', clubId).is('archived_at', null).order('name'),
  );
}

// 代管的訪客俱樂部的球隊：當作外部對手
export async function loadGuestTeams(clubId: string): Promise<Team[]> {
  const clubs = await must<{ id: string }[]>(supabase.from('clubs').select('id').eq('guest_of', clubId).eq('status', 'guest'));
  if (!clubs.length) return [];
  return must<Team[]>(
    supabase.from('teams').select('id, club_id, name, color').in('club_id', clubs.map((c) => c.id)).is('archived_at', null).order('name'),
  );
}

// 球隊目前的實際名單（套用轉隊規則後），照背號排
export async function loadRoster(teamId: string): Promise<RosterPlayer[]> {
  const rows = await must<RosterRow[]>(supabase.from('effective_rosters').select('player_id, jersey_number, position').eq('team_id', teamId));
  if (!rows.length) return [];
  const players = await must<PlayerRow[]>(
    supabase.from('players').select('id, first_name, last_name, bats, throws').in('id', rows.map((r) => r.player_id)),
  );
  const byId = new Map(players.map((p) => [p.id, p]));
  return rows
    .map((r) => {
      const p = byId.get(r.player_id);
      return {
        id: r.player_id,
        name: p ? fullName(p) : '',
        number: r.jersey_number === null ? null : String(r.jersey_number),
        positions: r.position ? r.position.split(',') : [],
        bats: p?.bats ?? null,
        throws: p?.throws ?? null,
      };
    })
    .sort(byNumber);
}
