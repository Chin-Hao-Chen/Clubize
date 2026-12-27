import { isForMe, loadAnnouncement, loadAnnouncements, type Announcement } from '@/lib/announcements';
import { signImages, uploadAnnouncementImage } from '@/lib/announcement-image';
import { loadAttendance, loadEvent, loadEvents, rpc, type EventRow } from '@/lib/events';
import { GAME_LIST_SELECT, toGameListItem, type GameListRow } from '@/lib/games-list';
import { toSeasonStats } from '@/lib/player-stats';
import type { StatRow } from '@/lib/scoring/totals';
import { loadNotifications, markAllRead, markRead } from '@/lib/notifications';
import { canCoach, type Role } from '@/lib/roles';
import { supabase } from '@/lib/supabase';
import { loadGuestTeams, loadTeams } from '@/lib/teams';
import { must } from '@/lib/use-load';

import { attendingIds, rsvpToStatus, statusToRsvp, summarize, toClubEvent, toPost } from './mappers';
import { hasTeam } from '@/lib/schedule';
import type { ClubRepository, EventScope, PostFilter } from './repository';
import { myPlayers, type Bats, type ChildRequest, type Member, type NewPlayerInput, type Club, type ClubEvent, type EventInput, type GameListItem, type LinkRelation, type MyContext, type MyRead, type Player, type PlayerName, type PostInput, type Reader, type RosterEntry, type RsvpStatus, type SeasonStats, type Team, type TeamJoin, type Throws, type Venue } from './types';

type PlayerRow = { id: string; first_name: string; last_name: string; bats: Bats | null; throws: Throws | null; user_id: string | null };

type RosterRow = {
  team_id: string;
  jersey_number: number | null;
  position: string | null;
  players: PlayerRow | null;
};

const ROSTER_SELECT = 'team_id, jersey_number, position, players(id, first_name, last_name, bats, throws, user_id)';

function toPlayer(r: RosterRow): Player | null {
  if (!r.players) return null;
  const p = r.players;
  return {
    id: p.id,
    teamId: r.team_id,
    teamIds: [r.team_id],
    firstName: p.first_name,
    lastName: p.last_name,
    jerseyNumber: r.jersey_number === null ? null : String(r.jersey_number),
    position: r.position,
    bats: p.bats,
    throws: p.throws,
    userId: p.user_id,
  };
}

/** 同一位球員的多筆名單合成一筆，teamIds 列出所有球隊（teamId 是第一隊）。 */
/** 還沒有球隊的球員。 */
const teamlessPlayer = (p: PlayerRow): Player => ({
  id: p.id, teamId: null, teamIds: [], firstName: p.first_name, lastName: p.last_name,
  jerseyNumber: null, position: null, bats: p.bats, throws: p.throws, userId: p.user_id,
});

function mergeRosterRows(rows: RosterRow[]): Player[] {
  const byId = new Map<string, Player>();
  for (const r of rows) {
    const p = toPlayer(r);
    if (!p) continue;
    const prev = byId.get(p.id);
    if (prev) prev.teamIds.push(r.team_id);
    else byId.set(p.id, p);
  }
  return [...byId.values()];
}

const STAT_PAGE = 1000;

