import { addDays, clubDateKey, clubWallTimeToIso, currentSeason } from '../lib/dates';
import {
  demoAttendance,
  demoClub,
  demoEvents,
  demoJoinRequests,
  demoNoticeReads,
  demoNotifications,
  demoPlayers,
  demoPosts,
  demoSeasonStats,
  demoTeams,
  demoUser,
} from './demo';
import type { ClubRepository, EventScope, PostFilter } from './repository';
import type {
  AbsenceReason,
  ApproveOptions,
  EventInput,
  JoinRequest,
  PostInput,
  AppNotification,
  Attendance,
  AttendanceSummary,
  Club,
  ClubEvent,
  MyContext,
  Player,
  Post,
  RsvpStatus,
  SeasonStats,
  Team,
} from './types';

class NotFoundError extends Error {
  constructor(what: string, id: string) {
    super(`${what} not found: ${id}`);
  }
}

/** Small artificial delay so loading states are exercised in demo mode too. */
const tick = <T,>(value: T): Promise<T> => new Promise((r) => setTimeout(() => r(value), 60));

/**
 * In-memory repository backed by the fictional Demo Baseball Club.
 * Writes (RSVP, read receipts, notifications) live for the app session.
 */
export class DemoRepository implements ClubRepository {
  readonly mode = 'demo' as const;
  readonly clubId = demoClub.id;

  private readonly today: string;
  private readonly season: number;
  private events: ClubEvent[];
  private posts: Post[];
  private players: Player[];
  private joinRequests: JoinRequest[];
  private nextId = 1;
  private avatarUrl: string | null = null;
  private attendance: Attendance[];
  private notifications: AppNotification[];
  private readPosts = new Set<string>();
  private reads = { ...demoNoticeReads };

  constructor(now: Date = new Date()) {
    this.today = clubDateKey(now);
    this.season = currentSeason(now);

    this.players = demoPlayers.map((p) => ({
      id: p.id,
      clubId: demoClub.id,
      teamId: p.teamId,
      firstName: p.firstName,
      lastName: p.lastName,
      jerseyNumber: p.jerseyNumber,
      position: p.position,
      bats: p.bats,
      throws: p.throws,
      joinedYear: this.season - p.joinedYearOffset,
      photoPath: null,
      photoStatus: null,
      photoUrl: null,
    }));

    this.events = demoEvents.map((e) => {
      const day = addDays(this.today, e.dayOffset);
      return {
        id: e.id,
        clubId: demoClub.id,
        teamId: e.teamId,
        type: e.type,
        status: e.teamScore !== null ? 'final' : 'scheduled',
        visibility: 'public',
        title: e.title,
        startsAt: clubWallTimeToIso(day, e.start),
        endsAt: clubWallTimeToIso(day, e.end),
        meetAt: e.meet ? clubWallTimeToIso(day, e.meet) : null,
        meetPoint: e.meetPoint,
        locationName: e.locationName,
        locationAddress: e.locationAddress,
        kit: e.kit,
        opponent: e.opponent,
        isHome: e.isHome,
        teamScore: e.teamScore,
        opponentScore: e.opponentScore,
      } satisfies ClubEvent;
    });

    this.posts = demoPosts.map((p) => ({
      id: p.id,
      clubId: demoClub.id,
      teamId: p.teamId,
      kind: p.kind,
      visibility: p.visibility,
      title: p.title,
      summary: p.summary,
      body: p.body,
      pinned: p.pinned,
      requiresAck: p.requiresAck,
      imagePath: null,
      imageUrl: null,
      publishedAt: new Date(now.getTime() - 3600_000 + p.dayOffset * 86400_000).toISOString(),
    }));

    this.joinRequests = demoJoinRequests.map(({ minutesAgo, ...r }) => ({
      ...r,
      status: 'pending',
      createdAt: new Date(now.getTime() - minutesAgo * 60000).toISOString(),
    }));

    this.attendance = demoAttendance.map((a) => ({ ...a, checkedIn: false }));

    this.notifications = demoNotifications.map((n) => ({
      id: n.id,
      kind: n.kind,
      title: n.title,
      body: n.body,
      link: n.link,
      createdAt: new Date(now.getTime() - n.minutesAgo * 60000).toISOString(),
      readAt: n.read ? now.toISOString() : null,
    }));
  }

