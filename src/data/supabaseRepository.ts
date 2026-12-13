import type { SupabaseClient } from '@supabase/supabase-js';

import type { ClubRepository, EventScope, PostFilter } from './repository';
import type {
  AbsenceReason,
  Access,
  ApproveOptions,
  EventInput,
  JoinRequest,
  PostInput,
  AppNotification,
  Attendance,
  AttendanceSummary,
  BattingLine,
  Club,
  ClubEvent,
  MyContext,
  PitchingLine,
  Player,
  Post,
  ReadReceipt,
  RsvpStatus,
  SeasonStats,
  Team,
} from './types';

type Row = Record<string, any>;

function must<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  if (res.data === null) throw new Error('Not found');
  return res.data;
}

const toClub = (r: Row): Club => ({
  id: r.id,
  slug: r.slug,
  name: r.name,
  shortName: r.short_name,
  primaryColor: r.primary_color,
  description: r.description ?? { en: '' },
  foundedYear: r.founded_year,
  homeField: r.home_field,
});

const toPlayer = (r: Row): Player => ({
  id: r.id,
  clubId: r.club_id,
  teamId: r.team_id,
  firstName: r.first_name,
  lastName: r.last_name,
  jerseyNumber: r.jersey_number,
  position: r.position,
  bats: r.bats,
  throws: r.throws,
  joinedYear: r.joined_year,
  photoUrl: r.public_photo_url,
});

const toEvent = (r: Row): ClubEvent => ({
  id: r.id,
  clubId: r.club_id,
  teamId: r.team_id,
  type: r.type,
  status: r.status,
  visibility: r.visibility,
  title: r.title,
  startsAt: r.starts_at,
  endsAt: r.ends_at,
  meetAt: r.meet_at,
  meetPoint: r.meet_point,
  locationName: r.location_name,
  locationAddress: r.location_address,
  kit: r.kit,
  opponent: r.opponent,
  isHome: r.is_home,
  teamScore: r.team_score,
  opponentScore: r.opponent_score,
});

const toPost = (r: Row): Post => ({
  id: r.id,
  clubId: r.club_id,
  teamId: r.team_id,
  kind: r.kind,
  visibility: r.visibility,
  title: r.title,
  summary: r.summary,
  body: r.body,
  pinned: r.pinned,
  requiresAck: r.requires_ack,
  publishedAt: r.published_at,
});

const toBatting = (r: Row): BattingLine | null =>
  r.bat_g > 0 || r.ab > 0
    ? { g: r.bat_g, ab: r.ab, r: r.r, h: r.h, doubles: r.doubles, triples: r.triples, hr: r.hr, rbi: r.rbi, bb: r.bb, hbp: r.hbp, sf: r.sf, so: r.so, sb: r.sb }
    : null;

const toPitching = (r: Row): PitchingLine | null =>
  r.pit_g > 0 || r.outs > 0
    ? { g: r.pit_g, outs: r.outs, h: r.p_h, r: r.p_r, er: r.er, bb: r.p_bb, so: r.p_so, w: r.w, l: r.l, sv: r.sv }
    : null;

const eventRow = (i: EventInput) => ({
  team_id: i.teamId,
  type: i.type,
  visibility: i.visibility,
  title: i.title,
  starts_at: i.startsAt,
  ends_at: i.endsAt,
  meet_at: i.meetAt,
  meet_point: i.meetPoint,
  location_name: i.locationName,
  location_address: i.locationAddress,
  kit: i.kit,
  opponent: i.opponent,
  is_home: i.isHome,
});

const postRow = (i: PostInput) => ({
  team_id: i.teamId,
  kind: i.kind,
  visibility: i.visibility,
  title: i.title,
  summary: i.summary,
  body: i.body,
  pinned: i.pinned,
  requires_ack: i.requiresAck,
});

const toJoinRequest = (r: Row): JoinRequest => ({
  id: r.id,
  role: r.role,
  teamId: r.team_id,
  fullName: r.full_name,
  email: r.email,
  birthDate: r.birth_date,
  childFirstName: r.child_first_name,
  childLastName: r.child_last_name,
  childBirthDate: r.child_birth_date,
  message: r.message,
  status: r.status,
  createdAt: r.created_at,
});

function check(res: { error: { message: string } | null }) {
  if (res.error) throw new Error(res.error.message);
}

/** Reads and writes go straight to Supabase; row level security decides what this user sees. */
export class SupabaseRepository implements ClubRepository {
  readonly mode = 'supabase' as const;

  constructor(
    private readonly db: SupabaseClient,
    readonly clubId: string,
    /** null for guests browsing without an account. */
    private readonly userId: string | null,
    private readonly access: Access = 'member',
  ) {}

  async getClub(): Promise<Club> {
    return toClub(must(await this.db.from('clubs').select('*').eq('id', this.clubId).single()));
  }