export type ClubInfo = { id: string; name: string; logoUrl: string | null; role: Role; description?: string | null };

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
    const ownIds = new Set(own.map((p) => p.id));
    const players = mergeRosterRows(rows);
    // 有連結但不在任何球隊上的球員
    const onTeam = new Set(players.map((p) => p.id));
    if (all.some((id) => !onTeam.has(id))) players.push(...(await this.listTeamless()).filter((p) => all.includes(p.id)));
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

  private async listTeamless(): Promise<Player[]> {
    return (((await rpc('club_teamless_players', { p_club_id: this.clubId })) as PlayerRow[] | null) ?? []).map(teamlessPlayer);
  }

  async listClubPlayers(): Promise<Player[]> {
    const teamIds = (await this.listTeams()).map((t) => t.id);
    const [rows, teamless] = await Promise.all([
      teamIds.length ? must<RosterRow[]>(supabase.from('roster_memberships').select(ROSTER_SELECT).in('team_id', teamIds).is('end_date', null)) : [],
      this.listTeamless(),
    ]);
    return [...mergeRosterRows(rows), ...teamless];
  }

  async getPlayer(playerId: string): Promise<Player> {
    const teamIds = (await this.listTeams()).map((t) => t.id);
    const rows = await must<RosterRow[]>(
      supabase.from('roster_memberships').select(ROSTER_SELECT).eq('player_id', playerId).in('team_id', teamIds).is('end_date', null),
    );
    const p = mergeRosterRows(rows)[0] ?? (await this.listTeamless()).find((x) => x.id === playerId);
    if (!p) throw new Error('player not found');
    return p;
  }

  async listEvents(scope: EventScope, opts: { from: string; to: string }): Promise<ClubEvent[]> {
    const events = (await loadEvents(this.clubId, opts.from, opts.to)).map(toClubEvent);
    if (scope.kind === 'team') return events.filter((e) => e.teamIds.includes(scope.teamId));
    if (scope.kind === 'mine') {
      const me = await this.getMe();
      if (canCoach(me.role) || !hasTeam(me)) return events;
      const mine = new Set(myPlayers(me).flatMap((p) => p.teamIds));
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
    const rows = await this.listAttendance(eventId);
    return summarize(rows, attendingIds(e.kind, roster.map((r) => r.player_id), rows));
  }

  async setRsvp(eventId: string, playerId: string, status: RsvpStatus, reason: string | null) {
    await rpc('set_rsvp', { p_event_id: eventId, p_player_id: playerId, p_rsvp: statusToRsvp(status), p_reason: status === 'absent' ? reason : null });
  }

  /**
   * 點名一位球員：存成整場的點名紀錄（save_roll），活動會標記為「已點名」，
   * 名單在當下固定，才會算進出席率。
   */
  async setCheckIn(eventId: string, playerId: string, present: boolean) {
    // 一次只存一筆：教練連續點好幾位時，後一筆會讀到前一筆存好的結果，不會互相蓋掉
    const run = this.rollQueue.then(() => this.saveCheckIn(eventId, playerId, present));
    this.rollQueue = run.catch(() => undefined);
    return run;
  }

  private rollQueue: Promise<unknown> = Promise.resolve();

  private async saveCheckIn(eventId: string, playerId: string, present: boolean) {
    const e = await this.getEvent(eventId);
    const roster = e.teamIds.length
      ? await must<{ player_id: string }[]>(supabase.from('effective_rosters').select('player_id').in('team_id', e.teamIds))
      : [];
    // 只留現在點名名單上的人：已離隊的球員會讓整筆點名被資料庫拒絕
    const rows = await this.listAttendance(eventId);
    const onRoll = new Set(attendingIds(e.kind, roster.map((r) => r.player_id), rows));
    const now = new Set(rows.filter((a) => a.checkedIn && onRoll.has(a.playerId)).map((a) => a.playerId));
    if (present) now.add(playerId);
    else now.delete(playerId);
    await rpc('save_roll', { p_event_id: eventId, p_present: [...now] });
  }

  private minutes(i: EventInput): number | null {
    return i.endsAt ? Math.round((Date.parse(i.endsAt) - Date.parse(i.startsAt)) / 60000) : null;
  }

  private async saveMeet(eventId: string, i: EventInput) {
    await rpc('set_event_meet', { p_event_id: eventId, p_meet_at: i.meetAt, p_meet_point: i.meetPoint });
  }

  /** 建立活動；starts 給多個時間就是每週重複，一次建好。回傳第一個活動的 id。 */
  async createEvent(i: EventInput, starts: string[] = [i.startsAt]): Promise<string> {
    if (i.kind === 'game' && i.game) return this.saveGame(null, i);
    const ids = (await rpc('create_events', {
      p_club_id: this.clubId,
      p_kind: i.kind,
      p_title: i.title,
      p_team_ids: i.teamIds,
      p_starts: starts,
      p_minutes: this.minutes(i),
      p_venue_id: i.venueId,
      p_notes: i.notes,
    })) as string[];
    // 活動已建立：集合時間存不進去也回傳 id，免得使用者再按一次儲存建立重複的活動
    if (i.meetAt || i.meetPoint) {
      const offset = i.meetAt ? Date.parse(i.startsAt) - Date.parse(i.meetAt) : null;
      for (const [k, id] of ids.entries()) {
        const meetAt = offset === null ? null : new Date(Date.parse(starts[k] ?? i.startsAt) - offset).toISOString();
        await this.saveMeet(id, { ...i, meetAt }).catch(() => undefined);
      }
    }
    return ids[0];
  }

  async updateEvent(eventId: string, i: EventInput) {
    if (i.kind === 'game' && i.game) {
      await this.saveGame(eventId, i);
      return;
    }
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
      p_notes: i.notes,
    });
    await this.saveMeet(eventId, i);
  }

  /** 比賽活動：新對手先建訪客俱樂部與球隊，再用 save_game_event 一次存活動與比賽。 */
  private async saveGame(eventId: string | null, i: EventInput): Promise<string> {
    const g = i.game!;
    let opponentId = g.opponentId;
    if (!opponentId) {
      const name = g.opponentName.trim();
      const guestClub = (await rpc('create_guest_club', { p_name: name, p_for_club: this.clubId })) as string;
      opponentId = (await rpc('create_team', { p_club_id: guestClub, p_name: name, p_short_name: null, p_color: null })) as string;
    }
    // 先清掉舊的集合時間（比賽提前時舊集合時間會晚於新開始時間）；存比賽失敗就放回去
    const prev: EventRow | null = eventId ? await loadEvent(eventId) : null;
    if (eventId && prev?.meet_at) await rpc('set_event_meet', { p_event_id: eventId, p_meet_at: null, p_meet_point: prev.meet_point ?? null });
    const save = rpc('save_game_event', {
      p_event_id: eventId,
      p_club_id: this.clubId,
      p_team_id: i.teamIds[0] ?? null,
      p_opponent_id: opponentId,
      p_we_are: g.weAre,
      p_kind: g.gameKind,
      p_competition: g.gameKind === 'official' ? g.competition : null,
      p_title: i.title,
      p_starts_at: i.startsAt,
      p_ends_at: i.endsAt,
      p_venue_id: i.venueId,
      p_notes: i.notes,
    });
    let id: string;
    try {
      id = (await save) as string;
    } catch (e) {
      if (eventId && prev?.meet_at) await rpc('set_event_meet', { p_event_id: eventId, p_meet_at: prev.meet_at, p_meet_point: prev.meet_point ?? null }).catch(() => undefined);
      throw e;
    }
    // 修改時集合時間存不進去要告訴使用者；新增時比賽已建立，回傳 id 免得再按一次建立重複的比賽
    if (eventId) await this.saveMeet(id, i);
    else if (i.meetAt || i.meetPoint) await this.saveMeet(id, i).catch(() => undefined);
    return id;
  }

  async getPlayerStats(playerId: string): Promise<SeasonStats[]> {
    return toSeasonStats(await must<StatRow[]>(supabase.from('player_season_stats').select('stat, total, year').eq('player_id', playerId)));
  }

  async listPlayerStats(playerIds: string[]): Promise<Record<string, SeasonStats[]>> {
    // 球員 id 會放進網址，一次太多會超過長度上限
    const groups = Array.from({ length: Math.ceil(playerIds.length / 100) }, (_, i) => playerIds.slice(i * 100, (i + 1) * 100));
    const rows = (await Promise.all(groups.map((ids) => this.readStatRows(ids)))).flat();
    const byPlayer = new Map<string, StatRow[]>();
    for (const r of rows) {
      const list = byPlayer.get(r.player_id);
      if (list) list.push(r);
      else byPlayer.set(r.player_id, [r]);
    }
    return Object.fromEntries([...byPlayer].map(([id, list]) => [id, toSeasonStats(list)]));
  }

  /** 伺服器一次最多回 1000 列，成績多時要一頁一頁讀完；排序固定，換頁才不會漏掉或重複。 */
  private async readStatRows(playerIds: string[]) {
    const all: (StatRow & { player_id: string })[] = [];
    for (;;) {
      const page = await must<typeof all>(
        supabase
          .from('player_season_stats')
          .select('player_id, stat, total, year')
          .in('player_id', playerIds)
          .order('player_id').order('year').order('kind').order('season_id').order('competition').order('stat')
          .range(all.length, all.length + STAT_PAGE - 1),
      );
      all.push(...page);
      if (page.length < STAT_PAGE) return all;
    }
  }

  async listGuestTeams(): Promise<{ id: string; name: string }[]> {
    return (await loadGuestTeams(this.clubId)).map((t) => ({ id: t.id, name: t.name }));
  }

  async listGames(): Promise<GameListItem[]> {
    const teams = await loadTeams(this.clubId);
    if (!teams.length) return [];
    const ids = teams.map((x) => x.id).join(',');
    const rows = await must<GameListRow[]>(
      supabase.from('games').select(GAME_LIST_SELECT).or(`home_team_id.in.(${ids}),away_team_id.in.(${ids})`).neq('status', 'cancelled').order('starts_at', { ascending: false }).limit(100),
    );
    return rows.map(toGameListItem);
  }

  async listLiveGames(): Promise<GameListItem[]> {
    const teams = await loadTeams(this.clubId);
    if (!teams.length) return [];
    const ids = teams.map((x) => x.id).join(',');
    const rows = await must<GameListRow[]>(
      supabase.from('games').select(GAME_LIST_SELECT).or(`home_team_id.in.(${ids}),away_team_id.in.(${ids})`).eq('status', 'live').order('starts_at', { ascending: false }).limit(20),
    );
    // 有記錄完成的比賽，在選定正式比分前資料庫仍是 live，這裡一併排除
    return rows.map(toGameListItem).filter((g) => g.status === 'live');
  }

  async setEventCancelled(eventId: string, cancelled: boolean) {
    await rpc('set_event_cancelled', { p_event_id: eventId, p_cancelled: cancelled });
  }

  async deleteEvent(eventId: string) {
    await must(supabase.from('events').delete().eq('id', eventId));
  }

  async createVenue(name: string): Promise<string> {
    const v = await must<{ id: string }>(supabase.from('venues').insert({ club_id: this.clubId, name: name.trim() }).select('id').single());
    return v.id;
  }

  async createTeam(name: string): Promise<string> {
    return (await rpc('create_team', { p_club_id: this.clubId, p_name: name.trim(), p_short_name: null, p_color: null })) as string;
  }

  async setTeamShortName(teamId: string, shortName: string | null): Promise<void> {
    await rpc('set_team_short_name', { p_team_id: teamId, p_short_name: shortName });
  }

  async getAttendanceRate(playerId: string, year: number) {
    const rows = await must<{ expected: number; present: number }[]>(
      supabase.from('player_attendance').select('expected, present').eq('player_id', playerId).eq('year', year),
    );
    return rows.reduce((a, r) => ({ expected: a.expected + r.expected, present: a.present + r.present }), { expected: 0, present: 0 });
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
      const mine = myPlayers(me).map((p) => ({ id: p.id, name: p.firstName, teamIds: p.teamIds, self: false }));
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
      p_needs_ack: i.needsAck,
    })) as string;
  }

  async listMyReads(): Promise<MyRead[]> {
    const rows = (await rpc('my_announcement_reads', { p_club_id: this.clubId })) as { announcement_id: string; title: string; read_at: string | null }[] | null;
    return (rows ?? []).map((r) => ({ postId: r.announcement_id, title: r.title, readAt: r.read_at }));
  }

  async confirmRead(postId: string) {
    await rpc('confirm_announcement_read', { p_id: postId });
  }

  async getReadReport(postId: string): Promise<Reader[]> {
    const rows = (await rpc('announcement_read_report', { p_id: postId })) as { user_id: string; name: string; read_at: string | null }[] | null;
    return (rows ?? []).map((r) => ({ userId: r.user_id, name: r.name, readAt: r.read_at }));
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

  // ---------- 成員與角色（權限由資料庫函式檢查） ----------
  async listMembers(): Promise<Member[]> {
    const rows = await must<{ user_id: string; role: Role; title: string | null }[]>(
      supabase.from('club_members').select('user_id, role, title').eq('club_id', this.clubId),
    );
    const ids = rows.map((r) => r.user_id);
    const names = ids.length
      ? await must<{ user_id: string; display_name: string }[]>(supabase.from('profiles').select('user_id, display_name').in('user_id', ids))
      : [];
    const links = await must<{ user_id: string; player_id: string; kind: 'self' | 'guardian' }[]>(supabase.rpc('club_member_links', { p_club_id: this.clubId }));
    const name = new Map(names.map((n) => [n.user_id, n.display_name]));
    return rows.map((r) => ({
      userId: r.user_id,
      name: name.get(r.user_id) ?? '—',
      role: r.role,
      title: r.title,
      playerIds: links.filter((l) => l.user_id === r.user_id && l.kind === 'self').map((l) => l.player_id),
      childIds: links.filter((l) => l.user_id === r.user_id && l.kind === 'guardian').map((l) => l.player_id),
    }));
  }
  async setMemberRole(userId: string, role: Role) {
    await rpc('set_member_role', { p_club_id: this.clubId, p_user_id: userId, p_role: role });
  }
  async setMemberTitle(userId: string, title: string | null) {
    await rpc('set_member_title', { p_club_id: this.clubId, p_user_id: userId, p_title: title });
  }
  async removeMember(userId: string) {
    await rpc('remove_member', { p_club_id: this.clubId, p_user_id: userId });
  }
  async linkPlayerUser(playerId: string, userId: string | null) {
    await rpc('link_player_user', { p_player_id: playerId, p_user_id: userId });
  }
  async addGuardian(playerId: string, userId: string) {
    await rpc('add_guardian', { p_player_id: playerId, p_user_id: userId });
  }
  async removeGuardian(playerId: string, userId: string) {
    await rpc('remove_guardian', { p_player_id: playerId, p_user_id: userId });
  }
  async unlinkMe(playerId: string) {
    await rpc('unlink_me', { p_player_id: playerId });
  }
  async listTeamStaff(teamId: string): Promise<{ userId: string; name: string }[]> {
    const rows = await must<{ user_id: string }[]>(supabase.from('team_staff').select('user_id').eq('team_id', teamId));
    const ids = rows.map((r) => r.user_id);
    // 一般成員讀不到成員名單，但讀得到同俱樂部的 profiles。
    const names = ids.length
      ? await must<{ user_id: string; display_name: string }[]>(supabase.from('profiles').select('user_id, display_name').in('user_id', ids))
      : [];
    return ids.map((id) => ({ userId: id, name: names.find((n) => n.user_id === id)?.display_name ?? '' }));
  }
  async listStaffTeams(userId: string): Promise<string[]> {
    const rows = await must<{ team_id: string }[]>(supabase.from('team_staff').select('team_id').eq('user_id', userId));
    return rows.map((r) => r.team_id);
  }
  async setTeamStaff(teamId: string, userId: string, on: boolean) {
    await rpc('set_team_staff', { p_team_id: teamId, p_user_id: userId, p_on: on });
  }
  async addPlayer(teamId: string | null, i: NewPlayerInput): Promise<string> {
    if (!teamId) {
      return (await rpc('add_club_player', { p_club_id: this.clubId, p_first_name: i.firstName, p_last_name: i.lastName, p_bats: i.bats ?? null, p_throws: i.throws ?? null })) as string;
    }
    const id = (await rpc('add_player', {
      p_team_id: teamId, p_first_name: i.firstName, p_last_name: i.lastName, p_birth_year: null, p_bats: i.bats ?? null, p_throws: i.throws ?? null, p_jersey: i.jersey,
    })) as string;
    if (i.position) await this.saveNumberAndPosition(teamId, id, i.jersey, i.position);
    return id;
  }
  private async saveNumberAndPosition(teamId: string, playerId: string, jersey: number | null, position: string | null) {
    await rpc('update_roster_entry', { p_team_id: teamId, p_player_id: playerId, p_jersey: jersey, p_position: position });
  }
  async updateRosterEntry(teamId: string, playerId: string, e: RosterEntry, name?: PlayerName) {
    await this.saveNumberAndPosition(teamId, playerId, e.jersey, e.position);
    // single()：沒有權限時資料庫改不到任何一列，這樣才會報錯
    await must(supabase.from('players').update({ bats: e.bats, throws: e.throws, ...(name ? { first_name: name.firstName, last_name: name.lastName } : null) }).eq('id', playerId).select('id').single());
  }
  async endRosterEntry(teamId: string, playerId: string) {
    await rpc('end_roster_entry', { p_team_id: teamId, p_player_id: playerId });
  }
  private async displayNames(userIds: string[]): Promise<Map<string, string>> {
    const ids = [...new Set(userIds)];
    const names = ids.length
      ? await must<{ user_id: string; display_name: string }[]>(supabase.from('profiles').select('user_id, display_name').in('user_id', ids))
      : [];
    return new Map(names.map((n) => [n.user_id, n.display_name]));
  }
  async listChildRequests(): Promise<ChildRequest[]> {
    const rows = await must<{
      id: string; team_id: string | null; player_id: string | null; first_name: string | null; last_name: string | null; relation: LinkRelation;
      status: ChildRequest['status']; requested_by: string; created_at: string;
    }[]>(
      supabase.from('child_link_requests').select('id, team_id, player_id, first_name, last_name, relation, status, requested_by, created_at')
        .eq('club_id', this.clubId).order('created_at', { ascending: false }),
    );
    const name = await this.displayNames(rows.map((r) => r.requested_by));
    return rows.map((r) => ({
      id: r.id, teamId: r.team_id, playerId: r.player_id, firstName: r.first_name, lastName: r.last_name, relation: r.relation,
      status: r.status, requestedBy: r.requested_by, requesterName: name.get(r.requested_by) ?? '—', createdAt: r.created_at,
    }));
  }
  async requestPlayerLink(playerId: string, relation: LinkRelation): Promise<string> {
    return (await rpc('request_player_link', { p_club_id: this.clubId, p_player_id: playerId, p_relation: relation })) as string;
  }
  async createMyPlayer(name: PlayerName, relation: LinkRelation): Promise<string> {
    return (await rpc('create_my_player', { p_club_id: this.clubId, p_first_name: name.firstName, p_last_name: name.lastName, p_relation: relation })) as string;
  }
  async addExistingPlayer(teamId: string, playerId: string, entry: RosterEntry) {
    await rpc('add_existing_player', { p_team_id: teamId, p_player_id: playerId, p_jersey: entry.jersey });
    await this.updateRosterEntry(teamId, playerId, entry);
  }
  async listTeamJoins(): Promise<TeamJoin[]> {
    const rows = await must<{ id: string; team_id: string; player_id: string; status: TeamJoin['status']; requested_by: string; created_at: string }[]>(
      supabase.from('team_join_requests').select('id, team_id, player_id, status, requested_by, created_at')
        .eq('club_id', this.clubId).order('created_at', { ascending: false }),
    );
    const name = await this.displayNames(rows.map((r) => r.requested_by));
    return rows.map((r) => ({
      id: r.id, teamId: r.team_id, playerId: r.player_id, status: r.status,
      requestedBy: r.requested_by, requesterName: name.get(r.requested_by) ?? '—', createdAt: r.created_at,
    }));
  }
  async requestTeamJoin(teamId: string, playerId: string): Promise<string> {
    return (await rpc('request_team_join', { p_team_id: teamId, p_player_id: playerId })) as string;
  }
  async cancelTeamJoin(id: string) {
    await rpc('cancel_team_join', { p_id: id });
  }
  async decideTeamJoin(id: string, approve: boolean, jersey: number | null) {
    await rpc('decide_team_join', { p_id: id, p_approve: approve, p_jersey: jersey });
  }
  async cancelChildLink(id: string) {
    await rpc('cancel_child_link', { p_id: id });
  }
  async decideChildLink(id: string, approve: boolean, jersey: number | null): Promise<string | null> {
    return ((await rpc('decide_child_link', { p_id: id, p_approve: approve, p_jersey: jersey })) as string | null) ?? null;
  }
  async deleteMyAccount() {
    await rpc('delete_my_account', {});
    await supabase.auth.signOut().catch(() => undefined);
  }
}
