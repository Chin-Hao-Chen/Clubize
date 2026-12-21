/**
 * Fictional "Demo Baseball Club" used when no Supabase project is configured,
 * and the source for supabase/seed.sql (see scripts/generate-seed.ts).
 *
 * Every person, team and opponent here is invented. Club brands belong to the
 * clubs, so real club data never goes in this file.
 *
 * Dates are relative (days from today) so the demo never goes stale.
 * Keep this file free of runtime imports: Node runs it directly for seed generation.
 */
import type {
  AbsenceReason,
  BattingLine,
  Bats,
  EventType,
  Localized,
  NotificationKind,
  PitchingLine,
  Position,
  PostKind,
  RsvpStatus,
  SportId,
  JudoGrade,
  TeamLevel,
  Throws,
  Visibility,
} from './types';

export const DEMO_CLUB_ID = '00000000-0000-4000-8000-000000000001';
export const DEMO_USER_ID = '00000000-0000-4000-8000-0000000000aa';

const uuid = (group: number, n: number) =>
  `00000000-0000-4000-8${String(group).padStart(3, '0')}-${String(n).padStart(12, '0')}`;

export type DemoClub = {
  id: string;
  slug: string;
  name: string;
  shortName: string;
  primaryColor: string;
  foundedYear: number;
  homeField: string;
  sports: SportId[];
  description: Localized;
};

export const demoClub: DemoClub = {
  id: DEMO_CLUB_ID,
  sports: ['baseball'],
  slug: 'demo',
  name: 'Demo Baseball Club',
  shortName: 'DBC',
  primaryColor: '#13294B',
  foundedYear: 1994,
  homeField: 'Demo Ballpark',
  description: {
    en: 'A fictional club used to demonstrate Clubize. Three youth teams (U12, U15, U18) and two adult teams play out of Demo Ballpark.',
    fr: 'Un club fictif pour présenter Clubize. Trois équipes jeunes (U12, U15, U18) et deux équipes adultes jouent au Demo Ballpark.',
    de: 'Ein fiktiver Verein zur Vorführung von Clubize. Drei Nachwuchsteams (U12, U15, U18) und zwei Erwachsenenteams spielen im Demo Ballpark.',
    ja: 'Clubize のデモ用の架空クラブです。ジュニア3チーム（U12・U15・U18）と一般2チームが Demo Ballpark で活動しています。',
  },
};

export type DemoTeam = {
  id: string;
  sport?: SportId;
  level?: TeamLevel | null;
  abbr: string;
  name: Localized;
  ageGroup: string | null;
  headCoach: string;
  wins: number;
  losses: number;
  sort: number;
};

export const demoTeams: DemoTeam[] = [
  { id: uuid(1, 1), abbr: 'U12', name: { en: 'U12' }, ageGroup: 'U12', level: 'youth', headCoach: 'Stefan Müller', wins: 9, losses: 2, sort: 1 },
  { id: uuid(1, 5), abbr: 'U15', name: { en: 'U15' }, ageGroup: 'U15', level: 'youth', headCoach: 'Andrea Keller', wins: 7, losses: 3, sort: 2 },
  { id: uuid(1, 2), abbr: 'U18', name: { en: 'U18' }, ageGroup: 'U18', level: 'youth', headCoach: 'Marco Rossi', wins: 6, losses: 4, sort: 3 },
  { id: uuid(1, 3), abbr: 'A', name: { en: 'Team A', fr: 'Équipe A', de: 'Team A', ja: 'Aチーム' }, ageGroup: null, level: 'competitive', headCoach: 'Daniel Weber', wins: 8, losses: 3, sort: 4 },
  { id: uuid(1, 4), abbr: 'B', name: { en: 'Team B', fr: 'Équipe B', de: 'Team B', ja: 'Bチーム' }, ageGroup: null, level: 'recreational', headCoach: 'Claire Favre', wins: 5, losses: 5, sort: 5 },
];

