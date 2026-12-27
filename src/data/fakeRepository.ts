import type { AppNotification } from '@/lib/notification-text';
import type { Role } from '@/lib/roles';

import { attendingIds, summarize } from './mappers';
import { hasTeam } from '@/lib/schedule';
import type { ClubRepository, EventScope, PostFilter } from './repository';
import { myPlayers, type Attendance, type ChildRequest, type Member, type NewPlayerInput, type Club, type ClubEvent, type EventInput, type LinkRelation, type MyContext, type MyRead, type Player, type PlayerName, type Post, type PostInput, type Reader, type RosterEntry, type RsvpStatus, type Team, type TeamJoin, type Venue } from './types';

export type FakeData = {
  club: Club;
  me: MyContext;
  teams: Team[];
  players: Player[];
  events: ClubEvent[];
  attendance: Attendance[];
  posts: Post[];
  myReads?: MyRead[];
  readers?: Record<string, Reader[]>;
  venues: Venue[];
  notifications: AppNotification[];
  members?: Member[];
  teamStaff?: { teamId: string; userId: string }[];
  childRequests?: ChildRequest[];
  teamJoins?: TeamJoin[];
};

const notFound = (what: string) => new Error(`${what} not found`);

/** 記憶體版的資料存取，只給測試用。 */
export class FakeRepository implements ClubRepository {
  private seq = 0;
  constructor(private data: FakeData) {}
  get scope() {
    return `${this.data.me.userId}:${this.clubId}`;
  }

  get clubId() {
    return this.data.club.id;
  }

  async getClub() {
    return this.data.club;
  }
  async getMe() {
    return this.data.me;
  }
  async listTeams() {
    return this.data.teams.filter((t) => !t.archived);
  }
  async getTeam(id: string) {
    const t = this.data.teams.find((x) => x.id === id);
    if (!t) throw notFound('team');
    return t;
  }
  async listPlayers(teamId: string) {
    return this.data.players.filter((p) => p.teamIds.includes(teamId)).map((p) => ({ ...p, teamId }));
  }
  async listClubPlayers() {
    const active = new Set((await this.listTeams()).map((t) => t.id));
    return this.data.players.filter((p) => !p.teamIds.length || p.teamIds.some((t) => active.has(t)));
  }
  async getPlayer(id: string) {
    const p = this.data.players.find((x) => x.id === id);
    if (!p) throw notFound('player');
    return p;
  }

