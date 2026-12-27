import type { AppNotification } from '@/lib/notification-text';
import type { Role } from '@/lib/roles';

import type {
  Attendance,
  AttendanceSummary,
  ChildRequest,
  LinkRelation,
  Club,
  ClubEvent,
  EventInput,
  GameListItem,
  Member,
  MyContext,
  MyRead,
  NewPlayerInput,
  Player,
  PlayerName,
  Post,
  PostInput,
  Reader,
  RosterEntry,
  RsvpStatus,
  SeasonStats,
  Team,
  TeamJoin,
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
  /** 全俱樂部的球員，包含沒有球隊的；一人多隊只列一次。 */
  listClubPlayers(): Promise<Player[]>;
  getPlayer(playerId: string): Promise<Player>;

  listEvents(scope: EventScope, opts: { from: string; to: string }): Promise<ClubEvent[]>;
  getEvent(eventId: string): Promise<ClubEvent>;
  listAttendance(eventId: string): Promise<Attendance[]>;
  getAttendanceSummary(eventId: string): Promise<AttendanceSummary>;
  setRsvp(eventId: string, playerId: string, status: RsvpStatus, reason: string | null): Promise<void>;
  setCheckIn(eventId: string, playerId: string, present: boolean): Promise<void>;
  /** starts 給多個開始時間就是每週重複；回傳第一個活動的 id。 */
  createEvent(input: EventInput, starts?: string[]): Promise<string>;
  updateEvent(eventId: string, input: EventInput): Promise<void>;
  setEventCancelled(eventId: string, cancelled: boolean): Promise<void>;
  deleteEvent(eventId: string): Promise<void>;
  listVenues(): Promise<Venue[]>;

  listPosts(filter: PostFilter, opts?: { limit?: number }): Promise<Post[]>;
  getPost(postId: string): Promise<Post>;
  savePost(postId: string | null, input: PostInput): Promise<string>;
  deletePost(postId: string): Promise<void>;
  /** 需要我確認的公告，包含已經確認的。 */
  listMyReads(): Promise<MyRead[]>;
  confirmRead(postId: string): Promise<void>;
  /** 誰讀了、誰還沒讀：只有管理員與教練。 */
  getReadReport(postId: string): Promise<Reader[]>;
  uploadPostImage(localUri: string): Promise<{ path: string; url: string }>;

  // 成員與角色（第 2 批）
  listMembers(): Promise<Member[]>;
  setMemberRole(userId: string, role: Role): Promise<void>;
  setMemberTitle(userId: string, title: string | null): Promise<void>;
  removeMember(userId: string): Promise<void>;
  linkPlayerUser(playerId: string, userId: string | null): Promise<void>;
  addGuardian(playerId: string, userId: string): Promise<void>;
  removeGuardian(playerId: string, userId: string): Promise<void>;
  unlinkMe(playerId: string): Promise<void>;
  /** 每隊負責教練的名字（俱樂部成員都看得到）。 */
  listTeamStaff(teamId: string): Promise<{ userId: string; name: string }[]>;
  /** 這位成員負責哪些球隊（球隊 id）。 */
  listStaffTeams(userId: string): Promise<string[]>;
  setTeamStaff(teamId: string, userId: string, on: boolean): Promise<void>;
  /** teamId 為 null：先不分隊。 */
  addPlayer(teamId: string | null, input: NewPlayerInput): Promise<string>;
  updateRosterEntry(teamId: string, playerId: string, entry: RosterEntry, name?: PlayerName): Promise<void>;
  endRosterEntry(teamId: string, playerId: string): Promise<void>;
  listChildRequests(): Promise<ChildRequest[]>;
  /** 連結已有的球員，要教練核准。 */
  requestPlayerLink(playerId: string, relation: LinkRelation): Promise<string>;
  /** 新建自己或小孩的球員資料，不用核准，還沒有球隊。 */
  createMyPlayer(name: PlayerName, relation: LinkRelation): Promise<string>;
  cancelChildLink(id: string): Promise<void>;
  /** 核准回傳球員 id；拒絕回傳 null。 */
  decideChildLink(id: string, approve: boolean, jersey: number | null): Promise<string | null>;
  addExistingPlayer(teamId: string, playerId: string, entry: RosterEntry): Promise<void>;
  listTeamJoins(): Promise<TeamJoin[]>;
  requestTeamJoin(teamId: string, playerId: string): Promise<string>;
  cancelTeamJoin(id: string): Promise<void>;
  decideTeamJoin(id: string, approve: boolean, jersey: number | null): Promise<void>;
  deleteMyAccount(): Promise<void>;
  // ---------- 補齊 main 版功能 ----------
  createTeam(name: string): Promise<string>;
  /** 改球隊縮寫（最多 3 個字，null 表示清空）：管理員或該隊負責教練。 */
  setTeamShortName(teamId: string, shortName: string | null): Promise<void>;
  createVenue(name: string): Promise<string>;
  /** 今年已點名、未取消的練習：應到與實到次數。 */
  getAttendanceRate(playerId: string, year: number): Promise<{ expected: number; present: number }>;
  // ---------- 第 3 批：比賽 ----------
  /** 代管的訪客球隊（當作對手）。 */
  listGuestTeams(): Promise<{ id: string; name: string }[]>;
  /** 俱樂部球隊參加的比賽（不含取消），新的在前。 */
  listGames(): Promise<GameListItem[]>;
  /** 俱樂部正在進行的比賽。 */
  listLiveGames(): Promise<GameListItem[]>;
  /** 球員每季成績（只算每場的正式記錄）。 */
  getPlayerStats(playerId: string): Promise<SeasonStats[]>;
  /** 多位球員的每季成績，以球員 id 為鍵；沒有成績的球員不在裡面。 */
  listPlayerStats(playerIds: string[]): Promise<Record<string, SeasonStats[]>>;

  listNotifications(): Promise<AppNotification[]>;
  markNotificationRead(id: string): Promise<void>;
  markAllNotificationsRead(): Promise<void>;
}