  async getClub(): Promise<Club> {
    return tick({ ...demoClub });
  }

  async getMe(): Promise<MyContext> {
    const children = this.players.filter((p) => demoUser.childPlayerIds.includes(p.id));
    return tick({
      access: 'member',
      ownPlayerIds: [],
      avatarUrl: this.avatarUrl,
      userId: demoUser.id,
      displayName: demoUser.displayName,
      children,
      staffTeamIds: demoUser.staffTeamIds,
      memberTeamIds: [...new Set(children.map((c) => c.teamId))],
      isClubAdmin: false,
    });
  }

  private teamOf(id: string): Team {
    const t = demoTeams.find((x) => x.id === id);
    if (!t) throw new NotFoundError('team', id);
    return {
      id: t.id,
      clubId: demoClub.id,
      abbr: t.abbr,
      name: t.name,
      ageGroup: t.ageGroup,
      headCoach: t.headCoach,
      wins: t.wins,
      losses: t.losses,
      playerCount: this.players.filter((p) => p.teamId === t.id).length,
      sort: t.sort,
    };
  }

  async listTeams(): Promise<Team[]> {
    return tick(demoTeams.map((t) => this.teamOf(t.id)).sort((a, b) => a.sort - b.sort));
  }

  async getTeam(teamId: string): Promise<Team> {
    return tick(this.teamOf(teamId));
  }

  async listPlayers(teamId: string): Promise<Player[]> {
    const list = this.players.filter((p) => p.teamId === teamId);
    return tick(list.sort((a, b) => Number(a.jerseyNumber) - Number(b.jerseyNumber)));
  }

  async getPlayer(playerId: string): Promise<Player> {
    const p = this.players.find((x) => x.id === playerId);
    if (!p) throw new NotFoundError('player', playerId);
    return tick(p);
  }

  async getPlayerStats(playerId: string): Promise<SeasonStats[]> {
    return tick(
      demoSeasonStats
        .filter((s) => s.playerId === playerId)
        .map((s) => ({ season: this.season + s.seasonOffset, batting: s.batting, pitching: s.pitching }))
        .sort((a, b) => a.season - b.season),
    );
  }

  private async myTeamIds(): Promise<string[]> {
    const me = await this.getMe();
    return [...new Set([...me.memberTeamIds, ...me.staffTeamIds])];
  }

  async listEvents(scope: EventScope, opts: { from?: string; limit?: number } = {}): Promise<ClubEvent[]> {
    const mine = scope.kind === 'mine' ? await this.myTeamIds() : [];
    let list = this.events.filter((e) => {
      if (scope.kind === 'team') return e.teamId === scope.teamId;
      if (scope.kind === 'mine') return e.teamId === null || mine.includes(e.teamId);
      return true;
    });
    if (opts.from) list = list.filter((e) => e.startsAt >= opts.from!);
    list = list.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    return tick(opts.limit ? list.slice(0, opts.limit) : list);
  }

  async getEvent(eventId: string): Promise<ClubEvent> {
    const e = this.events.find((x) => x.id === eventId);
    if (!e) throw new NotFoundError('event', eventId);
    return tick(e);
  }

  async listAttendance(eventId: string): Promise<Attendance[]> {
    const event = await this.getEvent(eventId);
    const me = await this.getMe();
    const isStaff = event.teamId !== null && me.staffTeamIds.includes(event.teamId);
    const visiblePlayers = isStaff
      ? this.players.filter((p) => p.teamId === event.teamId)
      : me.children.filter((c) => c.teamId === event.teamId);
    return tick(
      visiblePlayers.map(
        (p) =>
          this.attendance.find((a) => a.eventId === eventId && a.playerId === p.id) ?? {
            eventId, playerId: p.id, status: null, reason: null, checkedIn: false,
          },
      ),
    );
  }

  async getAttendanceSummary(eventId: string): Promise<AttendanceSummary> {
    const event = await this.getEvent(eventId);
    const roster = this.players.filter((p) => p.teamId === event.teamId);
    const rows = this.attendance.filter((a) => a.eventId === eventId);
    const count = (s: RsvpStatus) => rows.filter((r) => r.status === s).length;
    const going = count('going');
    const absent = count('absent');
    const maybe = count('maybe');
    return tick({ going, absent, maybe, noReply: roster.length - going - absent - maybe, total: roster.length });
  }

