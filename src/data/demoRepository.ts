import { addDays, clubDateKey, clubWallTimeToIso, currentSeason } from '../lib/dates';
import {
  demoAttendance,
  demoClub,
  demoEvents,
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
  private readonly events: ClubEvent[];
  private readonly posts: Post[];
  private readonly players: Player[];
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
      publishedAt: new Date(now.getTime() - 3600_000 + p.dayOffset * 86400_000).toISOString(),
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
