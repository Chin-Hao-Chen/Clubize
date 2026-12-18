import type { SupabaseClient } from '@supabase/supabase-js';

import { jerseyTakenBy } from '../lib/jersey';
import { sortPlayers } from '../lib/names';
import type { ClubRepository, EventScope, PostFilter } from './repository';
import type {
  ChildRequestInput,
  AbsenceReason,
  Access,
  ApproveOptions,
  ClubPerson,
  EventInput,
  JoinRequest,
  LinkedPlayer,
  Person,
  SportId,
  StaffMember,
  StaffRole,
  TeamInput,
  JudoGradeRecord,
  JudoProfile,
  JudoProgress,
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
  PlayerInput,
  Post,
  ReadReceipt,
  RsvpStatus,
  SeasonStats,
  Team,
} from './types';
import { myPlayers } from './types';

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
  sports: r.sports?.length ? r.sports : ['baseball'],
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
  photoPath: r.photo_path ?? null,
  photoStatus: r.photo_status ?? null,
  photoUrl: null,
});

const AVATAR_BUCKET = 'avatars';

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
  imagePath: r.image_path ?? null,
  imageUrl: null,
});

const IMAGE_BUCKET = 'post-images';
/** Signed photo URLs stay valid for a day; lists are refetched long before that. */
const IMAGE_URL_SECONDS = 24 * 3600;