const [U12, U15, U18, TEAM_A, TEAM_B] = demoTeams.map((t) => t.id);

export type DemoPlayer = {
  id: string;
  teamId: string;
  firstName: string;
  lastName: string;
  jerseyNumber: string | null;
  position: Position | null;
  bats: Bats | null;
  throws: Throws | null;
  joinedYearOffset: number; // years before the current season
  /** Age in years today; sets a birth date (only staff and parents see it). */
  age?: number;
};

const p = (
  n: number, teamId: string, firstName: string, lastName: string, jerseyNumber: string,
  position: Position, bats: Bats, throws: Throws, joinedYearOffset: number, age?: number,
): DemoPlayer => ({ id: uuid(2, n), teamId, firstName, lastName, jerseyNumber, position, bats, throws, joinedYearOffset, age });

const POSITIONS: Position[] = ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'P', 'UT', 'P', 'C', 'UT'];

/** The rest of a roster: positions, numbers, handedness and ages follow a fixed pattern. */
function roster(first: number, teamId: string, names: string[], ages: [number, number], taken: string[] = []): DemoPlayer[] {
  const used = new Set(taken);
  let num = 2;
  return names.map((full, i) => {
    while (used.has(String(num))) num += 1;
    used.add(String(num));
    const [firstName, lastName] = full.split(' ');
    const lefty = i % 4 === 1;
    return p(first + i, teamId, firstName, lastName, String(num), POSITIONS[(i + taken.length) % POSITIONS.length],
      i % 7 === 3 ? 'S' : lefty ? 'L' : 'R', lefty ? 'L' : 'R', i % 4, ages[0] + (i % (ages[1] - ages[0] + 1)));
  });
}

