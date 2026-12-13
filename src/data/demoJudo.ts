/**
 * Fictional "Demo Judo Club": the second demo club, to show judo clubs how Clubize works
 * (training groups, belts, classes towards the next grading, licences).
 *
 * Every person and place here is invented. Dates are relative to today.
 * Keep this file free of runtime imports: Node runs it directly for seed generation.
 */
import type { DemoAttendance, DemoDataset, DemoEvent, DemoJudo, DemoPlayer } from './demo';
import type { JudoGrade, Localized } from './types';

const uuid = (group: number, n: number) =>
  `00000000-0000-4000-8${String(group).padStart(3, '0')}-${String(n).padStart(12, '0')}`;

export const DEMO_JUDO_CLUB_ID = uuid(100, 1);

const KIDS = uuid(101, 1);
const MIDS = uuid(101, 5);
const YOUTH = uuid(101, 2);
const TEAM_B = uuid(101, 3);
const SQUAD = uuid(101, 4); // Competition Team A

const club: DemoDataset['club'] = {
  id: DEMO_JUDO_CLUB_ID,
  slug: 'demo-judo',
  name: 'Demo Judo Club',
  shortName: 'DJC',
  primaryColor: '#7A1F1F',
  foundedYear: 1978,
  homeField: 'Demo Dojo',
  sports: ['judo'],
  description: {
    en: 'A fictional club used to demonstrate Clubize for judo. Thirty children in three age groups and two adult competition teams train at the Demo Dojo.',
    fr: 'Un club fictif pour présenter Clubize pour le judo. Trente enfants en trois groupes d’âge et deux équipes de compétition adultes s’entraînent au Demo Dojo.',
    de: 'Ein fiktiver Verein zur Vorführung von Clubize für Judo. Dreissig Kinder in drei Altersgruppen und zwei Wettkampfteams der Erwachsenen trainieren im Demo Dojo.',
    ja: 'Clubize の柔道向けデモ用の架空クラブです。3つの年齢別クラスの子ども30人と、大人の競技チーム2つが Demo Dojo で稽古しています。',
  },
};

const teams: DemoDataset['teams'] = [
  { id: KIDS, sport: 'judo', abbr: 'K', name: { en: 'Kids (6–8)', fr: 'Enfants (6–8)', de: 'Kinder (6–8)', ja: 'キッズ（6〜8歳）' }, ageGroup: '6–8', level: 'youth', headCoach: 'Sandra Wenger', wins: 0, losses: 0, sort: 1 },
  { id: MIDS, sport: 'judo', abbr: 'M', name: { en: 'Kids (9–11)', fr: 'Enfants (9–11)', de: 'Kinder (9–11)', ja: 'キッズ（9〜11歳）' }, ageGroup: '9–11', level: 'youth', headCoach: 'Sandra Wenger', wins: 0, losses: 0, sort: 2 },
  { id: YOUTH, sport: 'judo', abbr: 'J', name: { en: 'Youth (12–15)', fr: 'Jeunes (12–15)', de: 'Jugend (12–15)', ja: 'ユース（12〜15歳）' }, ageGroup: '12–15', level: 'youth', headCoach: 'Patrick Zbinden', wins: 0, losses: 0, sort: 3 },
  { id: SQUAD, sport: 'judo', abbr: 'A', name: { en: 'Competition Team A', fr: 'Équipe compétition A', de: 'Wettkampfteam A', ja: '競技チームA' }, ageGroup: null, level: 'competitive', headCoach: 'Sandra Wenger', wins: 0, losses: 0, sort: 4 },
  { id: TEAM_B, sport: 'judo', abbr: 'B', name: { en: 'Competition Team B', fr: 'Équipe compétition B', de: 'Wettkampfteam B', ja: '競技チームB' }, ageGroup: null, level: 'competitive', headCoach: 'Patrick Zbinden', wins: 0, losses: 0, sort: 5 },
];