  async getMe(): Promise<MyContext> {
    if (!this.userId) {
      return { access: 'guest', userId: '', displayName: '', children: [], staffTeamIds: [], memberTeamIds: [], isClubAdmin: false };
    }
    const [profile, guardianRows, staffRows, ownPlayers, membership] = await Promise.all([
      this.db.from('profiles').select('display_name').eq('id', this.userId).maybeSingle(),
      this.db.from('guardians').select('player:players(*)').eq('user_id', this.userId).eq('club_id', this.clubId),
      this.db.from('team_staff').select('team_id').eq('user_id', this.userId).eq('club_id', this.clubId),
      this.db.from('players').select('team_id').eq('user_id', this.userId).eq('club_id', this.clubId),
      this.db.from('club_members').select('role').eq('user_id', this.userId).eq('club_id', this.clubId).maybeSingle(),
    ]);
    const children = (guardianRows.data ?? []).map((g: Row) => toPlayer(g.player));
    return {
      access: this.access,
      userId: this.userId,
      displayName: profile.data?.display_name ?? '',
      children,
      staffTeamIds: (staffRows.data ?? []).map((s: Row) => s.team_id),
      memberTeamIds: [...new Set([...children.map((c) => c.teamId), ...(ownPlayers.data ?? []).map((p: Row) => p.team_id)])],
      isClubAdmin: membership.data?.role === 'club_admin',
    };
  }

  private async teamsWithCounts(filter?: string): Promise<Team[]> {
    let q = this.db.from('teams').select('*, players(count)').eq('club_id', this.clubId);
    if (filter) q = q.eq('id', filter);
    const rows = must(await q.order('sort'));
    return rows.map((r: Row) => ({
      id: r.id,
      clubId: r.club_id,
      abbr: r.abbr,
      name: r.name,
      ageGroup: r.age_group,
      headCoach: r.head_coach_name,
      wins: r.wins,
      losses: r.losses,
      playerCount: r.players?.[0]?.count ?? 0,
      sort: r.sort,
    }));
  }

  listTeams() {
    return this.teamsWithCounts();
  }

  async getTeam(teamId: string): Promise<Team> {
    const [team] = await this.teamsWithCounts(teamId);
    if (!team) throw new Error('Not found');
    return team;
  }

  async listPlayers(teamId: string): Promise<Player[]> {
    const rows = must(await this.db.from('players').select('*').eq('team_id', teamId));
    return rows.map(toPlayer).sort((a: Player, b: Player) => Number(a.jerseyNumber) - Number(b.jerseyNumber));
  }

  async getPlayer(playerId: string): Promise<Player> {
    return toPlayer(must(await this.db.from('players').select('*').eq('id', playerId).single()));
  }

  async getPlayerStats(playerId: string): Promise<SeasonStats[]> {
    const rows = must(await this.db.from('player_season_stats').select('*').eq('player_id', playerId).order('season'));
    return rows.map((r: Row) => ({ season: r.season, batting: toBatting(r), pitching: toPitching(r) }));
  }

  async listEvents(scope: EventScope, opts: { from?: string; limit?: number } = {}): Promise<ClubEvent[]> {
    let q = this.db.from('events').select('*').eq('club_id', this.clubId).order('starts_at');
    if (scope.kind === 'team') q = q.eq('team_id', scope.teamId);
    if (scope.kind === 'mine') {
      const me = await this.getMe();
      const teams = [...new Set([...me.memberTeamIds, ...me.staffTeamIds])];
      q = teams.length ? q.or(`team_id.is.null,team_id.in.(${teams.join(',')})`) : q.is('team_id', null);
    }
    if (opts.from) q = q.gte('starts_at', opts.from);
    if (opts.limit) q = q.limit(opts.limit);
    return must(await q).map(toEvent);
  }

  async getEvent(eventId: string): Promise<ClubEvent> {
    return toEvent(must(await this.db.from('events').select('*').eq('id', eventId).single()));
  }

  async listAttendance(eventId: string): Promise<Attendance[]> {
    const event = await this.getEvent(eventId);
    const me = await this.getMe();
    const isStaff = (event.teamId && me.staffTeamIds.includes(event.teamId)) || me.isClubAdmin;
    const players = isStaff && event.teamId ? await this.listPlayers(event.teamId) : me.children.filter((c) => !event.teamId || c.teamId === event.teamId);
    const rows = must(await this.db.from('attendance').select('*').eq('event_id', eventId));
    return players.map((p) => {
      const r = rows.find((x: Row) => x.player_id === p.id);
      return { eventId, playerId: p.id, status: r?.status ?? null, reason: r?.reason ?? null, checkedIn: r?.checked_in ?? false };
    });
  }

  async getAttendanceSummary(eventId: string): Promise<AttendanceSummary> {
    const [r] = must(await this.db.rpc('attendance_summary', { p_event: eventId })) as Row[];
    return { going: r.going, absent: r.absent, maybe: r.maybe, noReply: r.no_reply, total: r.total };
  }

  async setRsvp(eventId: string, playerId: string, status: RsvpStatus, reason: AbsenceReason | null): Promise<void> {
    const { error } = await this.db.rpc('set_rsvp', { p_event: eventId, p_player: playerId, p_status: status, p_reason: reason });
    if (error) throw new Error(error.message);
  }