export const demoPlayers: DemoPlayer[] = [
  // U12 (11–12 years)
  p(1, U12, 'Luca', 'Meier', '7', 'SS', 'R', 'R', 2, 11),
  p(2, U12, 'Noah', 'Keller', '1', 'CF', 'L', 'R', 2, 11),
  p(3, U12, 'Elias', 'Rossi', '18', 'P', 'R', 'R', 2, 12),
  p(4, U12, 'Léa', 'Dubois', '23', 'C', 'R', 'R', 1, 11),
  p(5, U12, 'Jonas', 'Brunner', '5', '2B', 'L', 'L', 2, 12),
  p(6, U12, 'Mia', 'Huber', '9', '3B', 'R', 'R', 1, 11),
  p(7, U12, 'Leon', 'Schmid', '12', '1B', 'L', 'L', 0, 10),
  p(8, U12, 'Yuki', 'Tanaka', '3', 'LF', 'R', 'R', 0, 10),
  p(9, U12, 'Matteo', 'Bianchi', '15', 'RF', 'S', 'R', 1, 11),
  p(10, U12, 'Emma', 'Graf', '21', 'P', 'L', 'L', 0, 12),
  ...roster(11, U12, ['Finn Baumgartner', 'Lina Wenger', 'Ben Sutter', 'Alessia Conti'], [10, 12], ['7', '1', '18', '23', '5', '9', '12', '3', '15', '21']),
  // U15 (13–15 years); Elena is Luca's sister
  p(51, U15, 'Elena', 'Meier', '11', 'CF', 'R', 'R', 3, 14),
  ...roster(52, U15, [
    'Tim Gerber', 'Samuel Frey', 'Chiara Moretti', 'David Kunz', 'Laura Schneider', 'Nico Hofmann', 'Julia Weber',
    'Aaron Lüthi', 'Sofia Romano', 'Jan Zbinden', 'Lucas Martin', 'Hana Suzuki', 'Robin Meyer',
  ], [13, 15], ['11']),
  // U18 (16–18 years)
  p(21, U18, 'Lars', 'Baumann', '10', 'SS', 'R', 'R', 3, 17),
  p(22, U18, 'Nina', 'Frei', '4', 'C', 'R', 'R', 2, 16),
  p(23, U18, 'Julien', 'Morel', '27', 'P', 'L', 'L', 2, 17),
  ...roster(81, U18, [
    'Marc Steiner', 'Selina Bachmann', 'Kevin Imhof', 'Fabio Ricci', 'Lena Vogel', 'Simon Egger', 'Mattia Galli',
    'Jana Widmer', 'Yannick Roux', 'Ken Yamamoto', 'Dario Pfister',
  ], [16, 18], ['10', '4', '27']),
  // Team A (adults, competitive)
  p(31, TEAM_A, 'Tobias', 'Wyss', '33', '1B', 'L', 'R', 6, 29),
  p(32, TEAM_A, 'Kenji', 'Sato', '8', 'CF', 'R', 'R', 4, 26),
  p(33, TEAM_A, 'Pascal', 'Roth', '45', 'P', 'R', 'R', 5, 31),
  ...roster(101, TEAM_A, [
    'Michael Brunner', 'Sandro Gilli', 'Patrick Hess', 'Raphael Fontana', 'Jonas Graber', 'Adrian Kälin', 'Luis García',
    'Thomas Ziegler', 'Florian Amrein', 'Ryo Nakamura', 'Stefan Iten',
  ], [20, 36], ['33', '8', '45']),
  // Team B (adults, recreational)
  p(41, TEAM_B, 'Sara', 'Gerber', '2', 'SS', 'R', 'R', 3, 27),
  p(42, TEAM_B, 'Chloé', 'Girard', '11', 'P', 'R', 'R', 2, 33),
  p(43, TEAM_B, 'Anna', 'Fischer', '6', 'CF', 'L', 'L', 1, 24),
  ...roster(121, TEAM_B, [
    'Martin Koller', 'Nadine Bühler', 'Reto Marti', 'Isabelle Favre', 'Urs Schaller', 'Carla Bernasconi', 'Peter Odermatt',
    'Miriam Huber', 'Beat Christen', 'Aiko Watanabe', 'Oliver Stucki',
  ], [22, 45], ['2', '11', '6']),
];

/** The demo user is the parent of Luca (U12) and Elena (U15), and an assistant coach of U12. */
export type DemoUser = { id: string; displayName: string; childPlayerIds: string[]; staffTeamIds: string[]; isClubAdmin?: boolean };

export const demoUser: DemoUser = {
  id: DEMO_USER_ID,
  displayName: 'Demo Parent',
  childPlayerIds: [uuid(2, 1), uuid(2, 51)],
  staffTeamIds: [U12],
};

/** Pending join requests the demo coach (U12) can decide on. */
export type DemoJoinRequest = {
  id: string; role: 'parent' | 'player' | 'staff'; teamId: string | null; fullName: string; email: string | null;
  birthDate: string | null; childFirstName: string | null; childLastName: string | null; childBirthDate: string | null;
  message: string | null; minutesAgo: number;
};

export const demoJoinRequests: DemoJoinRequest[] = [
  {
    id: uuid(6, 1), role: 'parent' as const, teamId: U12, fullName: 'Sara Brunner', email: 'sara@example.com',
    birthDate: null, childFirstName: 'Elia', childLastName: 'Brunner', childBirthDate: '2016-05-14',
    message: 'Elia joined two trial practices.', minutesAgo: 90,
  },
  {
    id: uuid(6, 2), role: 'parent' as const, teamId: U12, fullName: 'Marc Huber', email: 'marc@example.com',
    birthDate: null, childFirstName: 'Mia', childLastName: 'Huber', childBirthDate: '2015-09-02',
    message: null, minutesAgo: 300,
  },
];