/**
 * Every judoka: number, group, name, age, grades passed ([grade, days ago]), and classes
 * attended since the last grade. 30 children in three age groups, two adult competition teams.
 */
type Row = [number, string, string, string, number, [JudoGrade, number][], number];
const rows: Row[] = [
  // Kids (6–8)
  [1, KIDS, 'Lena', 'Zimmermann', 8, [['6kyu', 200]], 27],
  [2, KIDS, 'Tim', 'Steiner', 7, [], 14],
  [4, KIDS, 'Luis', 'Frey', 8, [['6kyu', 120]], 18],
  [5, KIDS, 'Elin', 'Moser', 6, [], 9],
  [7, KIDS, 'Mila', 'Graf', 6, [], 22],
  [8, KIDS, 'Jonah', 'Bieri', 7, [['6kyu', 90]], 12],
  [9, KIDS, 'Lou', 'Chevalier', 7, [], 20],
  [10, KIDS, 'Emil', 'Kaufmann', 8, [['6kyu', 260]], 31],
  [11, KIDS, 'Nora', 'Wirth', 6, [], 5],
  [12, KIDS, 'Paul', 'Studer', 8, [['6kyu', 330]], 26],
  // Kids (9–11)
  [3, MIDS, 'Aiko', 'Nakamura', 9, [['6kyu', 600], ['5kyu', 250]], 42],
  [6, MIDS, 'Noé', 'Perret', 9, [['6kyu', 480], ['5kyu', 100]], 25],
  [13, MIDS, 'Robin', 'Hofer', 11, [['6kyu', 640], ['5kyu', 270]], 41],
  [14, MIDS, 'Mara', 'Schmid', 10, [['6kyu', 700], ['5kyu', 220]], 38],
  [15, MIDS, 'Leo', 'Gasser', 11, [['5kyu', 500], ['4kyu', 120]], 15],
  [16, MIDS, 'Ella', 'Rüegg', 10, [['6kyu', 230]], 33],
  [17, MIDS, 'Timo', 'Lang', 9, [], 25],
  [18, MIDS, 'Alina', 'Berger', 11, [['5kyu', 210]], 30],
  [19, MIDS, 'Diego', 'Costa', 10, [['6kyu', 210]], 19],
  [20, MIDS, 'Yara', 'Haas', 9, [['6kyu', 150]], 16],
  // Youth (12–15)
  [21, YOUTH, 'Jan', 'Kunz', 12, [['5kyu', 700], ['4kyu', 260]], 35],
  [22, YOUTH, 'Sofia', 'Marti', 13, [['4kyu', 640], ['3kyu', 230]], 52],
  [23, YOUTH, 'Lara', 'Bühler', 14, [['3kyu', 150]], 20],
  [24, YOUTH, 'Matteo', 'Bassi', 15, [['3kyu', 500], ['2kyu', 230]], 48],
  [25, YOUTH, 'Lia', 'Zürcher', 12, [['4kyu', 220]], 51],
  [26, YOUTH, 'Fynn', 'Bucher', 13, [['5kyu', 230]], 44],
  [27, YOUTH, 'Elif', 'Yilmaz', 14, [['4kyu', 230]], 47],
  [28, YOUTH, 'Joel', 'Arnold', 15, [['2kyu', 200]], 40],
  [29, YOUTH, 'Zoe', 'Imboden', 12, [['5kyu', 230]], 28],
  [30, YOUTH, 'Ruben', 'Pereira', 13, [['4kyu', 180]], 30],
  // Competition Team A (adults)
  [31, SQUAD, 'Nils', 'Ammann', 19, [['1kyu', 200]], 30],
  [32, SQUAD, 'Mara', 'Lehmann', 21, [['1kyu', 900], ['1dan', 220]], 28],
  [33, SQUAD, 'Kai', 'Vogel', 23, [['1dan', 600], ['2dan', 180]], 24],
  [34, SQUAD, 'Jasmin', 'Huber', 20, [['1kyu', 150]], 22],
  [35, SQUAD, 'Lukas', 'Brand', 25, [['1dan', 220]], 30],
  [36, SQUAD, 'Céline', 'Roux', 28, [['2kyu', 400], ['1kyu', 100]], 12],
  [37, SQUAD, 'Ivan', 'Novak', 22, [['1kyu', 230]], 29],
  [38, SQUAD, 'Sina', 'Furrer', 24, [['1dan', 230]], 26],
  // Competition Team B (adults)
  [41, TEAM_B, 'Thomas', 'Egli', 34, [['1kyu', 230]], 27],
  [42, TEAM_B, 'Daniel', 'Suter', 45, [['1dan', 3000], ['2dan', 1200]], 25],
  [43, TEAM_B, 'Marco', 'Bühlmann', 29, [['2kyu', 200]], 18],
  [44, TEAM_B, 'Anja', 'Rohner', 31, [['1kyu', 230]], 30],
  [45, TEAM_B, 'Samuel', 'Tschopp', 27, [['2kyu', 120]], 11],
  [46, TEAM_B, 'Petra', 'Imhof', 38, [['1dan', 900]], 29],
  [47, TEAM_B, 'Kenta', 'Mori', 33, [['2dan', 2000], ['3dan', 700]], 30],
  [48, TEAM_B, 'Remo', 'Bianchi', 26, [['1kyu', 90]], 10],
];

