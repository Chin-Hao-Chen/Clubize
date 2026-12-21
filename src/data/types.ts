/**
 * Domain types shared by the app, the demo data and the Supabase repository.
 * Field names mirror the database columns in supabase/migrations (camelCase here).
 */

export const LANGS = ['zh-Hant', 'en', 'fr', 'de'] as const;
export type Lang = (typeof LANGS)[number];

/** Text stored in several languages. English is always present and is the fallback. */
export type Localized = { en: string } & Partial<Record<Exclude<Lang, 'en'>, string>>;

/** Sports the platform supports. Each has a module in src/sports. */
export const SPORTS = ['baseball', 'judo'] as const;
export type SportId = (typeof SPORTS)[number];

export type Club = {
  id: string;
  /** Sports the club offers; the first one is the club's main sport. */
  sports: SportId[];
  slug: string;
  name: string;
  shortName: string;
  primaryColor: string;
  description: Localized;
  foundedYear: number | null;
  homeField: string | null;
};

/** A team (baseball) or a training group (judo). */
export type Team = {
  id: string;
  clubId: string;
  sport: SportId;
  abbr: string;
  name: Localized;
  ageGroup: string | null;
  headCoach: string | null;
  wins: number;
  losses: number;
  playerCount: number;
  sort: number;
  level: TeamLevel | null;
  /** Season the team plays in, when the club keeps teams per season. */
  season: number | null;
  /** Archived teams are hidden from lists; their history stays. */
  archived: boolean;
};

export const TEAM_LEVELS = ['youth', 'adult', 'recreational', 'competitive'] as const;
export type TeamLevel = (typeof TEAM_LEVELS)[number];

/** What a club admin fills in to add or change a team. */
export type TeamInput = {
  name: Localized;
  abbr: string;
  sport: SportId;
  level: TeamLevel | null;
  ageGroup: string | null;
};

export type StaffMember = { userId: string; name: string; role: StaffRole };
export type Person = { userId: string; name: string };

/** A player as listed under a member's roles. */
export type LinkedPlayer = { playerId: string; teamId: string; firstName: string; lastName: string };

/**
 * Everyone in the club with an account and every role they hold. One account can hold
 * several roles in the same club (e.g. club admin and parent); the app merges their features.
 */
export type ClubPerson = {
  userId: string;
  name: string;
  isAdmin: boolean;
  /** Teams they coach or manage. */
  staff: { teamId: string; role: StaffRole }[];
  /** Players they are a parent (guardian) of. */
  children: LinkedPlayer[];
  /** Players whose own account this is. */
  ownPlayers: LinkedPlayer[];
};

export type PhotoStatus = 'pending' | 'approved' | 'declined';
export type Bats = 'R' | 'L' | 'S';
export type Throws = 'R' | 'L';
export type Position = 'P' | 'C' | '1B' | '2B' | '3B' | 'SS' | 'LF' | 'CF' | 'RF' | 'UT';

export type Player = {
  id: string;
  clubId: string;
  teamId: string;
  firstName: string;
  lastName: string;
  jerseyNumber: string | null;
  position: Position | null;
  bats: Bats | null;
  throws: Throws | null;
  joinedYear: number | null;
  /** Storage path of the profile photo; null when there is none. */
  photoPath: string | null;
  /** pending = a parent hasn't agreed yet (minors only); only staff and parents see it then. */
  photoStatus: PhotoStatus | null;
  /** Short-lived URL to show the photo, when this user may see it. */
  photoUrl: string | null;
};

/** What coaches change on a player's page. Number, position and bats/throws are baseball only. */
export type PlayerInput = {
  firstName: string;
  lastName: string;
  jerseyNumber: string | null;
  position: Position | null;
  bats: Bats | null;
  throws: Throws | null;
};

export const POSITIONS: Position[] = ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'UT'];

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

/** 'game' is a match or competition; 'grading' is a belt exam (judo). */
export type EventType = 'game' | 'practice' | 'camp' | 'event' | 'grading';
export type EventStatus = 'scheduled' | 'cancelled' | 'final';

export type ClubEvent = {
  id: string;
  clubId: string;
  teamId: string | null;
  type: EventType;
  status: EventStatus;
  visibility: Visibility;
  title: Localized;
  startsAt: string; // ISO timestamp
  endsAt: string | null;
  meetAt: string | null; // ISO timestamp
  meetPoint: Localized | null;
  locationName: string | null;
  locationAddress: string | null;
  kit: Localized | null;
  opponent: string | null;
  isHome: boolean | null;
  teamScore: number | null;
  opponentScore: number | null;
};

export type RsvpStatus = 'going' | 'absent' | 'maybe';
export type AbsenceReason = 'sick' | 'family' | 'school' | 'other';

export type Attendance = {
  eventId: string;
  playerId: string;
  status: RsvpStatus | null;
  reason: AbsenceReason | null;
  checkedIn: boolean;
};

export type AttendanceSummary = {
  going: number;
  absent: number;
  maybe: number;
  noReply: number;
  total: number;
};

export type PostKind = 'news' | 'notice' | 'report' | 'tryout';
export type Visibility = 'public' | 'members' | 'team';