type B = Omit<BattingLine, never>;
const bat = (g: number, ab: number, r: number, h: number, d: number, t: number, hr: number, rbi: number, bb: number, hbp: number, sf: number, so: number, sb: number): B =>
  ({ g, ab, r, h, doubles: d, triples: t, hr, rbi, bb, hbp, sf, so, sb });
const pit = (g: number, outs: number, h: number, r: number, er: number, bb: number, so: number, w: number, l: number, sv: number): PitchingLine =>
  ({ g, outs, h, r, er, bb, so, w, l, sv });

export type DemoSeasonStats = {
  playerId: string;
  seasonOffset: number; // 0 = current season, -1 = last season…
  batting: BattingLine | null;
  pitching: PitchingLine | null;
};

export const demoSeasonStats: DemoSeasonStats[] = [
  { playerId: uuid(2, 1), seasonOffset: -2, batting: bat(7, 22, 4, 5, 1, 0, 0, 3, 3, 0, 0, 6, 2), pitching: null },
  { playerId: uuid(2, 1), seasonOffset: -1, batting: bat(10, 32, 7, 10, 2, 0, 0, 6, 5, 1, 1, 7, 3), pitching: null },
  { playerId: uuid(2, 1), seasonOffset: 0, batting: bat(11, 38, 9, 13, 3, 1, 1, 9, 6, 1, 0, 8, 4), pitching: null },
  { playerId: uuid(2, 2), seasonOffset: -1, batting: bat(9, 30, 8, 9, 1, 1, 0, 3, 4, 0, 0, 6, 5), pitching: null },
  { playerId: uuid(2, 2), seasonOffset: 0, batting: bat(11, 38, 11, 12, 2, 1, 0, 5, 7, 0, 1, 5, 7), pitching: null },
  { playerId: uuid(2, 3), seasonOffset: -1, batting: bat(8, 20, 2, 4, 1, 0, 0, 2, 2, 0, 0, 6, 0), pitching: pit(7, 45, 14, 9, 7, 8, 17, 3, 2, 0) },
  { playerId: uuid(2, 3), seasonOffset: 0, batting: bat(9, 24, 3, 6, 1, 0, 0, 3, 3, 0, 0, 5, 0), pitching: pit(9, 63, 17, 8, 6, 9, 24, 4, 1, 0) },
  { playerId: uuid(2, 4), seasonOffset: 0, batting: bat(10, 33, 5, 9, 2, 0, 1, 7, 4, 0, 1, 7, 1), pitching: null },
  { playerId: uuid(2, 5), seasonOffset: 0, batting: bat(11, 36, 6, 11, 1, 0, 0, 4, 5, 1, 0, 4, 3), pitching: null },
  { playerId: uuid(2, 10), seasonOffset: 0, batting: bat(6, 12, 1, 2, 0, 0, 0, 1, 1, 0, 0, 4, 0), pitching: pit(6, 30, 9, 6, 5, 7, 12, 2, 1, 1) },
];

export type DemoEvent = {
  id: string;
  teamId: string | null;
  type: EventType;
  dayOffset: number;
  start: string; // HH:MM, Europe/Zurich
  end: string;
  meet: string | null;
  title: Localized;
  meetPoint: Localized | null;
  locationName: string;
  locationAddress: string | null;
  kit: Localized | null;
  opponent: string | null;
  isHome: boolean | null;
  teamScore: number | null;
  opponentScore: number | null;
};