const players: DemoPlayer[] = rows.map(([n, teamId, firstName, lastName, age]) => ({
  id: uuid(102, n), teamId, firstName, lastName, jerseyNumber: null, position: null, bats: null, throws: null,
  joinedYearOffset: Math.min(age - 5, 3 + (n % 7)), age,
}));
const P = (n: number) => uuid(102, n);

const examinerOf = (teamId: string) => (teamId === KIDS || teamId === MIDS || teamId === SQUAD ? 'Sandra Wenger' : 'Patrick Zbinden');
const judo: DemoJudo = {
  grades: rows.flatMap(([n, teamId, , , , grades]) =>
    grades.map(([grade, daysAgo]) => ({ playerId: P(n), grade, daysAgo, examiner: daysAgo > 1000 ? null : examinerOf(teamId) })),
  ),
  // Example rules in the style of Swiss clubs (yellow belt from 8 years and 30 classes). Each club sets its own.
  rules: [
    { grade: '6kyu', minAge: 6, minSessions: 20 },
    { grade: '5kyu', minAge: 8, minSessions: 30 },
    { grade: '4kyu', minAge: 9, minSessions: 40 },
    { grade: '3kyu', minAge: 11, minSessions: 50 },
    { grade: '2kyu', minAge: 12, minSessions: 60 },
    { grade: '1kyu', minAge: 14, minSessions: 70 },
    { grade: '1dan', minAge: 15, minSessions: 100 },
  ],
  profiles: [
    // Competition teams need a valid Swiss Judo licence; one runs out soon, one has expired.
    ...rows.filter(([, teamId]) => teamId === SQUAD || teamId === TEAM_B).map(([n, , , , age]) => ({
      playerId: P(n),
      weightCategory: ['-60 kg', '-66 kg', '-73 kg', '-81 kg', '-57 kg', '-63 kg', '-70 kg', '-90 kg'][n % 8],
      licenceNumber: `SJV-DEMO-${String(n).padStart(4, '0')}`,
      licenceExpiresInDays: n === 31 ? 21 : n === 33 ? -5 : 60 + ((n * 37 + age) % 280),
    })),
    { playerId: P(22), weightCategory: '-48 kg', licenceNumber: 'SJV-DEMO-0022', licenceExpiresInDays: 150 },
    { playerId: P(1), weightCategory: '-28 kg', licenceNumber: null, licenceExpiresInDays: null },
  ],
};

