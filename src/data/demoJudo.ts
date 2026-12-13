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
const YOUTH = uuid(101, 2);
const ADULTS = uuid(101, 3);
const SQUAD = uuid(101, 4);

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
    en: 'A fictional club used to demonstrate Clubize for judo. Kids, youth, adults and a competition squad train at the Demo Dojo.',
    fr: 'Un club fictif pour présenter Clubize pour le judo. Enfants, jeunes, adultes et un groupe compétition s’entraînent au Demo Dojo.',
    de: 'Ein fiktiver Verein zur Vorführung von Clubize für Judo. Kinder, Jugendliche, Erwachsene und ein Wettkampfkader trainieren im Demo Dojo.',
    ja: 'Clubize の柔道向けデモ用の架空クラブです。キッズ、ユース、一般、選手クラスが Demo Dojo で稽古しています。',
  },
};

const teams: DemoDataset['teams'] = [
  { id: KIDS, sport: 'judo', abbr: 'K', name: { en: 'Kids (6–9)', fr: 'Enfants (6–9)', de: 'Kinder (6–9)', ja: 'キッズ（6〜9歳）' }, ageGroup: '6–9', level: 'youth', headCoach: 'Sandra Wenger', wins: 0, losses: 0, sort: 1 },
  { id: YOUTH, sport: 'judo', abbr: 'J', name: { en: 'Youth (10–14)', fr: 'Jeunes (10–14)', de: 'Jugend (10–14)', ja: 'ユース（10〜14歳）' }, ageGroup: '10–14', level: 'youth', headCoach: 'Patrick Zbinden', wins: 0, losses: 0, sort: 2 },
  { id: ADULTS, sport: 'judo', abbr: 'A', name: { en: 'Adults', fr: 'Adultes', de: 'Erwachsene', ja: '一般' }, ageGroup: null, level: 'recreational', headCoach: 'Patrick Zbinden', wins: 0, losses: 0, sort: 3 },
  { id: SQUAD, sport: 'judo', abbr: 'C', name: { en: 'Competition squad', fr: 'Groupe compétition', de: 'Wettkampfkader', ja: '選手クラス' }, ageGroup: null, level: 'competitive', headCoach: 'Sandra Wenger', wins: 0, losses: 0, sort: 4 },
];

const j = (n: number, teamId: string, firstName: string, lastName: string, age: number, joinedYearOffset: number): DemoPlayer => ({
  id: uuid(102, n), teamId, firstName, lastName, jerseyNumber: null, position: null, bats: null, throws: null, joinedYearOffset, age,
});

const players: DemoPlayer[] = [
  j(1, KIDS, 'Lena', 'Zimmermann', 8, 1),
  j(2, KIDS, 'Tim', 'Steiner', 7, 0),
  j(3, KIDS, 'Aiko', 'Nakamura', 9, 2),
  j(4, KIDS, 'Luis', 'Frey', 8, 1),
  j(5, KIDS, 'Elin', 'Moser', 6, 0),
  j(6, KIDS, 'Noé', 'Perret', 9, 2),
  j(11, YOUTH, 'Jan', 'Kunz', 12, 4),
  j(12, YOUTH, 'Sofia', 'Marti', 13, 5),
  j(13, YOUTH, 'Robin', 'Hofer', 11, 3),
  j(14, YOUTH, 'Lara', 'Bühler', 14, 6),
  j(21, ADULTS, 'Thomas', 'Egli', 34, 9),
  j(22, ADULTS, 'Céline', 'Roux', 28, 4),
  j(23, ADULTS, 'Daniel', 'Suter', 45, 20),
  j(31, SQUAD, 'Nils', 'Ammann', 16, 8),
  j(32, SQUAD, 'Mara', 'Lehmann', 17, 9),
  j(33, SQUAD, 'Kai', 'Vogel', 19, 11),
];
const P = (n: number) => uuid(102, n);

/** Grades: the newest one is the judoka's current belt. Beginners have none yet. */
const g = (n: number, grade: JudoGrade, daysAgo: number, examiner: string | null = 'Sandra Wenger') => ({ playerId: P(n), grade, daysAgo, examiner });
const judo: DemoJudo = {
  grades: [
    g(1, '6kyu', 200),
    g(3, '6kyu', 600), g(3, '5kyu', 250),
    g(4, '6kyu', 120),
    g(6, '6kyu', 480), g(6, '5kyu', 100),
    g(11, '5kyu', 700, 'Patrick Zbinden'), g(11, '4kyu', 260, 'Patrick Zbinden'),
    g(12, '4kyu', 640, 'Patrick Zbinden'), g(12, '3kyu', 230, 'Patrick Zbinden'),
    g(13, '5kyu', 270, 'Patrick Zbinden'),
    g(14, '3kyu', 150, 'Patrick Zbinden'),
    g(21, '1kyu', 400, 'Patrick Zbinden'),
    g(22, '2kyu', 300, 'Patrick Zbinden'),
    g(23, '1dan', 3000, null), g(23, '2dan', 1200, null),
    g(31, '1kyu', 200), g(32, '1kyu', 320), g(33, '1dan', 180, null),
  ],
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
    { playerId: P(31), weightCategory: '-73 kg', licenceNumber: 'SJV-DEMO-3101', licenceExpiresInDays: 21 },
    { playerId: P(32), weightCategory: '-57 kg', licenceNumber: 'SJV-DEMO-3102', licenceExpiresInDays: 200 },
    { playerId: P(33), weightCategory: '-81 kg', licenceNumber: 'SJV-DEMO-3103', licenceExpiresInDays: -5 },
    { playerId: P(12), weightCategory: '-48 kg', licenceNumber: 'SJV-DEMO-1202', licenceExpiresInDays: 150 },
    { playerId: P(1), weightCategory: '-28 kg', licenceNumber: null, licenceExpiresInDays: null },
  ],
};