export const demoEvents: DemoEvent[] = [
  {
    id: uuid(3, 1), teamId: U12, type: 'game', dayOffset: -6, start: '10:00', end: '12:30', meet: '09:15',
    title: { en: 'vs Lakeside Foxes', fr: 'contre Lakeside Foxes', de: 'gegen Lakeside Foxes', ja: 'Lakeside Foxes 戦' },
    meetPoint: null, locationName: 'Demo Ballpark', locationAddress: null, kit: null,
    opponent: 'Lakeside Foxes', isHome: true, teamScore: 7, opponentScore: 4,
  },
  {
    id: uuid(3, 2), teamId: U12, type: 'practice', dayOffset: 4, start: '17:30', end: '19:30', meet: '17:15',
    title: { en: 'Midweek batting practice', fr: 'Entraînement de frappe', de: 'Schlagtraining unter der Woche', ja: '平日バッティング練習' },
    meetPoint: { en: 'Indoor cage', fr: 'Halle de frappe', de: 'Indoor-Halle', ja: '室内練習場' },
    locationName: 'Demo Ballpark', locationAddress: null,
    kit: { en: 'Practice kit, own batting gloves', fr: "Tenue d'entraînement, gants de frappe", de: 'Trainingskleidung, eigene Schlaghandschuhe', ja: '練習着・バッティンググローブ持参' },
    opponent: null, isHome: null, teamScore: null, opponentScore: null,
  },
  {
    id: uuid(3, 3), teamId: U12, type: 'game', dayOffset: 7, start: '08:00', end: '11:00', meet: '07:15',
    title: { en: 'vs Riverside Owls, friendly', fr: 'contre Riverside Owls, amical', de: 'gegen Riverside Owls, Freundschaftsspiel', ja: 'Riverside Owls との練習試合' },
    meetPoint: { en: 'First-base side', fr: 'Côté première base', de: 'Seite erste Base', ja: '一塁側' },
    locationName: 'Demo Ballpark', locationAddress: null,
    kit: { en: 'White home jersey, black cleats', fr: 'Maillot blanc domicile, crampons noirs', de: 'Weisses Heimtrikot, schwarze Stollen', ja: '白のホームユニフォーム・黒スパイク' },
    opponent: 'Riverside Owls', isHome: true, teamScore: null, opponentScore: null,
  },
  {
    id: uuid(3, 4), teamId: U18, type: 'game', dayOffset: 8, start: '13:00', end: '16:00', meet: '12:00',
    title: { en: 'Winter Cup, round 2', fr: "Coupe d'hiver, 2e tour", de: 'Wintercup, 2. Runde', ja: 'ウィンターカップ 2回戦' },
    meetPoint: { en: 'At the away field', fr: 'Au terrain adverse', de: 'Beim Auswärtsplatz', ja: 'アウェイ球場' },
    locationName: 'Hilltop Park', locationAddress: null,
    kit: { en: 'Grey away jersey', fr: 'Maillot gris extérieur', de: 'Graues Auswärtstrikot', ja: 'グレーのビジターユニフォーム' },
    opponent: 'Hilltop Hawks', isHome: false, teamScore: null, opponentScore: null,
  },
  {
    id: uuid(3, 5), teamId: TEAM_A, type: 'camp', dayOffset: 42, start: '09:00', end: '17:00', meet: '08:30',
    title: { en: 'Winter camp (3 days)', fr: "Camp d'hiver (3 jours)", de: 'Winter-Trainingslager (3 Tage)', ja: '冬季合宿（3日間）' },
    meetPoint: { en: 'Clubhouse', fr: 'Club-house', de: 'Clubhaus', ja: 'クラブハウス' },
    locationName: 'Demo Ballpark', locationAddress: null,
    kit: { en: 'Practice kit', fr: "Tenue d'entraînement", de: 'Trainingskleidung', ja: '練習着' },
    opponent: null, isHome: null, teamScore: null, opponentScore: null,
  },
  {
    id: uuid(3, 6), teamId: null, type: 'event', dayOffset: 21, start: '14:00', end: '17:00', meet: null,
    title: { en: 'Family baseball day', fr: 'Journée baseball en famille', de: 'Familien-Baseballtag', ja: '親子野球デー' },
    meetPoint: null, locationName: 'Demo Ballpark', locationAddress: null, kit: null,
    opponent: null, isHome: null, teamScore: null, opponentScore: null,
  },
];