const T = (en: string, fr: string, de: string, ja: string): Localized => ({ en, fr, de, ja });
const DOJO = 'Demo Dojo';
const blank = { meetPoint: null, locationAddress: null, kit: null, opponent: null, isHome: null, teamScore: null, opponentScore: null };

// Past classes: Kids and Youth train twice a week. Classes attended count towards the next belt.
const kidsTitle = T('Kids training', 'Entraînement enfants', 'Kindertraining', 'キッズ稽古');
const midsTitle = T('Kids training (9–11)', 'Entraînement enfants (9–11)', 'Kindertraining (9–11)', 'キッズ稽古（9〜11歳）');
const youthTitle = T('Youth training', 'Entraînement jeunes', 'Jugendtraining', 'ユース稽古');
const randoriTitle = T('Randori training', 'Entraînement randori', 'Randori-Training', '乱取り稽古');
const pastEvents: DemoEvent[] = [];
for (let w = 1; w <= 34; w++) {
  for (const [k, back] of [[0, 7 * w - 3], [1, 7 * w]] as const) {
    pastEvents.push({ id: uuid(103, w * 10 + k), teamId: KIDS, type: 'practice', dayOffset: -back, start: '17:00', end: '18:00', meet: null, title: kidsTitle, locationName: DOJO, ...blank });
    pastEvents.push({ id: uuid(109, w * 10 + k), teamId: MIDS, type: 'practice', dayOffset: -back, start: '18:00', end: '19:15', meet: null, title: midsTitle, locationName: DOJO, ...blank });
    pastEvents.push({ id: uuid(104, w * 10 + k), teamId: YOUTH, type: 'practice', dayOffset: -back, start: '18:15', end: '19:45', meet: null, title: youthTitle, locationName: DOJO, ...blank });
    pastEvents.push({ id: uuid(110, w * 10 + k), teamId: k === 0 ? SQUAD : TEAM_B, type: 'practice', dayOffset: -back, start: '19:45', end: '21:30', meet: null, title: randoriTitle, locationName: DOJO, ...blank });
  }
}

