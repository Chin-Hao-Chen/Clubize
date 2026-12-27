/**
 * App 內的資料型別，對應新的共享資料庫（supabase/migrations）。
 * 使用者輸入的文字一律是單一語言字串。
 */
import type { Role } from '@/lib/roles';

export const LANGS = ['zh-Hant', 'en', 'fr', 'de'] as const;
export type Lang = (typeof LANGS)[number];

export type Club = {
  id: string;
  name: string;
  logoUrl: string | null;
  /** 俱樂部簡介。 */
  description?: string | null;
  /** 我在這個俱樂部的權限。 */
  role: Role;
};

export type Team = {
  id: string;
  clubId: string;
  name: string;
  shortName: string | null;
  color: string | null;
  archived: boolean;
  playerCount: number;
};

export type Bats = 'R' | 'L' | 'S';
export type Throws = 'R' | 'L';
export type Position = 'P' | 'C' | '1B' | '2B' | '3B' | 'SS' | 'LF' | 'CF' | 'RF' | 'UT';
export const POSITIONS: Position[] = ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'UT'];

export type Player = {
  id: string;
  /** 這筆資料所屬的球隊（在名單畫面就是那一隊）；沒有球隊時為 null。 */
  teamId: string | null;
  /** 球員在這個俱樂部所在的所有球隊（一人多隊）。 */
  teamIds: string[];
  firstName: string;
  lastName: string;
  jerseyNumber: string | null;
  /** 守備位置，多個用逗號分隔（P,SS），第一個是主守位；見 src/lib/positions.ts。 */
  position: string | null;
  bats: Bats | null;
  throws: Throws | null;
  /** 球員本人的帳號；沒有綁定時為 null。 */
  userId: string | null;
};

/** Counting stats for batting. Rates (AVG, OBP…) are derived in src/lib/stats.ts. */
export type BattingLine = {
  g: number;
  ab: number;
  r: number;
  h: number;
  doubles: number;
  triples: number;
  hr: number;
  rbi: number;
  bb: number;
  hbp: number;
  sf: number;
  so: number;
  sb: number;
};

export type PitchingLine = {
  g: number;
  /** Outs recorded; 3 outs = 1 inning. */
  outs: number;
  h: number;
  r: number;
  er: number;
  bb: number;
  so: number;
  w: number;
  l: number;
  sv: number;
};

export type SeasonStats = {
  season: number;
  batting: BattingLine | null;
  pitching: PitchingLine | null;
};

export type EventKind = 'practice' | 'game' | 'other';

export type Venue = { id: string; name: string; address?: string | null };

export type ClubEvent = {
  id: string;
  clubId: string;
  /** 活動所屬的球隊；空陣列代表全俱樂部。 */
  teamIds: string[];
  kind: EventKind;
  title: string;
  startsAt: string;
  endsAt: string | null;
  meetAt: string | null;
  meetPoint: string | null;
  venue: Venue | null;
  gameId: string | null;
  game?: EventGameInfo | null;
  cancelled: boolean;
  /** 活動備註。 */
  notes?: string | null;
};

export type RsvpStatus = 'going' | 'absent' | 'maybe';
export type AbsenceReason = 'sick' | 'family' | 'school' | 'other';

export type Attendance = {
  eventId: string;
  playerId: string;
  status: RsvpStatus | null;
  /** 只有本人、家長、教練與管理員讀得到；其他人為 null。 */
  reason: string | null;
  checkedIn: boolean;
};

export type AttendanceSummary = { going: number; absent: number; maybe: number; noReply: number; total: number };

export type Post = {
  id: string;
  clubId: string;
  title: string;
  body: string;
  pinned: boolean;
  imagePath: string | null;
  imageUrl: string | null;
  /** 空陣列代表全俱樂部。 */
  teamIds: string[];
  createdAt: string;
  authorId: string | null;
  /** 收件人要按「我已讀」。 */
  needsAck: boolean;
};