export type DemoAttendance = { eventId: string; playerId: string; status: RsvpStatus | null; reason: AbsenceReason | null; checkedIn?: boolean };

/** Replies already in for the next U12 game; Luca (the demo child) has not replied yet. */
export const demoAttendance: DemoAttendance[] = [
  { eventId: uuid(3, 3), playerId: uuid(2, 2), status: 'going', reason: null },
  { eventId: uuid(3, 3), playerId: uuid(2, 3), status: 'going', reason: null },
  { eventId: uuid(3, 3), playerId: uuid(2, 4), status: 'going', reason: null },
  { eventId: uuid(3, 3), playerId: uuid(2, 5), status: 'absent', reason: 'family' },
  { eventId: uuid(3, 3), playerId: uuid(2, 6), status: 'going', reason: null },
  { eventId: uuid(3, 3), playerId: uuid(2, 7), status: 'maybe', reason: null },
  { eventId: uuid(3, 2), playerId: uuid(2, 1), status: 'going', reason: null },
  { eventId: uuid(3, 2), playerId: uuid(2, 2), status: 'going', reason: null },
];

export type DemoPost = {
  id: string;
  teamId: string | null;
  kind: PostKind;
  visibility: Visibility;
  dayOffset: number;
  pinned: boolean;
  requiresAck: boolean;
  title: Localized;
  summary: Localized | null;
  body: Localized;
};