/** Random v4 UUID for file names. */
function randomUuid(): string {
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
  else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const h = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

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
  image_path: i.imagePath,
  image_consent: i.imagePath ? i.imageConsent : false,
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

const toJudoProgress = (r: Row): JudoProgress => ({
  playerId: r.player_id,
  grade: r.grade,
  awardedOn: r.awarded_on,
  sessions: r.sessions ?? 0,
  age: r.age,
  nextGrade: r.next_grade,
  minAge: r.min_age,
  minSessions: r.min_sessions,
  eligible: !!r.eligible,
});

function check(res: { error: { message: string } | null }) {
  if (res.error) throw new Error(res.error.message);
}

/**
 * For updates and deletes that return the touched ids (`.select('id')`): row level security
 * filters rows out silently, so zero rows means "not allowed or gone", not success.
 */
function changed(res: { data: unknown[] | null; error: { message: string } | null }, expected = 1) {
  check(res);
  if ((res.data?.length ?? 0) < expected) throw new Error('not_saved');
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
      return {
        access: 'guest', userId: '', displayName: '', children: [], ownPlayerIds: [], ownPlayers: [], avatarUrl: null,
        staffTeamIds: [], memberTeamIds: [], isClubAdmin: false,
      };
    }
    const [profile, guardianRows, staffRows, ownPlayers, membership] = await Promise.all([
      this.db.from('profiles').select('display_name, avatar_path').eq('id', this.userId).maybeSingle(),
      this.db.from('guardians').select('player:players(*)').eq('user_id', this.userId).eq('club_id', this.clubId),
      this.db.from('team_staff').select('team_id, teams!inner(archived_at)').eq('user_id', this.userId).eq('club_id', this.clubId)
        .is('teams.archived_at', null),
      this.db.from('players').select('*').eq('user_id', this.userId).eq('club_id', this.clubId),
      this.db.from('club_members').select('role').eq('user_id', this.userId).eq('club_id', this.clubId).maybeSingle(),
    ]);
    // A failed query must not look like "no children" or "no rights": let the screen show the error.
    for (const res of [profile, guardianRows, staffRows, ownPlayers, membership]) check(res);
    const children = await this.withPhotoUrls(sortPlayers((guardianRows.data ?? []).map((g: Row) => toPlayer(g.player))));
    const own = await this.withPhotoUrls(sortPlayers((ownPlayers.data ?? []).map(toPlayer)));
    const avatarPath: string | null = profile.data?.avatar_path ?? null;
    return {
      ownPlayerIds: own.map((p) => p.id),
      ownPlayers: own,
      avatarUrl: avatarPath ? await this.signedUrl(AVATAR_BUCKET, avatarPath) : null,
      access: this.access,
      userId: this.userId,
      displayName: profile.data?.display_name ?? '',
      children,
      staffTeamIds: (staffRows.data ?? []).map((s: Row) => s.team_id),
      memberTeamIds: [...new Set([...children, ...own].map((c) => c.teamId))],
      isClubAdmin: membership.data?.role === 'club_admin',
    };
  }

  private async teamsWithCounts(filter?: string, includeArchived = false): Promise<Team[]> {
    let q = this.db.from('teams').select('*, players(count)').eq('club_id', this.clubId);
    if (filter) q = q.eq('id', filter);
    else if (!includeArchived) q = q.is('archived_at', null);
    const rows = must(await q.order('sort').order('id'));
    return rows.map((r: Row) => ({
      id: r.id,
      clubId: r.club_id,
      sport: r.sport ?? 'baseball',
      abbr: r.abbr,
      name: r.name,
      ageGroup: r.age_group,
      headCoach: r.head_coach_name,
      wins: r.wins,
      losses: r.losses,
      playerCount: r.players?.[0]?.count ?? 0,
      sort: r.sort,
      level: r.level ?? null,
      season: r.season ?? null,
      archived: !!r.archived_at,
    }));
  }

  listTeams(opts: { includeArchived?: boolean } = {}) {
    return this.teamsWithCounts(undefined, opts.includeArchived);
  }

  async getTeam(teamId: string): Promise<Team> {
    const [team] = await this.teamsWithCounts(teamId);
    if (!team) throw new Error('Not found');
    return team;
  }

  async listPlayers(teamId: string): Promise<Player[]> {
    const rows = must(await this.db.from('players').select('*').eq('team_id', teamId));
    const players = sortPlayers<Player>(rows.map(toPlayer));
    return this.withPhotoUrls(players);
  }

  async getPlayer(playerId: string): Promise<Player> {
    const [player] = await this.withPhotoUrls([toPlayer(must(await this.db.from('players').select('*').eq('id', playerId).single()))]);
    return player;
  }

  private async signedUrl(bucket: string, path: string): Promise<string | null> {
    const { data } = await this.db.storage.from(bucket).createSignedUrl(path, IMAGE_URL_SECONDS);
    return data?.signedUrl ?? null;
  }

  /** Signs photo URLs; storage policies leave out photos this user may not see (e.g. awaiting consent). */
  private async withPhotoUrls(players: Player[]): Promise<Player[]> {
    const paths = players.map((p) => p.photoPath).filter((p): p is string => !!p);
    if (!paths.length) return players;
    const { data } = await this.db.storage.from(AVATAR_BUCKET).createSignedUrls(paths, IMAGE_URL_SECONDS);
    const urls = new Map((data ?? []).filter((d) => d.signedUrl).map((d) => [d.path, d.signedUrl]));
    return players.map((p) => (p.photoPath ? { ...p, photoUrl: urls.get(p.photoPath) ?? null } : p));
  }

  private async uploadAvatar(folder: string, localUri: string): Promise<string> {
    const path = `${folder}/${randomUuid()}.jpg`;
    const body = await (await fetch(localUri)).arrayBuffer();
    check(await this.db.storage.from(AVATAR_BUCKET).upload(path, body, { contentType: 'image/jpeg', upsert: false }));
    return path;
  }

  /** Deletes a replaced or removed photo file; failures only leave an unused file behind. */
  private async dropAvatar(path: unknown) {
    if (typeof path === 'string' && path) await this.db.storage.from(AVATAR_BUCKET).remove([path]);
  }

  async savePlayer(playerId: string, input: PlayerInput): Promise<void> {
    const teamId: string = (must(await this.db.from('players').select('team_id').eq('id', playerId).single()) as Row).team_id;
    if (input.jerseyNumber !== null) {
      const rows = must(await this.db.from('players').select('id, jersey_number').eq('team_id', teamId));
      const teammates = rows.map((r: Row) => ({ id: r.id, jerseyNumber: r.jersey_number }));
      if (jerseyTakenBy(teammates, playerId, input.jerseyNumber)) throw new Error('jersey_taken');
    }
    changed(
      await this.db
        .from('players')
        .update({
          first_name: input.firstName,
          last_name: input.lastName,
          jersey_number: input.jerseyNumber,
          position: input.position,
          bats: input.bats,
          throws: input.throws,
        })
        .eq('id', playerId)
        .select('id'),
    );
  }

  async setPlayerPhoto(playerId: string, localUri: string): Promise<void> {
    const path = await this.uploadAvatar(`${this.clubId}/players/${playerId}`, localUri);
    const { data, error } = await this.db.rpc('set_player_photo', { p_player: playerId, p_path: path });
    if (error) {
      await this.dropAvatar(path);
      throw new Error(error.message);
    }
    await this.dropAvatar(data);
  }

  async decidePlayerPhoto(playerId: string, approve: boolean): Promise<void> {
    const { data, error } = await this.db.rpc('decide_player_photo', { p_player: playerId, p_approve: approve });
    if (error) throw new Error(error.message);
    await this.dropAvatar(data);
  }

  async removePlayerPhoto(playerId: string): Promise<void> {
    const { data, error } = await this.db.rpc('remove_player_photo', { p_player: playerId });
    if (error) throw new Error(error.message);
    await this.dropAvatar(data);
  }

  async setMyAvatar(localUri: string | null): Promise<void> {
    if (!this.userId) throw new Error('sign in first');
    const path = localUri ? await this.uploadAvatar(`users/${this.userId}`, localUri) : null;
    const { data, error } = await this.db.rpc('set_my_avatar', { p_path: path });
    if (error) {
      await this.dropAvatar(path);
      throw new Error(error.message);
    }
    await this.dropAvatar(data);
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
    const players = isStaff && event.teamId ? await this.listPlayers(event.teamId) : myPlayers(me).filter((c) => !event.teamId || c.teamId === event.teamId);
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
    return this.withImageUrls(must(await q).map(toPost));
  }

  async getPost(postId: string): Promise<Post> {
    const [post] = await this.withImageUrls([toPost(must(await this.db.from('posts').select('*').eq('id', postId).single()))]);
    return post;
  }

  private async withImageUrls(posts: Post[]): Promise<Post[]> {
    const paths = posts.map((p) => p.imagePath).filter((p): p is string => !!p);
    if (!paths.length) return posts;
    const { data } = await this.db.storage.from(IMAGE_BUCKET).createSignedUrls(paths, IMAGE_URL_SECONDS);
    const urls = new Map((data ?? []).filter((d) => d.signedUrl).map((d) => [d.path, d.signedUrl]));
    return posts.map((p) => (p.imagePath ? { ...p, imageUrl: urls.get(p.imagePath) ?? null } : p));
  }

  async uploadPostImage(localUri: string): Promise<{ path: string; url: string }> {
    const path = `${this.clubId}/${randomUuid()}.jpg`;
    const body = await (await fetch(localUri)).arrayBuffer();
    check(await this.db.storage.from(IMAGE_BUCKET).upload(path, body, { contentType: 'image/jpeg', upsert: false }));
    const signed = must(await this.db.storage.from(IMAGE_BUCKET).createSignedUrl(path, IMAGE_URL_SECONDS));
    return { path, url: signed.signedUrl };
  }

  async removePostImage(path: string): Promise<void> {
    await this.db.storage.from(IMAGE_BUCKET).remove([path]);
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
    changed(await this.db.from('events').update(eventRow(input)).eq('id', eventId).select('id'));
  }

  async setEventStatus(eventId: string, status: 'scheduled' | 'cancelled'): Promise<void> {
    changed(await this.db.from('events').update({ status }).eq('id', eventId).select('id'));
  }

  async deleteEvent(eventId: string): Promise<void> {
    changed(await this.db.from('events').delete().eq('id', eventId).select('id'));
  }

  async createPost(input: PostInput): Promise<string> {
    const { id } = must<Row>(await this.db.from('posts').insert({ ...postRow(input), club_id: this.clubId }).select('id').single());
    return id;
  }

  async updatePost(postId: string, input: PostInput): Promise<void> {
    changed(await this.db.from('posts').update(postRow(input)).eq('id', postId).select('id'));
  }

  async deletePost(postId: string): Promise<void> {
    changed(await this.db.from('posts').delete().eq('id', postId).select('id'));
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

  async requestChild(i: ChildRequestInput): Promise<void> {
    check(await this.db.rpc('request_child', {
      p_club: this.clubId,
      p_team: i.teamId,
      p_child_first_name: i.firstName,
      p_child_last_name: i.lastName,
      p_child_birth_date: i.birthDate,
      p_message: i.message,
    }));
  }

  async listMyChildRequests(): Promise<JoinRequest[]> {
    if (!this.userId) return [];
    const rows = must(
      await this.db.from('join_requests').select('*').eq('club_id', this.clubId).eq('user_id', this.userId)
        .eq('status', 'pending').eq('role', 'parent').order('created_at'),
    );
    return rows.map(toJoinRequest);
  }

  async cancelJoinRequest(requestId: string): Promise<void> {
    check(await this.db.rpc('cancel_join_request', { p_request: requestId }));
  }

  async saveTeam(teamId: string | null, i: TeamInput): Promise<string> {
    const row = { name: i.name, abbr: i.abbr, sport: i.sport, level: i.level, age_group: i.ageGroup };
    if (teamId) {
      changed(await this.db.from('teams').update(row).eq('id', teamId).select('id'));
      return teamId;
    }
    const sort = must(await this.db.from('teams').select('sort').eq('club_id', this.clubId).order('sort', { ascending: false }).limit(1));
    const created = must(
      await this.db.from('teams').insert({ ...row, club_id: this.clubId, sort: (sort[0]?.sort ?? 0) + 1 }).select('id').single(),
    );
    return (created as unknown as Row).id;
  }

  async setTeamArchived(teamId: string, archived: boolean): Promise<void> {
    changed(await this.db.from('teams').update({ archived_at: archived ? new Date().toISOString() : null }).eq('id', teamId).select('id'));
  }

  async setTeamOrder(teamIds: string[]): Promise<void> {
    // Club admins only (teams_write policy); for anyone else nothing changes.
    const results = await Promise.all(
      teamIds.map((id, i) => this.db.from('teams').update({ sort: i + 1 }).eq('id', id).eq('club_id', this.clubId)),
    );
    results.forEach(check);
  }

  async listTeamStaff(teamId: string): Promise<StaffMember[]> {
    const rows = must(await this.db.rpc('team_staff_list', { p_team: teamId }));
    return rows.map((r: Row) => ({ userId: r.user_id, name: r.display_name, role: r.role }));
  }

  async listStaffCandidates(): Promise<Person[]> {
    const rows = must(await this.db.rpc('staff_candidates', { p_club: this.clubId }));
    return rows.map((r: Row) => ({ userId: r.user_id, name: r.display_name }));
  }

  async setTeamStaff(teamId: string, userId: string, role: StaffRole | null): Promise<void> {
    if (role === null) {
      check(await this.db.from('team_staff').delete().eq('team_id', teamId).eq('user_id', userId));
      return;
    }
    check(
      await this.db.from('team_staff').upsert({ team_id: teamId, user_id: userId, club_id: this.clubId, role }, { onConflict: 'team_id,user_id' }),
    );
  }

  async movePlayers(playerIds: string[], teamId: string): Promise<void> {
    if (!playerIds.length) return;
    changed(await this.db.from('players').update({ team_id: teamId }).in('id', playerIds).select('id'), new Set(playerIds).size);
  }

  async startNewSeason(teamId: string, o: { season: number; movePlayers: boolean; archiveOld: boolean }): Promise<string> {
    return must(
      await this.db.rpc('start_new_season', { p_team: teamId, p_season: o.season, p_move_players: o.movePlayers, p_archive_old: o.archiveOld }),
    ) as string;
  }

  async setClubSports(sports: SportId[]): Promise<void> {
    check(await this.db.rpc('set_club_sports', { p_club: this.clubId, p_sports: sports }));
  }

  async listClubPeople(): Promise<ClubPerson[]> {
    const rows = must(await this.db.rpc('club_people', { p_club: this.clubId }));
    const linked = (list: Row[] | null): LinkedPlayer[] =>
      sortPlayers((list ?? []).map((p) => ({ playerId: p.player_id, teamId: p.team_id, firstName: p.first_name, lastName: p.last_name })));
    return rows.map((r: Row) => ({
      userId: r.user_id,
      name: r.display_name,
      isAdmin: !!r.is_admin,
      staff: (r.staff ?? []).map((s: Row) => ({ teamId: s.team_id, role: s.role })),
      children: linked(r.children),
      ownPlayers: linked(r.own_players),
    }));
  }

  async setClubAdmin(userId: string, admin: boolean): Promise<void> {
    check(await this.db.rpc('set_club_admin', { p_club: this.clubId, p_user: userId, p_admin: admin }));
  }

  async setGuardian(playerId: string, userId: string, linked: boolean): Promise<void> {
    check(await this.db.rpc('set_guardian', { p_player: playerId, p_user: userId, p_linked: linked }));
  }

  async setPlayerAccount(playerId: string, userId: string | null): Promise<void> {
    check(await this.db.rpc('set_player_account', { p_player: playerId, p_user: userId }));
  }

  async listJudoProgress(teamId: string): Promise<JudoProgress[]> {
    if (!this.userId) return [];
    return must(await this.db.rpc('judo_progress', { p_team: teamId })).map(toJudoProgress);
  }

  async getJudoProgress(playerId: string): Promise<JudoProgress | null> {
    if (!this.userId) return null;
    const rows = must(await this.db.rpc('judo_progress', { p_player: playerId }));
    return rows[0] ? toJudoProgress(rows[0]) : null;
  }

  async listJudoGrades(playerId: string): Promise<JudoGradeRecord[]> {
    if (!this.userId) return [];
    const rows = must(
      await this.db.from('judo_grades').select('grade, awarded_on, examiner').eq('player_id', playerId).order('awarded_on', { ascending: false }),
    );
    return rows.map((r: Row) => ({ grade: r.grade, awardedOn: r.awarded_on, examiner: r.examiner }));
  }

  async addJudoGrade(playerId: string, record: JudoGradeRecord): Promise<void> {
    check(
      await this.db.from('judo_grades').upsert(
        { player_id: playerId, club_id: this.clubId, grade: record.grade, awarded_on: record.awardedOn, examiner: record.examiner },
        { onConflict: 'player_id,grade' },
      ),
    );
  }

  async getJudoProfile(playerId: string): Promise<JudoProfile | null> {
    if (!this.userId) return null;
    const { data, error } = await this.db.from('judo_profiles').select('*').eq('player_id', playerId).maybeSingle();
    if (error) throw new Error(error.message);
    return data ? { weightCategory: data.weight_category, licenceNumber: data.licence_number, licenceExpiresOn: data.licence_expires_on } : null;
  }

  async saveJudoProfile(playerId: string, p: JudoProfile): Promise<void> {
    check(
      await this.db.from('judo_profiles').upsert({
        player_id: playerId,
        club_id: this.clubId,
        weight_category: p.weightCategory,
        licence_number: p.licenceNumber,
        licence_expires_on: p.licenceExpiresOn,
        updated_at: new Date().toISOString(),
      }),
    );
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