export type Post = {
  id: string;
  clubId: string;
  teamId: string | null;
  kind: PostKind;
  visibility: Visibility;
  title: Localized;
  summary: Localized | null;
  body: Localized;
  pinned: boolean;
  requiresAck: boolean;
  publishedAt: string;
  /** Storage path of the photo, if any. */
  imagePath: string | null;
  /** A short-lived URL to show the photo (signed, because team photos are private). */
  imageUrl: string | null;
};

export type ReadReceipt = { readBy: number; audience: number };

export type NotificationKind = 'rsvp_request' | 'notice' | 'schedule_change' | 'score' | 'general';

export type AppNotification = {
  id: string;
  kind: NotificationKind;
  title: Localized;
  body: Localized | null;
  createdAt: string;
  readAt: string | null;
  /** Where tapping the notification goes. */
  link: { type: 'event' | 'post' | 'join_request' | 'player'; id: string } | null;
};

/** What the signed-in user is to the current club. Drives the role cards on Home. */
/**
 * How the user relates to the club: an approved member, a fan with an account,
 * or a guest browsing without an account. Fans and guests only see public content.
 */
export type Access = 'member' | 'fan' | 'guest';

export type MyContext = {
  access: Access;
  /** Empty for guests. */
  userId: string;
  displayName: string;
  /** Players this user is a guardian of. */
  children: Player[];
  /** Players whose own account this is. */
  ownPlayerIds: string[];
  /** The same players in full (a teen or adult who answers for themself). */
  ownPlayers: Player[];
  /** The user's own profile photo (coaches and staff). */
  avatarUrl: string | null;
  /** Teams this user coaches or manages. */
  staffTeamIds: string[];
  /** Teams of the user's children or of the user as a player. */
  memberTeamIds: string[];
  isClubAdmin: boolean;
};

/** Everyone this user answers for: their children and their own player (each once). */
export function myPlayers(me: Pick<MyContext, 'children' | 'ownPlayers'>): Player[] {
  const seen = new Set<string>();
  return [...me.ownPlayers, ...me.children].filter((p) => !seen.has(p.id) && !!seen.add(p.id));
}

export type StaffRole = 'head_coach' | 'coach' | 'team_admin';
export type JoinRole = 'staff' | 'parent' | 'player';
export type JoinStatus = 'pending' | 'approved' | 'rejected';

/** A request to join the club, decided by club admins (all) or team coaches (parents and players). */
export type JoinRequest = {
  id: string;
  role: JoinRole;
  teamId: string | null;
  fullName: string;
  email: string | null;
  birthDate: string | null;
  childFirstName: string | null;
  childLastName: string | null;
  childBirthDate: string | null;
  message: string | null;
  status: JoinStatus;
  createdAt: string;
};

/** A member asks to add one more child to a team (Me → Add a child). */
export type ChildRequestInput = {
  teamId: string;
  firstName: string;
  lastName: string;
  /** YYYY-MM-DD, optional. */
  birthDate: string | null;
  message: string | null;
};

export type ApproveOptions = {
  /** Link to this existing player; when empty a new player is added to the team. */
  playerId?: string | null;
  staffRole?: StaffRole;
  makeAdmin?: boolean;
  /** Club admins can move the request to another team. */
  teamId?: string | null;
};

/** Fields a coach or club admin fills in to add or change an event. */
export type EventInput = {
  teamId: string | null;
  type: EventType;
  visibility: Visibility;
  title: Localized;
  startsAt: string;
  endsAt: string | null;
  meetAt: string | null;
  meetPoint: Localized | null;
  locationName: string | null;
  locationAddress: string | null;
  kit: Localized | null;
  opponent: string | null;
  isHome: boolean | null;
};

export type PostInput = {
  teamId: string | null;
  kind: PostKind;
  visibility: Visibility;
  title: Localized;
  summary: Localized | null;
  body: Localized;
  pinned: boolean;
  requiresAck: boolean;
  imagePath: string | null;
  /** The author confirmed that the people on the photo (parents for minors) agreed. */
  imageConsent: boolean;
};

/** Judo grades in order: 6. Kyu (white) to 1. Kyu (brown), then Dan grades (black). */
export const JUDO_GRADES = ['6kyu', '5kyu', '4kyu', '3kyu', '2kyu', '1kyu', '1dan', '2dan', '3dan', '4dan', '5dan'] as const;
export type JudoGrade = (typeof JUDO_GRADES)[number];

export type JudoGradeRecord = {
  grade: JudoGrade;
  /** YYYY-MM-DD */
  awardedOn: string;
  examiner: string | null;
};

/** Where a judoka stands on the way to the next belt. */
export type JudoProgress = {
  playerId: string;
  grade: JudoGrade | null;
  awardedOn: string | null;
  /** Classes attended (checked in at practices) since the last grade. */
  sessions: number;
  age: number | null;
  nextGrade: JudoGrade | null;
  minAge: number | null;
  minSessions: number | null;
  /** Meets the club's age and class rules for the next grade. */
  eligible: boolean;
};

/** Visible to the judoka, the parents and the group's coaches. */
export type JudoProfile = {
  weightCategory: string | null;
  licenceNumber: string | null;
  /** YYYY-MM-DD */
  licenceExpiresOn: string | null;
};