  async setRsvp(eventId: string, playerId: string, status: RsvpStatus, reason: AbsenceReason | null): Promise<void> {
    const existing = this.attendance.find((a) => a.eventId === eventId && a.playerId === playerId);
    const nextReason = status === 'absent' ? reason : null;
    if (existing) {
      existing.status = status;
      existing.reason = nextReason;
    } else {
      this.attendance.push({ eventId, playerId, status, reason: nextReason, checkedIn: false });
    }
    await tick(undefined);
  }

  async setCheckIn(eventId: string, playerId: string, present: boolean): Promise<void> {
    const existing = this.attendance.find((a) => a.eventId === eventId && a.playerId === playerId);
    if (existing) existing.checkedIn = present;
    else this.attendance.push({ eventId, playerId, status: null, reason: null, checkedIn: present });
    await tick(undefined);
  }

  async listPosts(filter: PostFilter, opts: { limit?: number } = {}): Promise<Post[]> {
    const mine = await this.myTeamIds();
    let list = this.posts.filter((p) => {
      if (filter === 'club') return p.teamId === null;
      if (filter === 'mine') return p.teamId !== null && mine.includes(p.teamId);
      return true;
    });
    list = list.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.publishedAt.localeCompare(a.publishedAt));
    return tick(opts.limit ? list.slice(0, opts.limit) : list);
  }

  async getPost(postId: string): Promise<Post> {
    const p = this.posts.find((x) => x.id === postId);
    if (!p) throw new NotFoundError('post', postId);
    return tick(p);
  }

  async hasRead(postId: string): Promise<boolean> {
    return tick(this.readPosts.has(postId));
  }

  async confirmRead(postId: string): Promise<void> {
    if (!this.readPosts.has(postId)) {
      this.readPosts.add(postId);
      if (postId === this.reads.postId) this.reads.readBy += 1;
    }
    await tick(undefined);
  }

  async getReadReceipt(postId: string) {
    const post = await this.getPost(postId);
    const me = await this.getMe();
    if (!post.requiresAck || !post.teamId || !me.staffTeamIds.includes(post.teamId)) return null;
    if (postId !== this.reads.postId) return { readBy: 0, audience: 0 };
    return { readBy: this.reads.readBy, audience: this.reads.audience };
  }

  private newId(group: number): string {
    // Same shape as the seeded ids, in a range the demo data does not use.
    return `00000000-0000-4000-80${String(group).padStart(2, '0')}-${String(900000000000 + this.nextId++)}`;
  }

  /** The demo user may write for their own teams only (they are not a club admin). */
  private async assertCanWrite(teamId: string | null) {
    const me = await this.getMe();
    if (!(me.isClubAdmin || (teamId !== null && me.staffTeamIds.includes(teamId)))) {
      throw new Error('not allowed');
    }
  }

  async createEvent(input: EventInput): Promise<string> {
    await this.assertCanWrite(input.teamId);
    const id = this.newId(7);
    this.events.push({ ...input, id, clubId: demoClub.id, status: 'scheduled', teamScore: null, opponentScore: null });
    return tick(id);
  }

  async updateEvent(eventId: string, input: EventInput): Promise<void> {
    const e = await this.getEvent(eventId);
    await this.assertCanWrite(e.teamId);
    await this.assertCanWrite(input.teamId);
    this.events = this.events.map((x) => (x.id === eventId ? { ...x, ...input } : x));
  }

  async setEventStatus(eventId: string, status: 'scheduled' | 'cancelled'): Promise<void> {
    const e = await this.getEvent(eventId);
    await this.assertCanWrite(e.teamId);
    this.events = this.events.map((x) => (x.id === eventId ? { ...x, status } : x));
  }

  async deleteEvent(eventId: string): Promise<void> {
    const e = await this.getEvent(eventId);
    await this.assertCanWrite(e.teamId);
    this.events = this.events.filter((x) => x.id !== eventId);
  }

  async createPost(input: PostInput): Promise<string> {
    await this.assertCanWrite(input.teamId);
    const id = this.newId(8);
    const { imageConsent: _consent, ...fields } = input;
    this.posts.push({ ...fields, id, clubId: demoClub.id, imageUrl: input.imagePath, publishedAt: new Date().toISOString() });
    return tick(id);
  }

  async updatePost(postId: string, input: PostInput): Promise<void> {
    const p = await this.getPost(postId);
    await this.assertCanWrite(p.teamId);
    await this.assertCanWrite(input.teamId);
    const { imageConsent: _consent, ...fields } = input;
    this.posts = this.posts.map((x) => (x.id === postId ? { ...x, ...fields, imageUrl: input.imagePath } : x));
  }

  async deletePost(postId: string): Promise<void> {
    const p = await this.getPost(postId);
    await this.assertCanWrite(p.teamId);
    this.posts = this.posts.filter((x) => x.id !== postId);
  }

  /** Demo mode keeps the photo on the device: the local URI is the path. */
  async uploadPostImage(localUri: string): Promise<{ path: string; url: string }> {
    return tick({ path: localUri, url: localUri });
  }

  async removePostImage(): Promise<void> {
    await tick(undefined);
  }

  async listJoinRequests(): Promise<JoinRequest[]> {
    const me = await this.getMe();
    return tick(
      this.joinRequests.filter(
        (r) => r.status === 'pending' && (me.isClubAdmin || (r.role !== 'staff' && r.teamId !== null && me.staffTeamIds.includes(r.teamId))),
      ),
    );
  }

  async approveJoin(requestId: string, o: ApproveOptions): Promise<void> {
    const r = this.joinRequests.find((x) => x.id === requestId && x.status === 'pending');
    if (!r) throw new NotFoundError('join request', requestId);
    if (r.role !== 'staff' && !o.playerId && r.teamId) {
      this.players.push({
        id: this.newId(2),
        clubId: demoClub.id,
        teamId: r.teamId,
        firstName: r.role === 'parent' ? r.childFirstName ?? '' : r.fullName.split(' ')[0],
        lastName: r.role === 'parent' ? r.childLastName ?? '' : r.fullName.split(' ').slice(1).join(' '),
        jerseyNumber: null,
        position: null,
        bats: null,
        throws: null,
        joinedYear: this.season,
        photoPath: null,
        photoStatus: null,
        photoUrl: null,
      });
    }
    r.status = 'approved';
    await tick(undefined);
  }

  async rejectJoin(requestId: string): Promise<void> {
    const r = this.joinRequests.find((x) => x.id === requestId && x.status === 'pending');
    if (!r) throw new NotFoundError('join request', requestId);
    r.status = 'rejected';
    await tick(undefined);
  }

  /** Demo players are all minors: a coach's photo waits for the parent (the demo user is Luca's parent). */
  async setPlayerPhoto(playerId: string, localUri: string): Promise<void> {
    await this.assertCanWrite((await this.getPlayer(playerId)).teamId);
    this.updatePlayer(playerId, { photoPath: localUri, photoStatus: 'pending', photoUrl: localUri });
  }

  async decidePlayerPhoto(playerId: string, approve: boolean): Promise<void> {
    if (!demoUser.childPlayerIds.includes(playerId)) throw new Error('not allowed');
    this.updatePlayer(playerId, approve ? { photoStatus: 'approved' } : { photoPath: null, photoStatus: 'declined', photoUrl: null });
  }

  async removePlayerPhoto(playerId: string): Promise<void> {
    this.updatePlayer(playerId, { photoPath: null, photoStatus: null, photoUrl: null });
  }

  async setMyAvatar(localUri: string | null): Promise<void> {
    this.avatarUrl = localUri;
    await tick(undefined);
  }

  private updatePlayer(playerId: string, patch: Partial<Player>) {
    this.players = this.players.map((p) => (p.id === playerId ? { ...p, ...patch } : p));
  }

  async listNotifications(): Promise<AppNotification[]> {
    return tick([...this.notifications].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
  }

  async markNotificationRead(id: string): Promise<void> {
    this.notifications = this.notifications.map((n) =>
      n.id === id && !n.readAt ? { ...n, readAt: new Date().toISOString() } : n,
    );
    await tick(undefined);
  }

  async markAllNotificationsRead(): Promise<void> {
    const now = new Date().toISOString();
    this.notifications = this.notifications.map((n) => (n.readAt ? n : { ...n, readAt: now }));
    await tick(undefined);
  }
}
