import { isForMe, loadAnnouncement, loadAnnouncements, type Announcement } from '@/lib/announcements';
import { signImages, uploadAnnouncementImage } from '@/lib/announcement-image';
import { loadAttendance, loadEvent, loadEvents, rpc, type EventRow } from '@/lib/events';
import { loadNotifications, markAllRead, markRead } from '@/lib/notifications';
import { canCoach, type Role } from '@/lib/roles';
import { supabase } from '@/lib/supabase';
import { must } from '@/lib/use-load';

import { rsvpToStatus, statusToRsvp, summarize, toClubEvent, toPost } from './mappers';
import type { ClubRepository, EventScope, PostFilter } from './repository';
import { myPlayers, type Bats, type Club, type ClubEvent, type EventInput, type MyContext, type Player, type PostInput, type RsvpStatus, type Team, type Throws, type Venue } from './types';

type RosterRow = {
  team_id: string;
  jersey_number: number | null;
  position: string | null;
  players: { id: string; first_name: string; last_name: string; bats: Bats | null; throws: Throws | null; user_id: string | null } | null;
};

const ROSTER_SELECT = 'team_id, jersey_number, position, players(id, first_name, last_name, bats, throws, user_id)';

function toPlayer(r: RosterRow): Player | null {
  if (!r.players) return null;
  const p = r.players;
  return {
    id: p.id,
    teamId: r.team_id,
    firstName: p.first_name,
    lastName: p.last_name,
    jerseyNumber: r.jersey_number === null ? null : String(r.jersey_number),
    position: r.position,
    bats: p.bats,
    throws: p.throws,
    userId: p.user_id,
  };
}

export type ClubInfo = { id: string; name: string; logoUrl: string | null; role: Role };

/** 對應新共享資料庫的資料存取。範圍是一個俱樂部、一位登入者。 */
export class SupabaseRepository implements ClubRepository {
  constructor(
    private club: ClubInfo,
    private userId: string,
    private displayName: string,
  ) {}

  get clubId() {
    return this.club.id;
  }

  get scope() {
    return `${this.userId}:${this.club.id}`;
  }

  async getClub(): Promise<Club> {
    return { ...this.club };
  }

  /** 每次都重讀（快取交給 React Query），下拉重新整理才看得到剛綁定的小孩。 */
  getMe(): Promise<MyContext> {
    return this.loadMe();
  }

  private async loadMe(): Promise<MyContext> {
    const guarded = await must<{ player_id: string }[]>(supabase.from('player_guardians').select('player_id').eq('user_id', this.userId));
    const teamIds = (await this.listTeams()).map((t) => t.id);
    const ids = guarded.map((g) => g.player_id);
    const own = await must<{ id: string }[]>(supabase.from('players').select('id').eq('user_id', this.userId));
    const all = [...new Set([...ids, ...own.map((p) => p.id)])];
    const rows = all.length && teamIds.length
      ? await must<RosterRow[]>(supabase.from('roster_memberships').select(ROSTER_SELECT).in('player_id', all).in('team_id', teamIds).is('end_date', null))
      : [];
    // 同一位球員在多隊時取第一隊
    const byId = new Map<string, Player>();
    for (const r of rows) {
      const p = toPlayer(r);
      if (p && !byId.has(p.id)) byId.set(p.id, p);
    }
    const ownIds = new Set(own.map((p) => p.id));
    const players = [...byId.values()];
    return {
      userId: this.userId,
      displayName: this.displayName,
      role: this.club.role,
      children: players.filter((p) => ids.includes(p.id)),
      ownPlayers: players.filter((p) => ownIds.has(p.id)),
    };
  }

  async listTeams(): Promise<Team[]> {
    const rows = await must<{ id: string; club_id: string; name: string; short_name: string | null; color: string | null; archived_at: string | null; roster_memberships: { count: number }[] }[]>(
      supabase
        .from('teams')
        .select('id, club_id, name, short_name, color, archived_at, roster_memberships(count)')
        .eq('club_id', this.clubId)
        .is('archived_at', null)
        .is('roster_memberships.end_date', null)
        .order('name'),
    );
    return rows.map((t) => ({
      id: t.id,
      clubId: t.club_id,
      name: t.name,
      shortName: t.short_name,
      color: t.color,
      archived: t.archived_at !== null,
      playerCount: t.roster_memberships[0]?.count ?? 0,
    }));
  }

  async getTeam(teamId: string): Promise<Team> {
    const t = (await this.listTeams()).find((x) => x.id === teamId);
    if (!t) throw new Error('team not found');
    return t;
  }

  async listPlayers(teamId: string): Promise<Player[]> {
    const rows = await must<RosterRow[]>(supabase.from('roster_memberships').select(ROSTER_SELECT).eq('team_id', teamId).is('end_date', null));
    return rows
      .map(toPlayer)
      .filter((p): p is Player => !!p)
      .sort((a, b) => Number(a.jerseyNumber ?? 999) - Number(b.jerseyNumber ?? 999) || a.firstName.localeCompare(b.firstName));
  }

  async getPlayer(playerId: string): Promise<Player> {
    const teamIds = (await this.listTeams()).map((t) => t.id);
    const rows = await must<RosterRow[]>(
      supabase.from('roster_memberships').select(ROSTER_SELECT).eq('player_id', playerId).in('team_id', teamIds).is('end_date', null).limit(1),
    );
    const p = rows[0] && toPlayer(rows[0]);
    if (!p) throw new Error('player not found');
    return p;
  }