  async listEvents(scope: EventScope, opts: { from: string; to: string }) {
    const mine = new Set(myPlayers(this.data.me).flatMap((p) => p.teamIds));
    return this.data.events
      .filter((e) => e.startsAt >= opts.from && e.startsAt < opts.to)
      .filter((e) => {
        if (scope.kind === 'team') return e.teamIds.includes(scope.teamId);
        if (scope.kind === 'mine') return !hasTeam(this.data.me) || e.teamIds.length === 0 || e.teamIds.some((t) => mine.has(t));
        return true;
      })
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  }
  async getEvent(id: string) {
    const e = this.data.events.find((x) => x.id === id);
    if (!e) throw notFound('event');
    return e;
  }
  async listAttendance(eventId: string) {
    return this.data.attendance.filter((a) => a.eventId === eventId);
  }
  async getAttendanceSummary(eventId: string) {
    const e = await this.getEvent(eventId);
    const roster = this.data.players.filter((p) => p.teamIds.some((t) => e.teamIds.includes(t))).map((p) => p.id);
    const rows = await this.listAttendance(eventId);
    return summarize(rows, attendingIds(e.kind, roster, rows));
  }
  private upsertAttendance(eventId: string, playerId: string, change: Partial<Attendance>) {
    const i = this.data.attendance.findIndex((a) => a.eventId === eventId && a.playerId === playerId);
    const prev: Attendance = i >= 0 ? this.data.attendance[i] : { eventId, playerId, status: null, reason: null, checkedIn: false };
    const next = { ...prev, ...change };
    if (i >= 0) this.data.attendance[i] = next;
    else this.data.attendance.push(next);
  }
  async setRsvp(eventId: string, playerId: string, status: RsvpStatus, reason: string | null) {
    this.upsertAttendance(eventId, playerId, { status, reason: status === 'absent' ? reason : null });
  }
  async setCheckIn(eventId: string, playerId: string, present: boolean) {
    this.upsertAttendance(eventId, playerId, { checkedIn: present });
  }
  async createEvent(input: EventInput, starts: string[] = [input.startsAt]) {
    const ids = starts.map((startsAt) => {
      const id = `e${++this.seq}`;
      this.data.events.push(this.toEvent(id, { ...input, startsAt }, false));
      return id;
    });
    return ids[0];
  }
  async updateEvent(id: string, input: EventInput) {
    const e = await this.getEvent(id);
    Object.assign(e, this.toEvent(id, input, e.cancelled));
  }
  private toEvent(id: string, i: EventInput, cancelled: boolean): ClubEvent {
    const venue = this.data.venues.find((v) => v.id === i.venueId) ?? null;
    return { id, clubId: this.clubId, teamIds: i.teamIds, kind: i.kind, title: i.title, startsAt: i.startsAt, endsAt: i.endsAt, meetAt: i.meetAt, meetPoint: i.meetPoint, venue, gameId: null, cancelled, notes: i.notes };
  }
  async setEventCancelled(id: string, cancelled: boolean) {
    (await this.getEvent(id)).cancelled = cancelled;
  }
  async deleteEvent(id: string) {
    this.data.events = this.data.events.filter((e) => e.id !== id);
    this.data.attendance = this.data.attendance.filter((a) => a.eventId !== id);
  }
  async listVenues() {
    return this.data.venues;
  }

  async listPosts(filter: PostFilter, opts?: { limit?: number }) {
    const mine = new Set(myPlayers(this.data.me).flatMap((p) => p.teamIds));
    const list = this.data.posts.filter((p) => {
      if (filter === 'club') return p.teamIds.length === 0;
      if (filter === 'mine') return p.teamIds.length === 0 || p.teamIds.some((t) => mine.has(t));
      return true;
    });
    return list.slice(0, opts?.limit ?? list.length);
  }
  async getPost(id: string) {
    const p = this.data.posts.find((x) => x.id === id);
    if (!p) throw notFound('post');
    return p;
  }
  async savePost(id: string | null, input: PostInput) {
    const postId = id ?? `a${++this.seq}`;
    const post: Post = { id: postId, clubId: this.clubId, ...input, imageUrl: null, createdAt: new Date().toISOString(), authorId: this.data.me.userId };
    this.data.posts = [post, ...this.data.posts.filter((p) => p.id !== postId)];
    return postId;
  }
  async deletePost(id: string) {
    this.data.posts = this.data.posts.filter((p) => p.id !== id);
  }
  async listMyReads() {
    return this.data.myReads ?? [];
  }
  async confirmRead(postId: string) {
    this.data.myReads = (this.data.myReads ?? []).map((r) => (r.postId === postId ? { ...r, readAt: r.readAt ?? new Date().toISOString() } : r));
  }
  async getReadReport(postId: string) {
    return this.data.readers?.[postId] ?? [];
  }
  async uploadPostImage(localUri: string) {
    return { path: `fake/${localUri}`, url: localUri };
  }

  async listNotifications() {
    return this.data.notifications;
  }
  async markNotificationRead(id: string) {
    const n = this.data.notifications.find((x) => x.id === id);
    if (n) n.read_at = new Date().toISOString();
  }
  async markAllNotificationsRead() {
    for (const n of this.data.notifications) n.read_at ??= new Date().toISOString();
  }