const giKit = T('Judogi and belt, flip-flops, water bottle', 'Judogi et ceinture, tongs, gourde', 'Judogi und Gurt, Badeschlappen, Trinkflasche', '柔道着と帯、サンダル、水筒');
const upcoming: DemoEvent[] = [
  { id: uuid(105, 1), teamId: KIDS, type: 'practice', dayOffset: 1, start: '17:00', end: '18:00', meet: '16:45', title: kidsTitle, locationName: DOJO, ...blank, kit: giKit },
  { id: uuid(105, 2), teamId: KIDS, type: 'practice', dayOffset: 4, start: '17:00', end: '18:00', meet: '16:45', title: kidsTitle, locationName: DOJO, ...blank, kit: giKit },
  { id: uuid(105, 3), teamId: YOUTH, type: 'practice', dayOffset: 1, start: '18:15', end: '19:45', meet: null, title: youthTitle, locationName: DOJO, ...blank, kit: giKit },
  { id: uuid(105, 4), teamId: SQUAD, type: 'practice', dayOffset: 2, start: '19:45', end: '21:30', meet: null, title: randoriTitle, locationName: DOJO, ...blank },
  { id: uuid(105, 9), teamId: MIDS, type: 'practice', dayOffset: 2, start: '18:00', end: '19:15', meet: '17:45', title: midsTitle, locationName: DOJO, ...blank, kit: giKit },
  { id: uuid(105, 10), teamId: TEAM_B, type: 'practice', dayOffset: 3, start: '19:45', end: '21:30', meet: null, title: randoriTitle, locationName: DOJO, ...blank },
  { id: uuid(105, 11), teamId: TEAM_B, type: 'game', dayOffset: 16, start: '10:00', end: '16:00', meet: '09:00',
    title: T('Team league, round 3', 'Championnat par équipes, 3e tour', 'Mannschaftsmeisterschaft, 3. Runde', '団体リーグ第3戦'),
    meetPoint: T('In front of the dojo', 'Devant le dojo', 'Vor dem Dojo', '道場前'), locationName: 'Riverside Sports Centre', locationAddress: null,
    kit: T('Judogi white and blue, licence', 'Judogi blanc et bleu, licence', 'Judogi weiss und blau, Lizenz', '白と青の柔道着、ライセンス'),
    opponent: null, isHome: null, teamScore: null, opponentScore: null },
  { id: uuid(105, 5), teamId: SQUAD, type: 'game', dayOffset: 11, start: '08:30', end: '17:00', meet: '07:30',
    title: T('Lakeside Youth Cup', 'Coupe jeunesse de Lakeside', 'Lakeside Jugend-Cup', 'Lakeside ユースカップ'),
    meetPoint: T('In front of the dojo', 'Devant le dojo', 'Vor dem Dojo', '道場前'), locationName: 'Lakeside Sports Hall', locationAddress: null,
    kit: T('Judogi white and blue, licence, ID', 'Judogi blanc et bleu, licence, pièce d’identité', 'Judogi weiss und blau, Lizenz, Ausweis', '白と青の柔道着、ライセンス、身分証'),
    opponent: null, isHome: null, teamScore: null, opponentScore: null },
  { id: uuid(105, 6), teamId: null, type: 'grading', dayOffset: 18, start: '14:00', end: '16:30', meet: '13:30',
    title: T('Belt grading (Kyu)', 'Passage de grades (Kyu)', 'Gurtprüfung (Kyu)', '昇級審査（級）'),
    meetPoint: null, locationName: DOJO, locationAddress: null, kit: giKit, opponent: null, isHome: null, teamScore: null, opponentScore: null },
  { id: uuid(105, 7), teamId: YOUTH, type: 'camp', dayOffset: 40, start: '09:00', end: '16:00', meet: '08:30',
    title: T('Youth judo camp (3 days)', 'Camp de judo jeunes (3 jours)', 'Jugend-Judolager (3 Tage)', 'ユース柔道合宿（3日間）'),
    meetPoint: T('Train station', 'Gare', 'Bahnhof', '駅'), locationName: 'Mountain sports centre', locationAddress: null, kit: giKit, opponent: null, isHome: null, teamScore: null, opponentScore: null },
  { id: uuid(105, 8), teamId: null, type: 'event', dayOffset: 25, start: '15:00', end: '18:00', meet: null,
    title: T('Family judo afternoon', 'Après-midi judo en famille', 'Familien-Judonachmittag', '親子柔道デー'),
    meetPoint: null, locationName: DOJO, locationAddress: null, kit: null, opponent: null, isHome: null, teamScore: null, opponentScore: null },
];

const attendance: DemoAttendance[] = [];
for (const [n, teamId, , , , grades, count] of rows) {
  const own = pastEvents.filter((e) => e.teamId === teamId).sort((a, b) => b.dayOffset - a.dayOffset);
  const since = grades.reduce((min, [, daysAgo]) => Math.min(min, daysAgo), Infinity);
  // Skip every fourth class so the pattern looks real, then take as many as needed.
  own.filter((e, i) => -e.dayOffset <= since && (i + n) % 4 !== 3).slice(0, count)
    .forEach((e) => attendance.push({ eventId: e.id, playerId: P(n), status: 'going', reason: null, checkedIn: true }));
}
attendance.push(
  { eventId: uuid(105, 1), playerId: P(2), status: 'going', reason: null },
  { eventId: uuid(105, 1), playerId: P(3), status: 'going', reason: null },
  { eventId: uuid(105, 1), playerId: P(4), status: 'absent', reason: 'school' },
  { eventId: uuid(105, 1), playerId: P(6), status: 'going', reason: null },
  { eventId: uuid(105, 5), playerId: P(31), status: 'going', reason: null },
  { eventId: uuid(105, 5), playerId: P(32), status: 'maybe', reason: null },
);

