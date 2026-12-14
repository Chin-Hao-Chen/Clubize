import type {
  AbsenceReason,
  ApproveOptions,
  ChildRequestInput,
  ClubPerson,
  EventInput,
  JoinRequest,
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

  /** Active teams; club admins can ask for archived ones too. */
  listTeams(opts?: { includeArchived?: boolean }): Promise<Team[]>;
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

  /** Club admins: any event; team staff: events of their teams. */
  createEvent(input: EventInput): Promise<string>;
  updateEvent(eventId: string, input: EventInput): Promise<void>;
  setEventStatus(eventId: string, status: 'scheduled' | 'cancelled'): Promise<void>;
  deleteEvent(eventId: string): Promise<void>;

  createPost(input: PostInput): Promise<string>;
  updatePost(postId: string, input: PostInput): Promise<void>;
  deletePost(postId: string): Promise<void>;
  /** Uploads a prepared photo (see lib/images) and returns its storage path and a URL to show it. */
  uploadPostImage(localUri: string): Promise<{ path: string; url: string }>;
  /** Removes a photo that is no longer used. */
  removePostImage(path: string): Promise<void>;

  /** Pending requests this user may decide on. */
  listJoinRequests(): Promise<JoinRequest[]>;
  approveJoin(requestId: string, options: ApproveOptions): Promise<void>;
  rejectJoin(requestId: string, note: string | null): Promise<void>;
  /** Members: ask to add one more child; the child's coaches or a club admin approve it. */
  requestChild(input: ChildRequestInput): Promise<void>;
  /** The user's own child requests that are still waiting. */
  listMyChildRequests(): Promise<JoinRequest[]>;
  /** Withdraws one of the user's own waiting requests. */
  cancelJoinRequest(requestId: string): Promise<void>;

  /**
   * Team staff and club admins: name, jersey number, position, bats/throws.
   * Throws 'jersey_taken' when a teammate already wears the number.
   */
  savePlayer(playerId: string, input: PlayerInput): Promise<void>;
  /** Coaches: upload a player's photo. Minors' photos wait for a parent's consent. */
  setPlayerPhoto(playerId: string, localUri: string): Promise<void>;
  /** Parents (or the adult player): show the photo, or decline and remove it. */
  decidePlayerPhoto(playerId: string, approve: boolean): Promise<void>;
  removePlayerPhoto(playerId: string): Promise<void>;
  /** The user's own photo; null removes it. */
  setMyAvatar(localUri: string | null): Promise<void>;

  // Team management (club admins).
  /** Creates (teamId null) or changes a team; returns its id. */
  saveTeam(teamId: string | null, input: TeamInput): Promise<string>;
  setTeamArchived(teamId: string, archived: boolean): Promise<void>;
  /** Sets the order teams are shown in everywhere; the first id comes first. */
  setTeamOrder(teamIds: string[]): Promise<void>;
  listTeamStaff(teamId: string): Promise<StaffMember[]>;
  /** Everyone in the club with an account, who could become a coach. */
  listStaffCandidates(): Promise<Person[]>;
  /** Adds, changes (role) or removes (null) a coach or manager. */
  setTeamStaff(teamId: string, userId: string, role: StaffRole | null): Promise<void>;
  /** Moves players to another team, e.g. from U12 up to U15. */
  movePlayers(playerIds: string[], teamId: string): Promise<void>;
  /** Copies the team (coaches included) for a new season; returns the new team's id. */
  startNewSeason(teamId: string, o: { season: number; movePlayers: boolean; archiveOld: boolean }): Promise<string>;
  /** Sports the club offers; the first is the main sport. */
  setClubSports(sports: SportId[]): Promise<void>;

  // Members and their roles (club admins). One account can hold several roles.
  listClubPeople(): Promise<ClubPerson[]>;
  /** A club always keeps at least one club admin. */
  setClubAdmin(userId: string, admin: boolean): Promise<void>;
  /** Adds (linked) or removes the parent role for one child. */
  setGuardian(playerId: string, userId: string, linked: boolean): Promise<void>;
  /** Links the player's own account; null unlinks it. */
  setPlayerAccount(playerId: string, userId: string | null): Promise<void>;

  // Judo module. Other sports never call these.
  /** Progress of every judoka in a group the user may see. */
  listJudoProgress(teamId: string): Promise<JudoProgress[]>;
  getJudoProgress(playerId: string): Promise<JudoProgress | null>;
  /** Grades so far, newest first. */
  listJudoGrades(playerId: string): Promise<JudoGradeRecord[]>;
  /** Coaches: record a passed grading. */
  addJudoGrade(playerId: string, record: JudoGradeRecord): Promise<void>;
  /** Null when there is none or the user may not see it. */
  getJudoProfile(playerId: string): Promise<JudoProfile | null>;
  saveJudoProfile(playerId: string, profile: JudoProfile): Promise<void>;

  listNotifications(): Promise<AppNotification[]>;
  markNotificationRead(id: string): Promise<void>;
  markAllNotificationsRead(): Promise<void>;
}
