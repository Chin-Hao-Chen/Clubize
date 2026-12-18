import { addDays, ageOn, clubDateKey, clubWallTimeToIso, currentSeason } from '../lib/dates';
import { computeProgress } from '../sports/judo/grades';
import { DEFAULT_MIN_OWN_ACCOUNT_AGE } from '../lib/privacy';
import { jerseyTakenBy } from '../lib/jersey';
import { byPlayerName, sortPlayers } from '../lib/names';
import { baseballDemo, type DemoDataset, type DemoTeam } from './demo';
import type { ClubRepository, EventScope, PostFilter } from './repository';
import type {
  AbsenceReason,
  ApproveOptions,
  ChildRequestInput,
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
  Club,
  ClubEvent,
  MyContext,
  Player,
  PlayerInput,
  Post,
  RsvpStatus,
  SeasonStats,
  Team,
} from './types';
import { myPlayers } from './types';

class NotFoundError extends Error {
  constructor(what: string, id: string) {
    super(`${what} not found: ${id}`);
  }
}

/** Small artificial delay so loading states are exercised in demo mode too. */
const tick = <T,>(value: T): Promise<T> => new Promise((r) => setTimeout(() => r(value), 60));

/**
 * In-memory repository backed by a fictional demo club (baseball by default, or judo).
 * Writes (RSVP, read receipts, notifications) live for the app session.
 */
export class DemoRepository implements ClubRepository {
  readonly mode = 'demo' as const;
  readonly clubId: string;
  private readonly data: DemoDataset;

  private readonly today: string;
  private readonly season: number;
  private events: ClubEvent[];
  private posts: Post[];
  private players: Player[];
  private joinRequests: JoinRequest[];
  /** The demo user's own child requests: nobody else is around to approve them. */
  private myChildRequests: JoinRequest[] = [];
  private nextId = 1;
  private avatarUrl: string | null = null;
  private attendance: Attendance[];
  private notifications: AppNotification[];
  private readPosts = new Set<string>();
  private reads: DemoDataset['noticeReads'];
  private judoGrades: (JudoGradeRecord & { playerId: string })[];
  private judoProfiles = new Map<string, JudoProfile>();
  private birthDates = new Map<string, string>();
  private teams: (DemoTeam & { sport: SportId; season: number | null; archived: boolean })[];
  private staff: (StaffMember & { teamId: string })[];
  private sports: SportId[];
  /** Roles of the demo user and the fictional coaches; one account may hold several. */
  private admins: Set<string>;
  private guardians: { playerId: string; userId: string }[];
  private playerAccounts = new Map<string, string>();

