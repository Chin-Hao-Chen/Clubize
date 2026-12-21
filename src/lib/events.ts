import { supabase } from '@/lib/supabase';
import { fullName } from '@/lib/teams';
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

export const KIND_ICON = { practice: 'fitness-outline', game: 'baseball-outline', other: 'calendar-outline' } as const;

export async function loadEvents(clubId: string, fromIso: string, toIso: string): Promise<EventRow[]> {
  return must<EventRow[]>(
    supabase.from('events').select(EVENT_SELECT).eq('club_id', clubId).gte('starts_at', fromIso).lt('starts_at', toIso).order('starts_at'),
  );
}

export async function loadEvent(id: string): Promise<EventRow> {
  return must<EventRow>(supabase.from('events').select(EVENT_SELECT).eq('id', id).single());
}

export async function loadMyPlayers(userId: string): Promise<MyPlayer[]> {
  const guarded = await must<{ player_id: string }[]>(supabase.from('player_guardians').select('player_id').eq('user_id', userId));
  const ids = guarded.map((g) => g.player_id);
  const filter = ids.length ? `user_id.eq.${userId},id.in.(${ids.join(',')})` : `user_id.eq.${userId}`;
  const players = await must<{ id: string; first_name: string; last_name: string; user_id: string | null }[]>(
    supabase.from('players').select('id, first_name, last_name, user_id').or(filter),
  );
  if (!players.length) return [];
  const rosters = await must<{ player_id: string; team_id: string }[]>(
    supabase.from('effective_rosters').select('player_id, team_id').in('player_id', players.map((p) => p.id)),
  );
  return players.map((p) => ({ id: p.id, name: fullName(p), self: p.user_id === userId, teamIds: rosters.filter((r) => r.player_id === p.id).map((r) => r.team_id) }));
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

// 這個活動跟我有關的球員（活動球隊裡有我或我的小孩）
export function playersInEvent(e: EventRow, mine: MyPlayer[]): MyPlayer[] {
  const teams = new Set(e.event_teams.map((x) => x.team_id));
  return mine.filter((p) => p.teamIds.some((t) => teams.has(t)));
}

export function teamNames(e: EventRow): string {
  return e.event_teams
    .map((x) => x.teams?.name)
    .filter(Boolean)
    .join(' · ');
}

// 時間：「週六 12/20 18:00–19:30」
export function formatEventTime(e: Pick<EventRow, 'starts_at' | 'ends_at'>, locale: string): string {
  const s = new Date(e.starts_at);
  const day = s.toLocaleDateString(locale, { weekday: 'short', month: 'numeric', day: 'numeric' });
  const hm = (d: Date) => d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  return `${day} ${hm(s)}${e.ends_at ? `–${hm(new Date(e.ends_at))}` : ''}`;
}

export async function rpc(name: string, args: Record<string, unknown>) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(error.message);
  return data as unknown;
}

// 從比賽找出我方球隊、對手和主客場（ourTeamIds＝這個俱樂部的球隊）
export function gameSide(
  g: Pick<EventGame, 'home_team_id' | 'away_team_id'>,
  ourTeamIds: string[],
): { teamId: string; opponentId: string; weAre: 'home' | 'away' } | null {
  if (ourTeamIds.includes(g.home_team_id)) return { teamId: g.home_team_id, opponentId: g.away_team_id, weAre: 'home' };
  if (ourTeamIds.includes(g.away_team_id)) return { teamId: g.away_team_id, opponentId: g.home_team_id, weAre: 'away' };
  return null;
}