export const demoPosts: DemoPost[] = [
  {
    id: uuid(4, 1), teamId: U12, kind: 'notice', visibility: 'team', dayOffset: 0, pinned: true, requiresAck: true,
    title: {
      en: 'Next game vs Riverside Owls: what to know',
      fr: 'Prochain match contre Riverside Owls : à savoir',
      de: 'Nächstes Spiel gegen Riverside Owls: das Wichtigste',
      ja: '次の Riverside Owls 戦について',
    },
    summary: {
      en: 'Meet time moves up to 07:15. Bring a water bottle and sun protection.',
      fr: 'Rendez-vous avancé à 07:15. Prenez une gourde et de la crème solaire.',
      de: 'Treffpunkt neu um 07:15. Bitte Trinkflasche und Sonnenschutz mitnehmen.',
      ja: '集合時間が07:15に早まります。水筒と日焼け止めを持参してください。',
    },
    body: {
      en: "For the friendly against Riverside Owls, we meet at 07:15.\n\nWear the white home jersey and black cleats, and bring a water bottle and sun protection.\n\nIf your child can't come, tap \"Absent\" on the game page.",
      fr: 'Pour le match amical contre Riverside Owls, rendez-vous à 07:15.\n\nMaillot blanc domicile et crampons noirs ; prenez une gourde et de la crème solaire.\n\nSi votre enfant ne peut pas venir, touchez « Absent » sur la page du match.',
      de: 'Für das Freundschaftsspiel gegen Riverside Owls treffen wir uns um 07:15.\n\nWeisses Heimtrikot und schwarze Stollen; bitte Trinkflasche und Sonnenschutz mitnehmen.\n\nFalls dein Kind nicht kommen kann, tippe auf der Spielseite auf «Abwesend».',
      ja: 'Riverside Owls との練習試合は07:15集合です。\n\n白のホームユニフォームと黒スパイクを着用し、水筒と日焼け止めを持参してください。\n\n参加できない場合は、試合ページで「欠席」をタップしてください。',
    },
  },
  {
    id: uuid(4, 2), teamId: U12, kind: 'report', visibility: 'public', dayOffset: -6, pinned: false, requiresAck: false,
    title: { en: 'U12 beat Lakeside Foxes 7–4', fr: 'Les U12 battent Lakeside Foxes 7–4', de: 'U12 schlägt Lakeside Foxes 7:4', ja: 'U12、Lakeside Foxes に7対4で勝利' },
    summary: {
      en: 'Luca Meier went 2-for-3; Elias Rossi pitched 4 innings.',
      fr: 'Luca Meier 2 en 3 ; Elias Rossi a lancé 4 manches.',
      de: 'Luca Meier mit 2 Hits in 3 At-Bats; Elias Rossi pitchte 4 Innings.',
      ja: 'ルカ・マイヤーが3打数2安打、エリアス・ロッシが4回を投げた。',
    },
    body: {
      en: 'U12 beat Lakeside Foxes 7–4 at home.\n\nLuca Meier went 2-for-3 with 2 RBIs, and Elias Rossi allowed 2 runs in 4 innings.\n\nNext up: the friendly against Riverside Owls.',
      fr: 'Les U12 ont battu Lakeside Foxes 7–4 à domicile.\n\nLuca Meier : 2 en 3 avec 2 points produits ; Elias Rossi n’a accordé que 2 points en 4 manches.\n\nProchain match : amical contre Riverside Owls.',
      de: 'Die U12 hat zu Hause Lakeside Foxes mit 7:4 geschlagen.\n\nLuca Meier: 2 Hits in 3 At-Bats mit 2 RBI; Elias Rossi liess in 4 Innings nur 2 Runs zu.\n\nAls Nächstes: Freundschaftsspiel gegen Riverside Owls.',
      ja: 'ホームゲームで、U12 が Lakeside Foxes に7対4で勝利しました。\n\nルカ・マイヤーが3打数2安打2打点、エリアス・ロッシは4回2失点。\n\n次戦：Riverside Owls との練習試合。',
    },
  },
  {
    id: uuid(4, 3), teamId: null, kind: 'tryout', visibility: 'public', dayOffset: -2, pinned: false, requiresAck: false,
    title: { en: 'Spring open training day', fr: "Journée d'essai de printemps", de: 'Schnuppertraining im Frühling', ja: '春の体験練習会' },
    summary: {
      en: 'U12, U15, U18 and Team B are welcoming new players.',
      fr: 'Les U12, U15, U18 et l’équipe B accueillent de nouveaux joueurs.',
      de: 'U12, U15, U18 und Team B suchen neue Spielerinnen und Spieler.',
      ja: 'U12・U15・U18・Bチームで新メンバーを募集します。',
    },
    body: {
      en: "Our spring open training day takes place at Demo Ballpark.\n\nU12, U15, U18 and Team B are welcoming new players. Come and try it out.",
      fr: 'Notre journée d’essai de printemps a lieu au Demo Ballpark.\n\nLes U12, U15, U18 et l’équipe B accueillent de nouveaux joueurs. Venez essayer !',
      de: 'Unser Schnuppertraining im Frühling findet im Demo Ballpark statt.\n\nU12, U15, U18 und Team B suchen Verstärkung. Komm vorbei und probier es aus!',
      ja: '春の体験練習会を Demo Ballpark で開催します。\n\nU12・U15・U18・Bチームで新メンバーを募集中です。ぜひ体験に来てください。',
    },
  },
  {
    id: uuid(4, 4), teamId: U18, kind: 'report', visibility: 'public', dayOffset: -4, pinned: false, requiresAck: false,
    title: { en: 'U18 advance to Winter Cup round 2' },
    summary: { en: 'Round 2 is next week. Come and cheer!' },
    body: { en: 'U18 won their Winter Cup opener 5–3 against Hilltop Hawks and move on to round 2.\n\nRound 2 starts at 13:00 next week.' },
  },
];

export type DemoNotification = {
  id: string;
  kind: NotificationKind;
  minutesAgo: number;
  read: boolean;
  title: Localized;
  body: Localized | null;
  link: { type: 'event' | 'post' | 'player'; id: string } | null;
};