  constructor(now: Date = new Date(), data: DemoDataset = baseballDemo) {
    this.data = data;
    this.clubId = data.club.id;
    this.reads = { ...data.noticeReads };
    this.today = clubDateKey(now);
    this.season = currentSeason(now);

    this.players = data.players.map((p) => ({
      id: p.id,
      clubId: this.clubId,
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

    this.events = data.events.map((e) => {
      const day = addDays(this.today, e.dayOffset);
      return {
        id: e.id,
        clubId: this.clubId,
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

    this.posts = data.posts.map((p) => ({
      id: p.id,
      clubId: this.clubId,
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

    this.joinRequests = data.joinRequests.map(({ minutesAgo, ...r }) => ({
      ...r,
      status: 'pending',
      createdAt: new Date(now.getTime() - minutesAgo * 60000).toISOString(),
    }));

    this.attendance = data.attendance.map((a) => ({ ...a, checkedIn: a.checkedIn ?? false }));

    this.notifications = data.notifications.map((n) => ({
      id: n.id,
      kind: n.kind,
      title: n.title,
      body: n.body,
      link: n.link,
      createdAt: new Date(now.getTime() - n.minutesAgo * 60000).toISOString(),
      readAt: n.read ? now.toISOString() : null,
    }));

    this.sports = [...data.club.sports];
    this.teams = data.teams.map((t) => ({ ...t, sport: t.sport ?? data.club.sports[0], season: null, archived: false }));
    // Head coaches are fictional people; the demo user coaches their own teams.
    this.staff = [
      ...data.teams.map((t) => ({ teamId: t.id, userId: `coach:${t.headCoach}`, name: t.headCoach, role: 'head_coach' as const })),
      ...data.user.staffTeamIds.map((teamId) => ({ teamId, userId: data.user.id, name: data.user.displayName, role: 'coach' as const })),
    ];

    this.admins = new Set(data.user.isClubAdmin ? [data.user.id] : []);
    this.guardians = data.user.childPlayerIds.map((playerId) => ({ playerId, userId: data.user.id }));

    for (const p of data.players) {
      if (p.age !== undefined) this.birthDates.set(p.id, addDays(this.today, -Math.round(p.age * 365.25 + 40)));
    }
    this.judoGrades = (data.judo?.grades ?? []).map((g) => ({
      playerId: g.playerId, grade: g.grade, awardedOn: addDays(this.today, -g.daysAgo), examiner: g.examiner,
    }));
    for (const jp of data.judo?.profiles ?? []) {
      this.judoProfiles.set(jp.playerId, {
        weightCategory: jp.weightCategory,
        licenceNumber: jp.licenceNumber,
        licenceExpiresOn: jp.licenceExpiresInDays === null ? null : addDays(this.today, jp.licenceExpiresInDays),
      });
    }
  }

  async getClub(): Promise<Club> {
    return tick({ ...this.data.club, sports: [...this.sports] });
  }

  async getMe(): Promise<MyContext> {
    const me = this.data.user.id;
    const children = sortPlayers(this.players.filter((p) => this.isGuardian(p.id, me)));
    const own = sortPlayers(this.players.filter((p) => this.playerAccounts.get(p.id) === me));
    return tick({
      access: 'member',
      ownPlayerIds: own.map((p) => p.id),
      ownPlayers: own,
      avatarUrl: this.avatarUrl,
      userId: this.data.user.id,
      displayName: this.data.user.displayName,
      children,
      staffTeamIds: this.staff
        .filter((x) => x.userId === this.data.user.id && this.teams.some((t) => t.id === x.teamId && !t.archived))
        .map((x) => x.teamId),
      memberTeamIds: [...new Set([...children, ...own].map((c) => c.teamId))],
      isClubAdmin: this.admins.has(me),
    });
  }

  private isGuardian(playerId: string, userId: string): boolean {
    return this.guardians.some((g) => g.playerId === playerId && g.userId === userId);
  }

  private linked(ids: string[]): LinkedPlayer[] {
    return this.players
      .filter((p) => ids.includes(p.id))
      .map((p) => ({ playerId: p.id, teamId: p.teamId, firstName: p.firstName, lastName: p.lastName }))
      .sort(byPlayerName);
  }

  async listClubPeople(): Promise<ClubPerson[]> {
    const people = await this.listStaffCandidates();
    return tick(
      people.map(({ userId, name }) => ({
        userId,
        name,
        isAdmin: this.admins.has(userId),
        staff: this.staff
          .filter((x) => x.userId === userId && this.teams.some((t) => t.id === x.teamId && !t.archived))
          .map((x) => ({ teamId: x.teamId, role: x.role })),
        children: this.linked(this.guardians.filter((g) => g.userId === userId).map((g) => g.playerId)),
        ownPlayers: this.linked([...this.playerAccounts].filter(([, u]) => u === userId).map(([p]) => p)),
      })),
    );
  }

  async setClubAdmin(userId: string, admin: boolean): Promise<void> {
    await this.assertAdmin();
    if (!admin && this.admins.has(userId) && this.admins.size === 1) throw new Error('last_admin');
    if (admin) this.admins.add(userId);
    else this.admins.delete(userId);
    await tick(undefined);
  }

  async setGuardian(playerId: string, userId: string, linked: boolean): Promise<void> {
    await this.assertAdmin();
    await this.getPlayer(playerId);
    this.guardians = this.guardians.filter((g) => !(g.playerId === playerId && g.userId === userId));
    if (linked) this.guardians.push({ playerId, userId });
    await tick(undefined);
  }

  async setPlayerAccount(playerId: string, userId: string | null): Promise<void> {
    await this.assertAdmin();
    await this.getPlayer(playerId);
    if (userId === null) {
      this.playerAccounts.delete(playerId);
    } else {
      const current = this.playerAccounts.get(playerId);
      if (current && current !== userId) throw new Error('player_has_account');
      const birth = this.birthDates.get(playerId);
      if (birth && ageOn(birth, this.today) < DEFAULT_MIN_OWN_ACCOUNT_AGE) throw new Error(`under_min_age:${DEFAULT_MIN_OWN_ACCOUNT_AGE}`);
      this.playerAccounts.set(playerId, userId);
    }
    await tick(undefined);
  }

  private teamOf(id: string): Team {
    const t = this.teams.find((x) => x.id === id);
    if (!t) throw new NotFoundError('team', id);
    return {
      id: t.id,
      clubId: this.clubId,
      sport: t.sport,
      abbr: t.abbr,
      name: t.name,
      ageGroup: t.ageGroup,
      level: t.level ?? null,
      season: t.season,
      archived: t.archived,
      headCoach: this.staff.find((x) => x.teamId === t.id && x.role === 'head_coach')?.name ?? null,
      wins: t.wins,
      losses: t.losses,
      playerCount: this.players.filter((p) => p.teamId === t.id).length,
      sort: t.sort,
    };
  }

  async listTeams(opts: { includeArchived?: boolean } = {}): Promise<Team[]> {
    return tick(
      this.teams
        .filter((t) => opts.includeArchived || !t.archived)
        .map((t) => this.teamOf(t.id))
        .sort((a, b) => a.sort - b.sort),
    );
  }

  private async assertAdmin() {
    if (!(await this.getMe()).isClubAdmin) throw new Error('not allowed');
  }

  async saveTeam(teamId: string | null, i: TeamInput): Promise<string> {
    await this.assertAdmin();
    if (!this.sports.includes(i.sport)) throw new Error('sport_not_offered');
    if (teamId) {
      this.teams = this.teams.map((t) => (t.id === teamId ? { ...t, ...i } : t));
      return tick(teamId);
    }
    const id = this.newId(1);
    this.teams.push({ id, ...i, headCoach: '', wins: 0, losses: 0, sort: Math.max(0, ...this.teams.map((t) => t.sort)) + 1, season: null, archived: false });
    return tick(id);
  }

  async setTeamArchived(teamId: string, archived: boolean): Promise<void> {
    await this.assertAdmin();
    this.teams = this.teams.map((t) => (t.id === teamId ? { ...t, archived } : t));
  }

  async setTeamOrder(teamIds: string[]): Promise<void> {
    await this.assertAdmin();
    const pos = new Map(teamIds.map((id, i) => [id, i + 1]));
    this.teams = this.teams.map((t) => (pos.has(t.id) ? { ...t, sort: pos.get(t.id)! } : t));
  }

  async listTeamStaff(teamId: string): Promise<StaffMember[]> {
    const order = { head_coach: 0, coach: 1, team_admin: 2 };
    return tick(
      this.staff.filter((x) => x.teamId === teamId).map(({ teamId: _t, ...m }) => m).sort((a, b) => order[a.role] - order[b.role]),
    );
  }

  async listStaffCandidates(): Promise<Person[]> {
    await this.assertAdmin();
    const people = new Map<string, string>([[this.data.user.id, this.data.user.displayName]]);
    for (const x of this.staff) people.set(x.userId, x.name);
    return tick([...people].map(([userId, name]) => ({ userId, name })).sort((a, b) => a.name.localeCompare(b.name)));
  }

  async setTeamStaff(teamId: string, userId: string, role: StaffRole | null): Promise<void> {
    await this.assertAdmin();
    const name = (await this.listStaffCandidates()).find((p) => p.userId === userId)?.name ?? '';
    this.staff = this.staff.filter((x) => !(x.teamId === teamId && x.userId === userId));
    if (role) this.staff.push({ teamId, userId, name, role });
  }

  async movePlayers(playerIds: string[], teamId: string): Promise<void> {
    await this.assertAdmin();
    this.players = this.players.map((p) => (playerIds.includes(p.id) ? { ...p, teamId } : p));
    await tick(undefined);
  }

  async startNewSeason(teamId: string, o: { season: number; movePlayers: boolean; archiveOld: boolean }): Promise<string> {
    await this.assertAdmin();
    const old = this.teams.find((t) => t.id === teamId);
    if (!old) throw new NotFoundError('team', teamId);
    const id = this.newId(1);
    this.teams.push({ ...old, id, season: o.season, archived: false, wins: 0, losses: 0 });
    this.staff.push(...this.staff.filter((x) => x.teamId === teamId).map((x) => ({ ...x, teamId: id })));
    if (o.movePlayers) this.players = this.players.map((p) => (p.teamId === teamId ? { ...p, teamId: id } : p));
    if (o.archiveOld) this.teams = this.teams.map((t) => (t.id === teamId ? { ...t, archived: true } : t));
    return tick(id);
  }

  async setClubSports(sports: SportId[]): Promise<void> {
    await this.assertAdmin();
    if (!sports.length) throw new Error('at least one sport');
    if (this.teams.some((t) => !sports.includes(t.sport))) throw new Error('sport_in_use');
    this.sports = [...sports];
    await tick(undefined);
  }

  async getTeam(teamId: string): Promise<Team> {
    return tick(this.teamOf(teamId));
  }

  async listPlayers(teamId: string): Promise<Player[]> {
    const list = this.players.filter((p) => p.teamId === teamId);
    return tick(sortPlayers(list));
  }

  async getPlayer(playerId: string): Promise<Player> {
    const p = this.players.find((x) => x.id === playerId);
    if (!p) throw new NotFoundError('player', playerId);
    return tick(p);
  }

  async getPlayerStats(playerId: string): Promise<SeasonStats[]> {
    return tick(
      this.data.seasonStats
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
      : myPlayers(me).filter((c) => c.teamId === event.teamId);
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
    this.events.push({ ...input, id, clubId: this.clubId, status: 'scheduled', teamScore: null, opponentScore: null });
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
    this.posts.push({ ...fields, id, clubId: this.clubId, imageUrl: input.imagePath, publishedAt: new Date().toISOString() });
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
        clubId: this.clubId,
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

  async requestChild(i: ChildRequestInput): Promise<void> {
    const same = (first: string | null, last: string | null) =>
      (first ?? '').toLowerCase() === i.firstName.trim().toLowerCase() && (last ?? '').toLowerCase() === i.lastName.trim().toLowerCase();
    if (this.myChildRequests.some((r) => same(r.childFirstName, r.childLastName))) throw new Error('already requested');
    if ((await this.getMe()).children.some((c) => same(c.firstName, c.lastName))) throw new Error('already your child');
    this.myChildRequests.push({
      id: this.newId(9),
      role: 'parent',
      teamId: i.teamId,
      fullName: this.data.user.displayName,
      email: null,
      birthDate: null,
      childFirstName: i.firstName.trim(),
      childLastName: i.lastName.trim(),
      childBirthDate: i.birthDate,
      message: i.message,
      status: 'pending',
      createdAt: new Date().toISOString(),
    });
    await tick(undefined);
  }

  async listMyChildRequests(): Promise<JoinRequest[]> {
    return tick([...this.myChildRequests]);
  }

  async cancelJoinRequest(requestId: string): Promise<void> {
    this.myChildRequests = this.myChildRequests.filter((r) => r.id !== requestId);
    await tick(undefined);
  }

  async rejectJoin(requestId: string): Promise<void> {
    const r = this.joinRequests.find((x) => x.id === requestId && x.status === 'pending');
    if (!r) throw new NotFoundError('join request', requestId);
    r.status = 'rejected';
    await tick(undefined);
  }

  async savePlayer(playerId: string, input: PlayerInput): Promise<void> {
    const player = await this.getPlayer(playerId);
    await this.assertCanWrite(player.teamId);
    const teammates = this.players.filter((p) => p.teamId === player.teamId);
    if (input.jerseyNumber !== null && jerseyTakenBy(teammates, playerId, input.jerseyNumber)) throw new Error('jersey_taken');
    this.updatePlayer(playerId, { ...input });
    await tick(undefined);
  }

  /** Demo players are all minors: a coach's photo waits for the parent (the demo user is Luca's parent). */
  async setPlayerPhoto(playerId: string, localUri: string): Promise<void> {
    await this.assertCanWrite((await this.getPlayer(playerId)).teamId);
    this.updatePlayer(playerId, { photoPath: localUri, photoStatus: 'pending', photoUrl: localUri });
  }

  async decidePlayerPhoto(playerId: string, approve: boolean): Promise<void> {
    if (!this.isGuardian(playerId, this.data.user.id)) throw new Error('not allowed');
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

  private judoProgressOf(playerId: string): JudoProgress {
    const practices = new Map(this.events.filter((e) => e.type === 'practice' && e.status !== 'cancelled').map((e) => [e.id, e]));
    const attended = this.attendance
      .filter((a) => a.playerId === playerId && a.checkedIn && practices.has(a.eventId))
      .map((a) => clubDateKey(new Date(practices.get(a.eventId)!.startsAt)));
    const birth = this.birthDates.get(playerId);
    return computeProgress({
      playerId,
      grades: this.judoGrades.filter((g) => g.playerId === playerId),
      attended,
      age: birth ? ageOn(birth, this.today) : null,
      rules: this.data.judo?.rules ?? [],
    });
  }

  async listJudoProgress(teamId: string): Promise<JudoProgress[]> {
    return tick(this.players.filter((p) => p.teamId === teamId).map((p) => this.judoProgressOf(p.id)));
  }

  async getJudoProgress(playerId: string): Promise<JudoProgress | null> {
    await this.getPlayer(playerId);
    return tick(this.judoProgressOf(playerId));
  }

  async listJudoGrades(playerId: string): Promise<JudoGradeRecord[]> {
    return tick(
      this.judoGrades
        .filter((g) => g.playerId === playerId)
        .map(({ playerId: _p, ...g }) => g)
        .sort((a, b) => b.awardedOn.localeCompare(a.awardedOn)),
    );
  }

  async addJudoGrade(playerId: string, record: JudoGradeRecord): Promise<void> {
    await this.assertCanWrite((await this.getPlayer(playerId)).teamId);
    this.judoGrades = this.judoGrades.filter((g) => !(g.playerId === playerId && g.grade === record.grade));
    this.judoGrades.push({ ...record, playerId });
    await tick(undefined);
  }

  /** Like the database: the judoka's parents and the group's coaches only. */
  private async canSeePrivate(playerId: string): Promise<boolean> {
    const me = await this.getMe();
    const p = await this.getPlayer(playerId);
    return me.isClubAdmin || me.staffTeamIds.includes(p.teamId) || this.isGuardian(playerId, this.data.user.id);
  }

  async getJudoProfile(playerId: string): Promise<JudoProfile | null> {
    if (!(await this.canSeePrivate(playerId))) return tick(null);
    return tick(this.judoProfiles.get(playerId) ?? null);
  }

  async saveJudoProfile(playerId: string, profile: JudoProfile): Promise<void> {
    await this.assertCanWrite((await this.getPlayer(playerId)).teamId);
    this.judoProfiles.set(playerId, profile);
    await tick(undefined);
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
