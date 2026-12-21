import type { AppNotification } from '@/lib/notification-text';

import { summarize } from './mappers';
import type { ClubRepository, EventScope, PostFilter } from './repository';
import { myPlayers, type Attendance, type Club, type ClubEvent, type EventInput, type MyContext, type Player, type Post, type PostInput, type RsvpStatus, type Team, type Venue } from './types';

export type FakeData = {
  club: Club;
  me: MyContext;
  teams: Team[];
  players: Player[];
  events: ClubEvent[];
  attendance: Attendance[];
  posts: Post[];
  venues: Venue[];
  notifications: AppNotification[];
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
    return this.data.players.filter((p) => p.teamId === teamId);
  }
  async getPlayer(id: string) {
    const p = this.data.players.find((x) => x.id === id);
    if (!p) throw notFound('player');
    return p;
  }

  async listEvents(scope: EventScope, opts: { from: string; to: string }) {
    const mine = new Set(myPlayers(this.data.me).map((p) => p.teamId));
    return this.data.events
      .filter((e) => e.startsAt >= opts.from && e.startsAt < opts.to)
      .filter((e) => {
        if (scope.kind === 'team') return e.teamIds.includes(scope.teamId);
        if (scope.kind === 'mine') return e.teamIds.length === 0 || e.teamIds.some((t) => mine.has(t));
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
    const roster = this.data.players.filter((p) => e.teamIds.includes(p.teamId)).map((p) => p.id);
    return summarize(await this.listAttendance(eventId), roster);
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
  async createEvent(input: EventInput) {
    const id = `e${++this.seq}`;
    this.data.events.push(this.toEvent(id, input, false));
    return id;
  }
  async updateEvent(id: string, input: EventInput) {
    const e = await this.getEvent(id);
    Object.assign(e, this.toEvent(id, input, e.cancelled));
  }
  private toEvent(id: string, i: EventInput, cancelled: boolean): ClubEvent {
    const venue = this.data.venues.find((v) => v.id === i.venueId) ?? null;
    return { id, clubId: this.clubId, teamIds: i.teamIds, kind: i.kind, title: i.title, startsAt: i.startsAt, endsAt: i.endsAt, meetAt: i.meetAt, meetPoint: i.meetPoint, venue, gameId: null, cancelled };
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
    const mine = new Set(myPlayers(this.data.me).map((p) => p.teamId));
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
}