export const demoNotifications: DemoNotification[] = [
  {
    id: uuid(5, 1), kind: 'rsvp_request', minutesAgo: 35, read: false,
    title: { en: 'Reply for the next game', fr: 'Répondez pour le prochain match', de: 'Antwort für das nächste Spiel', ja: '次の試合の出欠を回答してください' },
    body: { en: 'vs Riverside Owls · meet at 07:15', fr: 'contre Riverside Owls · rendez-vous à 07:15', de: 'gegen Riverside Owls · Treffpunkt 07:15', ja: 'Riverside Owls 戦 · 07:15集合' },
    link: { type: 'event', id: uuid(3, 3) },
  },
  {
    id: uuid(5, 2), kind: 'notice', minutesAgo: 80, read: false,
    title: { en: "New notice: please confirm you've read it", fr: 'Nouvel avis : merci de confirmer la lecture', de: 'Neue Mitteilung: bitte Lesen bestätigen', ja: '新しいお知らせ：既読の確認をお願いします' },
    body: { en: 'Next game vs Riverside Owls: what to know', fr: 'Prochain match contre Riverside Owls : à savoir', de: 'Nächstes Spiel gegen Riverside Owls: das Wichtigste', ja: '次の Riverside Owls 戦について' },
    link: { type: 'post', id: uuid(4, 1) },
  },
  {
    id: uuid(5, 3), kind: 'schedule_change', minutesAgo: 60 * 20, read: false,
    title: { en: 'Practice time changed', fr: "Horaire d'entraînement modifié", de: 'Trainingszeit geändert', ja: '練習時間が変更されました' },
    body: { en: 'Midweek batting practice is now 17:30–19:30', fr: "L'entraînement de frappe a lieu de 17:30 à 19:30", de: 'Das Schlagtraining ist neu von 17:30 bis 19:30', ja: '平日バッティング練習は17:30〜19:30に変更' },
    link: { type: 'event', id: uuid(3, 2) },
  },
  {
    id: uuid(5, 4), kind: 'score', minutesAgo: 60 * 24 * 6, read: true,
    title: { en: 'Final: U12 7–4 Lakeside Foxes', fr: 'Final : U12 7–4 Lakeside Foxes', de: 'Schlussstand: U12 7:4 Lakeside Foxes', ja: '試合終了：U12 7対4 Lakeside Foxes' },
    body: { en: 'Read the game report', fr: 'Lire le compte rendu', de: 'Spielbericht lesen', ja: '試合レポートを読む' },
    link: { type: 'post', id: uuid(4, 2) },
  },
];

/** Read receipts for the U12 notice (coach view): 7 of 10 families have confirmed. */
export const demoNoticeReads = { postId: uuid(4, 1), readBy: 7, audience: 10 };

/** Judo module data: grades, the club's grading rules and licences. */
export type DemoJudo = {
  grades: { playerId: string; grade: JudoGrade; daysAgo: number; examiner: string | null }[];
  rules: { grade: JudoGrade; minAge: number | null; minSessions: number | null }[];
  profiles: { playerId: string; weightCategory: string | null; licenceNumber: string | null; licenceExpiresInDays: number | null }[];
};

/** Everything one demo club needs. The app can switch between demo clubs in Me. */
export type DemoDataset = {
  club: DemoClub;
  teams: DemoTeam[];
  players: DemoPlayer[];
  user: DemoUser;
  joinRequests: DemoJoinRequest[];
  seasonStats: DemoSeasonStats[];
  events: DemoEvent[];
  attendance: DemoAttendance[];
  posts: DemoPost[];
  notifications: DemoNotification[];
  noticeReads: { postId: string; readBy: number; audience: number };
  judo?: DemoJudo;
};

export const baseballDemo: DemoDataset = {
  club: demoClub,
  teams: demoTeams,
  players: demoPlayers,
  user: demoUser,
  joinRequests: demoJoinRequests,
  seasonStats: demoSeasonStats,
  events: demoEvents,
  attendance: demoAttendance,
  posts: demoPosts,
  notifications: demoNotifications,
  noticeReads: demoNoticeReads,
};