  async listEvents(scope: EventScope, opts: { from: string; to: string }): Promise<ClubEvent[]> {
    const events = (await loadEvents(this.clubId, opts.from, opts.to)).map(toClubEvent);
    if (scope.kind === 'team') return events.filter((e) => e.teamIds.includes(scope.teamId));
    if (scope.kind === 'mine') {
      const me = await this.getMe();
      if (canCoach(me.role)) return events;
      const mine = new Set(myPlayers(me).map((p) => p.teamId));
      return events.filter((e) => e.teamIds.length === 0 || e.teamIds.some((t) => mine.has(t)));
    }
    return events;
  }

  async getEvent(eventId: string): Promise<ClubEvent> {
    return toClubEvent(await loadEvent(eventId));
  }

  async listAttendance(eventId: string) {
    const rows = await loadAttendance([eventId]);
    return rows.map((r) => ({ eventId: r.event_id, playerId: r.player_id, status: rsvpToStatus(r.rsvp), reason: r.reason, checkedIn: r.checked_in }));
  }

  async getAttendanceSummary(eventId: string) {
    const e = await this.getEvent(eventId);
    const roster = e.teamIds.length
      ? await must<{ player_id: string }[]>(supabase.from('roster_memberships').select('player_id').in('team_id', e.teamIds).is('end_date', null))
      : [];
    return summarize(await this.listAttendance(eventId), [...new Set(roster.map((r) => r.player_id))]);
  }

  async setRsvp(eventId: string, playerId: string, status: RsvpStatus, reason: string | null) {
    await rpc('set_rsvp', { p_event_id: eventId, p_player_id: playerId, p_rsvp: statusToRsvp(status), p_reason: status === 'absent' ? reason : null });
  }

  async setCheckIn(eventId: string, playerId: string, present: boolean) {
    await rpc('set_check_in', { p_event_id: eventId, p_player_id: playerId, p_present: present });
  }

  private minutes(i: EventInput): number | null {
    return i.endsAt ? Math.round((Date.parse(i.endsAt) - Date.parse(i.startsAt)) / 60000) : null;
  }

  private async saveMeet(eventId: string, i: EventInput) {
    await rpc('set_event_meet', { p_event_id: eventId, p_meet_at: i.meetAt, p_meet_point: i.meetPoint });
  }

  async createEvent(i: EventInput): Promise<string> {
    const ids = (await rpc('create_events', {
      p_club_id: this.clubId,
      p_kind: i.kind,
      p_title: i.title,
      p_team_ids: i.teamIds,
      p_starts: [i.startsAt],
      p_minutes: this.minutes(i),
      p_venue_id: i.venueId,
      p_notes: null,
    })) as string[];
    // 活動已建立：集合時間存不進去也回傳 id，免得使用者再按一次儲存建立重複的活動
    if (i.meetAt || i.meetPoint) await this.saveMeet(ids[0], i).catch(() => undefined);
    return ids[0];
  }

  async updateEvent(eventId: string, i: EventInput) {
    const prev: EventRow = await loadEvent(eventId);
    // 先清掉舊的集合時間：活動提前時，舊集合時間會晚於新開始時間而違反資料庫檢查
    if (prev.meet_at) await rpc('set_event_meet', { p_event_id: eventId, p_meet_at: null, p_meet_point: prev.meet_point ?? null });
    await rpc('update_event', {
      p_event_id: eventId,
      p_kind: i.kind,
      p_title: i.title,
      p_team_ids: i.teamIds,
      p_starts_at: i.startsAt,
      p_ends_at: i.endsAt,
      p_venue_id: i.venueId,
      p_notes: prev.notes,
    });
    await this.saveMeet(eventId, i);
  }

  async setEventCancelled(eventId: string, cancelled: boolean) {
    await rpc('set_event_cancelled', { p_event_id: eventId, p_cancelled: cancelled });
  }

  async deleteEvent(eventId: string) {
    await must(supabase.from('events').delete().eq('id', eventId));
  }

  async listVenues(): Promise<Venue[]> {
    return must<Venue[]>(supabase.from('venues').select('id, name, address').eq('club_id', this.clubId).order('name'));
  }

  private async withImages(list: Announcement[]) {
    const images = await signImages(list.map((a) => a.image_path)).catch(() => ({}) as Record<string, string>);
    return list.map((a) => toPost(a, a.image_path ? (images[a.image_path] ?? null) : null));
  }

  async listPosts(filter: PostFilter, opts?: { limit?: number }) {
    let list = await loadAnnouncements(this.clubId, filter === 'all' ? (opts?.limit ?? 100) : 100);
    if (filter === 'club') list = list.filter((a) => !a.announcement_teams.length);
    if (filter === 'mine') {
      const me = await this.getMe();
      const mine = myPlayers(me).map((p) => ({ id: p.id, name: p.firstName, teamIds: [p.teamId], self: false }));
      list = list.filter((a) => isForMe(a, mine, canCoach(me.role)));
    }
    return this.withImages(list.slice(0, opts?.limit ?? list.length));
  }

  async getPost(postId: string) {
    return (await this.withImages([await loadAnnouncement(postId)]))[0];
  }

  async savePost(postId: string | null, i: PostInput): Promise<string> {
    return (await rpc('save_announcement', {
      p_id: postId,
      p_club_id: this.clubId,
      p_title: i.title.trim(),
      p_body: i.body,
      p_pinned: i.pinned,
      p_team_ids: i.teamIds,
      p_image_path: i.imagePath,
    })) as string;
  }

  async deletePost(postId: string) {
    await must(supabase.from('announcements').delete().eq('id', postId));
  }

  async uploadPostImage(localUri: string) {
    const path = await uploadAnnouncementImage(this.clubId, localUri);
    const urls = await signImages([path]);
    return { path, url: urls[path] ?? localUri };
  }

  listNotifications() {
    return loadNotifications(this.clubId);
  }

  async markNotificationRead(id: string) {
    await markRead([id]);
  }

  async markAllNotificationsRead() {
    await markAllRead(this.clubId);
  }
}
