import type { AppNotification } from '@/lib/notification-text';

import type {
  Attendance,
  AttendanceSummary,
  Club,
  ClubEvent,
  EventInput,
  MyContext,
  Player,
  Post,
  PostInput,
  RsvpStatus,
  Team,
  Venue,
} from './types';

export type EventScope = { kind: 'mine' } | { kind: 'all' } | { kind: 'team'; teamId: string };
export type PostFilter = 'all' | 'club' | 'mine';

/** 畫面需要的所有資料存取，範圍是一個俱樂部。正式版是 SupabaseRepository，測試用 FakeRepository。 */
export interface ClubRepository {
  readonly clubId: string;
  /** 快取範圍：登入者＋俱樂部。換人登入時快取不共用。 */
  readonly scope: string;

  getClub(): Promise<Club>;
  getMe(): Promise<MyContext>;

  listTeams(): Promise<Team[]>;
  getTeam(teamId: string): Promise<Team>;
  listPlayers(teamId: string): Promise<Player[]>;
  getPlayer(playerId: string): Promise<Player>;

  listEvents(scope: EventScope, opts: { from: string; to: string }): Promise<ClubEvent[]>;
  getEvent(eventId: string): Promise<ClubEvent>;
  listAttendance(eventId: string): Promise<Attendance[]>;
  getAttendanceSummary(eventId: string): Promise<AttendanceSummary>;
  setRsvp(eventId: string, playerId: string, status: RsvpStatus, reason: string | null): Promise<void>;
  setCheckIn(eventId: string, playerId: string, present: boolean): Promise<void>;
  createEvent(input: EventInput): Promise<string>;
  updateEvent(eventId: string, input: EventInput): Promise<void>;
  setEventCancelled(eventId: string, cancelled: boolean): Promise<void>;
  deleteEvent(eventId: string): Promise<void>;
  listVenues(): Promise<Venue[]>;

  listPosts(filter: PostFilter, opts?: { limit?: number }): Promise<Post[]>;
  getPost(postId: string): Promise<Post>;
  savePost(postId: string | null, input: PostInput): Promise<string>;
  deletePost(postId: string): Promise<void>;
  uploadPostImage(localUri: string): Promise<{ path: string; url: string }>;

  listNotifications(): Promise<AppNotification[]>;
  markNotificationRead(id: string): Promise<void>;
  markAllNotificationsRead(): Promise<void>;
}