const T = (en: string, fr: string, de: string, ja: string): Localized => ({ en, fr, de, ja });
const DOJO = 'Demo Dojo';
const blank = { meetPoint: null, locationAddress: null, kit: null, opponent: null, isHome: null, teamScore: null, opponentScore: null };

// Past classes: Kids and Youth train twice a week. Classes attended count towards the next belt.
const kidsTitle = T('Kids training', 'Entraînement enfants', 'Kindertraining', 'キッズ稽古');
const youthTitle = T('Youth training', 'Entraînement jeunes', 'Jugendtraining', 'ユース稽古');
const pastEvents: DemoEvent[] = [];
for (let w = 1; w <= 34; w++) {
  for (const [k, back] of [[0, 7 * w - 3], [1, 7 * w]] as const) {
    pastEvents.push({ id: uuid(103, w * 10 + k), teamId: KIDS, type: 'practice', dayOffset: -back, start: '17:00', end: '18:00', meet: null, title: kidsTitle, locationName: DOJO, ...blank });
    pastEvents.push({ id: uuid(104, w * 10 + k), teamId: YOUTH, type: 'practice', dayOffset: -back, start: '18:15', end: '19:45', meet: null, title: youthTitle, locationName: DOJO, ...blank });
  }
}

const giKit = T('Judogi and belt, flip-flops, water bottle', 'Judogi et ceinture, tongs, gourde', 'Judogi und Gurt, Badeschlappen, Trinkflasche', '柔道着と帯、サンダル、水筒');
const upcoming: DemoEvent[] = [
  { id: uuid(105, 1), teamId: KIDS, type: 'practice', dayOffset: 1, start: '17:00', end: '18:00', meet: '16:45', title: kidsTitle, locationName: DOJO, ...blank, kit: giKit },
  { id: uuid(105, 2), teamId: KIDS, type: 'practice', dayOffset: 4, start: '17:00', end: '18:00', meet: '16:45', title: kidsTitle, locationName: DOJO, ...blank, kit: giKit },
  { id: uuid(105, 3), teamId: YOUTH, type: 'practice', dayOffset: 1, start: '18:15', end: '19:45', meet: null, title: youthTitle, locationName: DOJO, ...blank, kit: giKit },
  { id: uuid(105, 4), teamId: SQUAD, type: 'practice', dayOffset: 2, start: '19:00', end: '21:00', meet: null, title: T('Randori training', 'Entraînement randori', 'Randori-Training', '乱取り稽古'), locationName: DOJO, ...blank },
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

/** Classes each judoka attended since their last grade (most recent classes first). */
const attendedSinceGrade: [number, string, number][] = [
  [1, KIDS, 27], [2, KIDS, 14], [3, KIDS, 42], [4, KIDS, 18], [5, KIDS, 9], [6, KIDS, 25],
  [11, YOUTH, 35], [12, YOUTH, 52], [13, YOUTH, 41], [14, YOUTH, 20],
];
const attendance: DemoAttendance[] = [];
for (const [n, teamId, count] of attendedSinceGrade) {
  const own = pastEvents.filter((e) => e.teamId === teamId).sort((a, b) => b.dayOffset - a.dayOffset);
  const since = judo.grades.filter((x) => x.playerId === P(n)).reduce((min, x) => Math.min(min, x.daysAgo), Infinity);
  // Skip every fourth class so the pattern looks real, then take as many as needed.
  own.filter((e, i) => -e.dayOffset <= since && i % 4 !== 3).slice(0, count)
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
      childFirstName: 'Mila', childLastName: 'Graf', childBirthDate: '2019-03-08', message: 'Mila did two trial classes.', minutesAgo: 120,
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
        'Our competition squad brought home two medals from the Hilltop Open.\n\nMara Lehmann won all four of her fights at -57 kg. Nils Ammann took bronze at -73 kg.\n\nNext up: the Lakeside Youth Cup.',
        'Notre groupe compétition rapporte deux médailles du Hilltop Open.\n\nMara Lehmann a gagné ses quatre combats en -57 kg. Nils Ammann prend le bronze en -73 kg.\n\nProchaine étape : la Coupe jeunesse de Lakeside.',
        'Unser Wettkampfkader bringt zwei Medaillen vom Hilltop Open nach Hause.\n\nMara Lehmann gewann alle vier Kämpfe in der Kategorie -57 kg. Nils Ammann holte Bronze in der Kategorie -73 kg.\n\nAls Nächstes: der Lakeside Jugend-Cup.',
        '選手クラスが Hilltop Open でメダル2個を獲得しました。\n\nマーラ・レーマンは-57kg級で4試合すべてに勝利。ニルス・アマンは-73kg級で銅メダルでした。\n\n次は Lakeside ユースカップです。'),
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
  noticeReads: { postId: gradingNotice, readBy: 4, audience: 6 },
  judo,
};