  // ---------- 成員與角色 ----------
  private get members() {
    return (this.data.members ??= []);
  }
  private get requests() {
    return (this.data.childRequests ??= []);
  }
  async listMembers() {
    return this.members;
  }
  async setMemberRole(userId: string, role: Role) {
    const m = this.members.find((x) => x.userId === userId);
    if (!m) throw notFound('member');
    if (m.role === 'admin' && role !== 'admin' && this.members.filter((x) => x.role === 'admin').length === 1) throw new Error('last admin');
    m.role = role;
    if (role === 'member') this.data.teamStaff = (this.data.teamStaff ?? []).filter((x) => x.userId !== userId);
  }
  async setMemberTitle(userId: string, title: string | null) {
    const m = this.members.find((x) => x.userId === userId);
    if (m) m.title = title;
  }
  async removeMember(userId: string) {
    const m = this.members.find((x) => x.userId === userId);
    if (m?.role === 'admin' && this.members.filter((x) => x.role === 'admin').length === 1) throw new Error('last admin');
    this.data.members = this.members.filter((x) => x.userId !== userId);
  }
  async linkPlayerUser(playerId: string, userId: string | null) {
    const p = await this.getPlayer(playerId);
    p.userId = userId;
    const others = this.data.me.ownPlayers.filter((x) => x.id !== playerId);
    this.data.me.ownPlayers = userId === this.data.me.userId ? [...others, p] : others;
  }
  async addGuardian(playerId: string, userId: string) {
    const m = this.members.find((x) => x.userId === userId);
    if (m && !m.childIds.includes(playerId)) m.childIds.push(playerId);
    if (userId === this.data.me.userId && !this.data.me.children.some((c) => c.id === playerId)) this.data.me.children.push(await this.getPlayer(playerId));
  }
  async removeGuardian(playerId: string, userId: string) {
    const m = this.members.find((x) => x.userId === userId);
    if (m) m.childIds = m.childIds.filter((id) => id !== playerId);
    if (userId === this.data.me.userId) this.data.me.children = this.data.me.children.filter((c) => c.id !== playerId);
  }
  async unlinkMe(playerId: string) {
    await this.removeGuardian(playerId, this.data.me.userId);
    this.data.me.ownPlayers = this.data.me.ownPlayers.filter((p) => p.id !== playerId);
  }
  async listTeamStaff(teamId: string) {
    return (this.data.teamStaff ?? [])
      .filter((x) => x.teamId === teamId)
      .map((x) => ({ userId: x.userId, name: this.data.members?.find((m) => m.userId === x.userId)?.name ?? '' }));
  }
  async listStaffTeams(userId: string) {
    return (this.data.teamStaff ?? []).filter((x) => x.userId === userId).map((x) => x.teamId);
  }
  async setTeamStaff(teamId: string, userId: string, on: boolean) {
    const list = (this.data.teamStaff ?? []).filter((x) => !(x.teamId === teamId && x.userId === userId));
    this.data.teamStaff = on ? [...list, { teamId, userId }] : list;
  }
  async addPlayer(teamId: string | null, input: NewPlayerInput) {
    const id = `new-player-${++this.seq}`;
    this.data.players.push({
      id, teamId, teamIds: teamId ? [teamId] : [], firstName: input.firstName, lastName: input.lastName,
      jerseyNumber: input.jersey === null ? null : String(input.jersey), position: input.position, bats: input.bats ?? null, throws: input.throws ?? null, userId: null,
    });
    return id;
  }
  async updateRosterEntry(_teamId: string, playerId: string, e: RosterEntry, name?: PlayerName) {
    const p = await this.getPlayer(playerId);
    Object.assign(p, { jerseyNumber: e.jersey === null ? null : String(e.jersey), position: e.position, bats: e.bats, throws: e.throws, ...name });
  }
  async endRosterEntry(teamId: string, playerId: string) {
    const p = await this.getPlayer(playerId);
    p.teamIds = p.teamIds.filter((t) => t !== teamId);
  }
  async listChildRequests() {
    return this.requests;
  }
  async requestPlayerLink(playerId: string, relation: LinkRelation) {
    const same = this.requests.find((r) => r.status === 'pending' && r.playerId === playerId && r.relation === relation && r.requestedBy === this.data.me.userId);
    if (same) return same.id;
    const id = `r${++this.seq}`;
    this.requests.push({
      id, teamId: null, playerId, firstName: null, lastName: null,
      relation, status: 'pending', requestedBy: this.data.me.userId, requesterName: this.data.me.displayName, createdAt: new Date().toISOString(),
    });
    return id;
  }
  async createMyPlayer(name: PlayerName, relation: LinkRelation) {
    const id = await this.addPlayer(null, { ...name, jersey: null, position: null });
    if (relation === 'self') await this.linkPlayerUser(id, this.data.me.userId);
    else await this.addGuardian(id, this.data.me.userId);
    return id;
  }
  async addExistingPlayer(teamId: string, playerId: string, entry: RosterEntry) {
    const p = await this.getPlayer(playerId);
    if (p.teamIds.includes(teamId)) return;
    p.teamId ??= teamId;
    p.teamIds.push(teamId);
    await this.updateRosterEntry(teamId, playerId, entry);
  }
  private get joins() {
    return (this.data.teamJoins ??= []);
  }
  private pendingJoin(id: string) {
    const j = this.joins.find((x) => x.id === id && x.status === 'pending');
    if (!j) throw notFound('request');
    return j;
  }
  async listTeamJoins() {
    return this.joins;
  }
  async requestTeamJoin(teamId: string, playerId: string) {
    const same = this.joins.find((j) => j.status === 'pending' && j.teamId === teamId && j.playerId === playerId);
    if (same) return same.id;
    const id = `j${++this.seq}`;
    this.joins.push({ id, teamId, playerId, status: 'pending', requestedBy: this.data.me.userId, requesterName: this.data.me.displayName, createdAt: new Date().toISOString() });
    return id;
  }
  async cancelTeamJoin(id: string) {
    this.pendingJoin(id).status = 'cancelled';
  }
  async decideTeamJoin(id: string, approve: boolean, jersey: number | null) {
    const j = this.pendingJoin(id);
    const { bats, throws } = await this.getPlayer(j.playerId);
    if (approve) await this.addExistingPlayer(j.teamId, j.playerId, { jersey, position: null, bats, throws });
    j.status = approve ? 'approved' : 'declined';
  }
  async cancelChildLink(id: string) {
    const r = this.requests.find((x) => x.id === id && x.status === 'pending');
    if (!r) throw notFound('request');
    r.status = 'cancelled';
  }
  async decideChildLink(id: string, approve: boolean, jersey: number | null) {
    const r = this.requests.find((x) => x.id === id && x.status === 'pending');
    if (!r) throw notFound('request');
    r.status = approve ? 'approved' : 'declined';
    if (!approve) return null;
    const playerId = r.playerId ?? (await this.addPlayer(r.teamId, { firstName: r.firstName ?? '', lastName: r.lastName ?? '', jersey, position: null }));
    if (r.relation === 'self') await this.linkPlayerUser(playerId, r.requestedBy);
    else await this.addGuardian(playerId, r.requestedBy);
    return playerId;
  }
  async deleteMyAccount() {
    if (this.members.find((x) => x.userId === this.data.me.userId)?.role === 'admin' && this.members.filter((x) => x.role === 'admin').length === 1) {
      throw new Error('last admin');
    }
  }

  async createTeam(name: string) {
    const id = `new-team-${++this.seq}`;
    this.data.teams.push({ ...this.data.teams[0], id, name: name.trim(), shortName: null, playerCount: 0, archived: false });
    return id;
  }
  async setTeamShortName(teamId: string, shortName: string | null) {
    this.data.teams = this.data.teams.map((x) => (x.id === teamId ? { ...x, shortName } : x));
  }
  async createVenue(name: string) {
    const id = `new-venue-${++this.seq}`;
    this.data.venues.push({ id, name: name.trim(), address: null });
    return id;
  }
  async getAttendanceRate(_playerId: string, _year: number) {
    return { expected: 0, present: 0 };
  }
  async listGuestTeams() {
    return [];
  }
  async listGames() {
    return [];
  }
  async listLiveGames() {
    return [];
  }
  async listPlayerStats(_playerIds: string[]) {
    return {};
  }
  async getPlayerStats(_playerId: string) {
    return [];
  }
}
