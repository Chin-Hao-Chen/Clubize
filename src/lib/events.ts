import { supabase } from '@/lib/supabase';
import { must } from '@/lib/use-load';

export type EventKind = 'practice' | 'game' | 'other';
export type Rsvp = 'yes' | 'no' | 'maybe';

export type EventRow = {
  id: string;
  club_id: string;
  kind: EventKind;
  title: string;
  starts_at: string;
  ends_at: string | null;
  cancelled_at: string | null;
  notes: string | null;
  series_id: string | null;
  roll_taken_at: string | null;
  venue: { id: string; name: string } | null;
  event_teams: { team_id: string; teams: { name: string } | null }[];
  game_id: string | null;
  game: EventGame | null;
  meet_at?: string | null;
  meet_point?: string | null;
};

// 比賽活動連結的記分用比賽
export type EventGame = {
  id: string;
  status: 'scheduled' | 'live' | 'final' | 'cancelled';
  kind: 'official' | 'friendly';
  competition: string | null;
  home_team_id: string;
  away_team_id: string;
  home_score: number | null;
  away_score: number | null;
  home: { name: string } | null;
  away: { name: string } | null;
};

export type AttendanceRow = {
  event_id: string;
  player_id: string;
  rsvp: Rsvp | null;
  reason: string | null;
  checked_in: boolean;
};

// 我自己的球員資料或家長綁定的小孩，以及他們目前所在的球隊
export type MyPlayer = { id: string; name: string; teamIds: string[]; self: boolean };

export const EVENT_SELECT =
  'id, club_id, kind, title, starts_at, ends_at, meet_at, meet_point, cancelled_at, notes, series_id, roll_taken_at, venue:venues(id, name), event_teams(team_id, teams(name)), game_id, game:games(id, status, kind, competition, home_team_id, away_team_id, home_score, away_score, home:teams!games_home_team_id_fkey(name), away:teams!games_away_team_id_fkey(name))';

export async function loadEvents(clubId: string, fromIso: string, toIso: string): Promise<EventRow[]> {
  return must<EventRow[]>(
    supabase.from('events').select(EVENT_SELECT).eq('club_id', clubId).gte('starts_at', fromIso).lt('starts_at', toIso).order('starts_at'),
  );
}

export async function loadEvent(id: string): Promise<EventRow> {
  return must<EventRow>(supabase.from('events').select(EVENT_SELECT).eq('id', id).single());
}

export async function loadAttendance(eventIds: string[], playerIds?: string[]): Promise<AttendanceRow[]> {
  if (!eventIds.length || (playerIds && !playerIds.length)) return [];
  // 經由 event_attendance：成員看得到出席狀態，請假原因只有本人、家長與教練看得到
  const perEvent = await Promise.all(
    eventIds.map(async (id) => {
      const rows = await must<Omit<AttendanceRow, 'event_id'>[]>(supabase.rpc('event_attendance', { p_event_id: id }));
      return rows.map((r) => ({ ...r, event_id: id }));
    }),
  );
  const all = perEvent.flat();
  return playerIds ? all.filter((r) => playerIds.includes(r.player_id)) : all;
}

export async function rpc(name: string, args: Record<string, unknown>) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(error.message);
  return data as unknown;
}
