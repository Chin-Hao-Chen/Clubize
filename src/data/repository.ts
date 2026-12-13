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
  ReadReceipt,
  RsvpStatus,
  SeasonStats,
  Team,
} from './types';

export type EventScope = { kind: 'mine' } | { kind: 'all' } | { kind: 'team'; teamId: string };
export type PostFilter = 'all' | 'club' | 'mine';

/**
 * Everything the screens need, scoped to one club. Two implementations:
 * DemoRepository (in memory, no account needed) and SupabaseRepository.
 */
export interface ClubRepository {
  readonly mode: 'demo' | 'supabase';
  readonly clubId: string;

  getClub(): Promise<Club>;
  getMe(): Promise<MyContext>;

  listTeams(): Promise<Team[]>;
  getTeam(teamId: string): Promise<Team>;
  listPlayers(teamId: string): Promise<Player[]>;
  getPlayer(playerId: string): Promise<Player>;
  getPlayerStats(playerId: string): Promise<SeasonStats[]>;

  listEvents(scope: EventScope, opts?: { from?: string; limit?: number }): Promise<ClubEvent[]>;
  getEvent(eventId: string): Promise<ClubEvent>;
  /** Attendance rows the user can see for an event (own children, or whole team for staff). */
  listAttendance(eventId: string): Promise<Attendance[]>;
  getAttendanceSummary(eventId: string): Promise<AttendanceSummary>;
  setRsvp(eventId: string, playerId: string, status: RsvpStatus, reason: AbsenceReason | null): Promise<void>;
  setCheckIn(eventId: string, playerId: string, present: boolean): Promise<void>;

  listPosts(filter: PostFilter, opts?: { limit?: number }): Promise<Post[]>;
  getPost(postId: string): Promise<Post>;
  hasRead(postId: string): Promise<boolean>;
  confirmRead(postId: string): Promise<void>;
  /** Only staff of the post's team get a value; others get null. */
  getReadReceipt(postId: string): Promise<ReadReceipt | null>;

  listNotifications(): Promise<AppNotification[]>;
  markNotificationRead(id: string): Promise<void>;
  markAllNotificationsRead(): Promise<void>;
}