  async setCheckIn(eventId: string, playerId: string, present: boolean): Promise<void> {
    const { error } = await this.db.rpc('set_check_in', { p_event: eventId, p_player: playerId, p_present: present });
    if (error) throw new Error(error.message);
  }

  async listPosts(filter: PostFilter, opts: { limit?: number } = {}): Promise<Post[]> {
    let q = this.db.from('posts').select('*').eq('club_id', this.clubId)
      .order('pinned', { ascending: false }).order('published_at', { ascending: false });
    if (filter === 'club') q = q.is('team_id', null);
    if (filter === 'mine') {
      const me = await this.getMe();
      const teams = [...new Set([...me.memberTeamIds, ...me.staffTeamIds])];
      if (!teams.length) return [];
      q = q.in('team_id', teams);
    }
    if (opts.limit) q = q.limit(opts.limit);
    return must(await q).map(toPost);
  }

  async getPost(postId: string): Promise<Post> {
    return toPost(must(await this.db.from('posts').select('*').eq('id', postId).single()));
  }

  async hasRead(postId: string): Promise<boolean> {
    if (!this.userId) return false;
    const { data } = await this.db.from('post_reads').select('post_id').eq('post_id', postId).eq('user_id', this.userId).maybeSingle();
    return !!data;
  }

  async confirmRead(postId: string): Promise<void> {
    const { error } = await this.db.from('post_reads').upsert(
      { post_id: postId, user_id: this.userId, club_id: this.clubId },
      { onConflict: 'post_id,user_id', ignoreDuplicates: true },
    );
    if (error) throw new Error(error.message);
  }

  async getReadReceipt(postId: string): Promise<ReadReceipt | null> {
    const { data, error } = await this.db.rpc('post_read_receipt', { p_post: postId });
    if (error || !data?.[0]) return null; // not staff of this team
    return { readBy: data[0].read_by, audience: data[0].audience };
  }

  async createEvent(input: EventInput): Promise<string> {
    const { id } = must<Row>(await this.db.from('events').insert({ ...eventRow(input), club_id: this.clubId }).select('id').single());
    return id;
  }

  async updateEvent(eventId: string, input: EventInput): Promise<void> {
    check(await this.db.from('events').update(eventRow(input)).eq('id', eventId));
  }

  async setEventStatus(eventId: string, status: 'scheduled' | 'cancelled'): Promise<void> {
    check(await this.db.from('events').update({ status }).eq('id', eventId));
  }

  async deleteEvent(eventId: string): Promise<void> {
    check(await this.db.from('events').delete().eq('id', eventId));
  }

  async createPost(input: PostInput): Promise<string> {
    const { id } = must<Row>(await this.db.from('posts').insert({ ...postRow(input), club_id: this.clubId }).select('id').single());
    return id;
  }

  async updatePost(postId: string, input: PostInput): Promise<void> {
    check(await this.db.from('posts').update(postRow(input)).eq('id', postId));
  }

  async deletePost(postId: string): Promise<void> {
    check(await this.db.from('posts').delete().eq('id', postId));
  }

  async listJoinRequests(): Promise<JoinRequest[]> {
    if (!this.userId) return [];
    const rows = must(
      await this.db.from('join_requests').select('*').eq('club_id', this.clubId).eq('status', 'pending')
        .neq('user_id', this.userId).order('created_at'),
    );
    return rows.map(toJoinRequest);
  }

  async approveJoin(requestId: string, o: ApproveOptions): Promise<void> {
    check(await this.db.rpc('approve_join', {
      p_request: requestId,
      p_player: o.playerId ?? null,
      p_staff_role: o.staffRole ?? 'coach',
      p_make_admin: o.makeAdmin ?? false,
      p_team: o.teamId ?? null,
    }));
  }

  async rejectJoin(requestId: string, note: string | null): Promise<void> {
    check(await this.db.rpc('reject_join', { p_request: requestId, p_note: note }));
  }

  async listNotifications(): Promise<AppNotification[]> {
    if (!this.userId) return [];
    const rows = must(
      await this.db.from('notifications').select('*').eq('club_id', this.clubId).order('created_at', { ascending: false }).limit(100),
    );
    return rows.map((r: Row) => ({
      id: r.id,
      kind: r.kind,
      title: r.title,
      body: r.body,
      createdAt: r.created_at,
      readAt: r.read_at,
      link: r.link_type && r.link_id ? { type: r.link_type, id: r.link_id } : null,
    }));
  }

  async markNotificationRead(id: string): Promise<void> {
    const { error } = await this.db.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id).is('read_at', null);
    if (error) throw new Error(error.message);
  }

  async markAllNotificationsRead(): Promise<void> {
    const { error } = await this.db.from('notifications').update({ read_at: new Date().toISOString() })
      .eq('club_id', this.clubId).is('read_at', null);
    if (error) throw new Error(error.message);
  }
}