const gradingNotice = uuid(106, 1);

export const judoDemo: DemoDataset = {
  club,
  teams,
  players,
  user: { id: '00000000-0000-4000-8000-0000000000aa', displayName: 'Demo Parent', childPlayerIds: [P(1)], staffTeamIds: [KIDS, SQUAD], isClubAdmin: true },
  joinRequests: [
    {
      id: uuid(107, 1), role: 'parent', teamId: KIDS, fullName: 'Petra Graf', email: 'petra@example.com', birthDate: null,
      childFirstName: 'Anouk', childLastName: 'Graf', childBirthDate: '2019-03-08', message: 'Anouk did two trial classes.', minutesAgo: 120,
    },
  ],
  seasonStats: [],
  events: [...pastEvents, ...upcoming],
  attendance,
  posts: [
    {
      id: gradingNotice, teamId: KIDS, kind: 'notice', visibility: 'team', dayOffset: 0, pinned: true, requiresAck: true,
      title: T('Belt grading: who can take part', 'Passage de grades : qui peut participer', 'Gurtprüfung: wer teilnehmen kann', '昇級審査の参加について'),
      summary: T(
        'The app shows each child how many classes are still missing for the next belt.',
        'L’app montre pour chaque enfant combien de cours manquent encore pour la prochaine ceinture.',
        'Die App zeigt für jedes Kind, wie viele Trainings bis zum nächsten Gurt noch fehlen.',
        '次の帯まであと何回の稽古が必要か、アプリで確認できます。'),
      body: T(
        'Our next Kyu grading is in three weeks.\n\nChildren who have reached the age and the number of classes for their next belt can take part. Open your child\'s profile to see how many classes are still missing.\n\nPlease bring a clean judogi and your Judopass.',
        'Notre prochain passage de grades Kyu a lieu dans trois semaines.\n\nLes enfants qui ont l’âge et le nombre de cours requis pour leur prochaine ceinture peuvent y participer. Ouvrez le profil de votre enfant pour voir combien de cours manquent encore.\n\nMerci d’apporter un judogi propre et le Judopass.',
        'Unsere nächste Kyu-Prüfung findet in drei Wochen statt.\n\nKinder, die das Alter und die Anzahl Trainings für den nächsten Gurt erreicht haben, können teilnehmen. Im Profil deines Kindes siehst du, wie viele Trainings noch fehlen.\n\nBitte einen sauberen Judogi und den Judopass mitbringen.',
        '次回の昇級審査は3週間後です。\n\n次の帯に必要な年齢と稽古回数に達したお子さまが参加できます。お子さまのプロフィールで、あと何回必要か確認できます。\n\nきれいな柔道着と Judopass を持参してください。'),
    },
    {
      id: uuid(106, 2), teamId: SQUAD, kind: 'report', visibility: 'public', dayOffset: -9, pinned: false, requiresAck: false,
      title: T('Two medals at the Hilltop Open', 'Deux médailles au Hilltop Open', 'Zwei Medaillen am Hilltop Open', 'Hilltop Open でメダル2個'),
      summary: T('Mara Lehmann won gold at -57 kg, Nils Ammann bronze at -73 kg.', 'Mara Lehmann en or en -57 kg, Nils Ammann en bronze en -73 kg.', 'Gold für Mara Lehmann (-57 kg), Bronze für Nils Ammann (-73 kg).', 'マーラ・レーマンが-57kg級で金、ニルス・アマンが-73kg級で銅。'),
      body: T(
        'Competition Team A brought home two medals from the Hilltop Open.\n\nMara Lehmann won all four of her fights at -57 kg. Nils Ammann took bronze at -73 kg.\n\nNext up: the Lakeside Youth Cup.',
        'L’équipe compétition A rapporte deux médailles du Hilltop Open.\n\nMara Lehmann a gagné ses quatre combats en -57 kg. Nils Ammann prend le bronze en -73 kg.\n\nProchaine étape : la Coupe jeunesse de Lakeside.',
        'Das Wettkampfteam A bringt zwei Medaillen vom Hilltop Open nach Hause.\n\nMara Lehmann gewann alle vier Kämpfe in der Kategorie -57 kg. Nils Ammann holte Bronze in der Kategorie -73 kg.\n\nAls Nächstes: der Lakeside Jugend-Cup.',
        '競技チームAが Hilltop Open でメダル2個を獲得しました。\n\nマーラ・レーマンは-57kg級で4試合すべてに勝利。ニルス・アマンは-73kg級で銅メダルでした。\n\n次は Lakeside ユースカップです。'),
    },
    {
      id: uuid(106, 3), teamId: null, kind: 'tryout', visibility: 'public', dayOffset: -3, pinned: false, requiresAck: false,
      title: T('Try judo: free trial classes', 'Essayez le judo : cours d’essai gratuits', 'Judo ausprobieren: Gratis-Probetrainings', '柔道体験：無料体験クラス'),
      summary: T('Children from 6 and adults are welcome to two free classes.', 'Enfants dès 6 ans et adultes : deux cours d’essai gratuits.', 'Kinder ab 6 Jahren und Erwachsene: zwei Probetrainings gratis.', '6歳以上のお子さまと大人の方、2回まで無料で体験できます。'),
      body: T(
        'Come and try judo at the Demo Dojo. Children from 6 and adults can join two classes for free.\n\nWear sports clothes; we lend you a judogi.',
        'Venez essayer le judo au Demo Dojo. Enfants dès 6 ans et adultes : deux cours gratuits.\n\nVenez en tenue de sport, nous vous prêtons un judogi.',
        'Probiere Judo im Demo Dojo aus. Kinder ab 6 Jahren und Erwachsene trainieren zweimal gratis mit.\n\nBitte Sportkleidung mitbringen, einen Judogi leihen wir dir.',
        'Demo Dojo で柔道を体験してみませんか。6歳以上のお子さまと大人の方は2回まで無料です。\n\n運動できる服装でお越しください。柔道着はお貸しします。'),
    },
  ],
  notifications: [
    {
      id: uuid(108, 1), kind: 'rsvp_request', minutesAgo: 40, read: false,
      title: T('Reply for the next class', 'Répondez pour le prochain cours', 'Antwort für das nächste Training', '次の稽古の出欠を回答してください'),
      body: T('Kids training · tomorrow 17:00', 'Entraînement enfants · demain 17:00', 'Kindertraining · morgen 17:00', 'キッズ稽古 · 明日17:00'),
      link: { type: 'event', id: uuid(105, 1) },
    },
    {
      id: uuid(108, 2), kind: 'notice', minutesAgo: 90, read: false,
      title: T("New notice: please confirm you've read it", 'Nouvel avis : merci de confirmer la lecture', 'Neue Mitteilung: bitte Lesen bestätigen', '新しいお知らせ：既読の確認をお願いします'),
      body: T('Belt grading: who can take part', 'Passage de grades : qui peut participer', 'Gurtprüfung: wer teilnehmen kann', '昇級審査の参加について'),
      link: { type: 'post', id: gradingNotice },
    },
    {
      id: uuid(108, 3), kind: 'general', minutesAgo: 60 * 26, read: false,
      title: T('Judo licence runs out soon: Nils Ammann', 'La licence de judo expire bientôt : Nils Ammann', 'Judo-Lizenz läuft bald ab: Nils Ammann', '柔道ライセンスの期限が近づいています：Nils Ammann'),
      body: T('Renew it to keep competing.', 'Renouvelez-la pour continuer les compétitions.', 'Bitte erneuern, um weiter an Wettkämpfen teilzunehmen.', '大会に出場するには更新してください。'),
      link: { type: 'player', id: P(31) },
    },
  ],
  noticeReads: { postId: gradingNotice, readBy: 6, audience: 10 },
  judo,
};