/** 需要我確認的公告；readAt 是 null 代表還沒確認。 */
export type MyRead = { postId: string; title: string; readAt: string | null };

/** 已讀統計的一位收件人。 */
export type Reader = { userId: string; name: string; readAt: string | null };

export type MyContext = {
  userId: string;
  displayName: string;
  role: Role;
  /** 我是家長的小孩。 */
  children: Player[];
  /** 我本人的球員資料。 */
  ownPlayers: Player[];
};

/** 我要替他回覆的球員：小孩和我自己（各一次）。 */
export function myPlayers(me: Pick<MyContext, 'children' | 'ownPlayers'>): Player[] {
  const seen = new Set<string>();
  return [...me.ownPlayers, ...me.children].filter((p) => !seen.has(p.id) && !!seen.add(p.id));
}

export type EventInput = {
  teamIds: string[];
  kind: EventKind;
  title: string;
  startsAt: string;
  endsAt: string | null;
  meetAt: string | null;
  meetPoint: string | null;
  venueId: string | null;
  /** 活動備註（例如「記得帶手套」）。 */
  notes: string | null;
  /** 比賽活動才有：對手、主客場、比賽類型。 */
  game?: GameInput;
};

/** 從行程建比賽：opponentId 為 null 時用 opponentName 建一個新的訪客球隊。 */
export type GameInput = {
  opponentId: string | null;
  opponentName: string;
  weAre: 'home' | 'away';
  gameKind: 'official' | 'friendly';
  competition: string | null;
};

/** 比賽活動連結的比賽。 */
export type EventGameInfo = {
  status: 'scheduled' | 'live' | 'final' | 'cancelled';
  kind: 'official' | 'friendly';
  competition: string | null;
  homeTeamId: string;
  awayTeamId: string;
  homeName: string | null;
  awayName: string | null;
};

/** 比賽分頁的一列。 */
export type GameListItem = {
  id: string;
  status: 'scheduled' | 'live' | 'final';
  kind: 'official' | 'friendly';
  competition: string | null;
  startsAt: string;
  homeTeamId: string;
  awayTeamId: string;
  homeName: string;
  awayName: string;
  score: [number, number] | null;
};

export type PostInput = {
  teamIds: string[];
  title: string;
  body: string;
  pinned: boolean;
  imagePath: string | null;
  needsAck: boolean;
};

/** 俱樂部成員（成員管理畫面用）。 */
export type Member = {
  userId: string;
  name: string;
  role: Role;
  /** 教練職員的職稱，例如「總教練」。 */
  title: string | null;
  /** 綁定為本人的球員。 */
  playerIds: string[];
  /** 綁定為家長的球員。 */
  childIds: string[];
};

export type ChildRequestStatus = 'pending' | 'approved' | 'declined' | 'cancelled';

/** 我和球員的關係：self 是球員本人，guardian 是家長。 */
export type LinkRelation = 'self' | 'guardian';

/** 連結球員的請求（本人或小孩）：選已有的球員（playerId）；舊版 App 送的可能是新名字加球隊。 */
export type ChildRequest = {
  id: string;
  teamId: string | null;
  playerId: string | null;
  firstName: string | null;
  lastName: string | null;
  relation: LinkRelation;
  status: ChildRequestStatus;
  requestedBy: string;
  requesterName: string;
  createdAt: string;
};

export type PlayerName = { firstName: string; lastName: string };

/** 申請讓一位已連結的球員加入球隊。 */
export type TeamJoin = {
  id: string;
  teamId: string;
  playerId: string;
  status: ChildRequestStatus;
  requestedBy: string;
  requesterName: string;
  createdAt: string;
};

/** 名單上的資料。背號與守位每隊分開；打擊與投球跟著球員，改了每一隊都會變。 */
export type RosterEntry = { jersey: number | null; position: string | null; bats: Bats | null; throws: Throws | null };

export type NewPlayerInput = PlayerName & Pick<RosterEntry, 'jersey' | 'position'> & Partial<RosterEntry>;
