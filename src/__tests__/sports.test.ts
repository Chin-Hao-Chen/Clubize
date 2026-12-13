import mockAsyncStorage from '@react-native-async-storage/async-storage/jest/async-storage-mock';

import { baseballDemo } from '@/data/demo';
import { judoDemo } from '@/data/demoJudo';
import { DemoRepository } from '@/data/demoRepository';
import i18n from '@/i18n';
import { avatarText, eventTypesFor, sportConfig } from '@/sports';
import { computeProgress, nextGrade } from '@/sports/judo/grades';

jest.mock('@react-native-async-storage/async-storage', () => mockAsyncStorage);

const LENA = '00000000-0000-4000-8102-000000000001';
const AIKO = '00000000-0000-4000-8102-000000000003';
const NILS = '00000000-0000-4000-8102-000000000031';
const MIDS = '00000000-0000-4000-8101-000000000005';

describe('sport modules', () => {
  it('offers event types per sport', () => {
    expect(eventTypesFor(['baseball'])).not.toContain('grading');
    expect(eventTypesFor(['judo'])).toContain('grading');
    expect(eventTypesFor(['baseball', 'judo'])).toEqual(expect.arrayContaining(['game', 'practice', 'grading']));
    expect(sportConfig('judo').hasOpponent).toBe(false);
  });

  it('shows a number for baseball and initials for judo', () => {
    const p = { jerseyNumber: '7', firstName: 'Lena', lastName: 'Zimmermann' };
    expect(avatarText('baseball', p, '#')).toBe('#7');
    expect(avatarText('judo', p)).toBe('LZ');
  });

  it('uses judo wording through i18n context and falls back to the plain key', async () => {
    await i18n.changeLanguage('en');
    expect(i18n.t('tabs.teams', { context: 'judo' })).toBe('Groups');
    expect(i18n.t('team.players', { context: 'judo', count: 3 })).toBe('3 judoka');
    expect(i18n.t('tabs.home', { context: 'judo' })).toBe(i18n.t('tabs.home'));
    await i18n.changeLanguage('de');
    expect(i18n.t('eventType.game', { context: 'judo' })).toBe('Wettkampf');
    expect(i18n.t('judo.grade.5kyu')).toBe('Gelber Gurt (5. Kyu)');
    await i18n.changeLanguage('en');
  });
});

describe('judo progress', () => {
  it('counts classes since the last grade and applies the club rule', () => {
    const p = computeProgress({
      playerId: 'x',
      grades: [{ grade: '6kyu', awardedOn: '2026-06-01', examiner: null }],
      attended: ['2026-05-20', '2026-06-01', '2026-06-05', '2026-07-01'],
      age: 8,
      rules: [{ grade: '5kyu', minAge: 8, minSessions: 3 }],
    });
    expect(p).toMatchObject({ grade: '6kyu', sessions: 3, nextGrade: '5kyu', eligible: true });
    expect(computeProgress({ playerId: 'x', grades: [], attended: [], age: 5, rules: [{ grade: '6kyu', minAge: 6, minSessions: 0 }] }).eligible).toBe(false);
    expect(nextGrade('5dan')).toBeNull();
  });

  it('demo judo club matches the database seed', async () => {
    const repo = new DemoRepository(new Date(), judoDemo);
    expect((await repo.getClub()).sports).toEqual(['judo']);
    const lena = await repo.getJudoProgress(LENA);
    expect(lena).toMatchObject({ grade: '6kyu', sessions: 27, nextGrade: '5kyu', minSessions: 30, eligible: false });
    const kids = await repo.listJudoProgress(MIDS);
    expect(kids.find((k) => k.playerId === AIKO)?.eligible).toBe(true);
    // The demo user coaches the squad: sees licences there, and can record a grade
    expect((await repo.getJudoProfile(NILS))?.licenceNumber).toBe('SJV-DEMO-0031');
    await repo.addJudoGrade(AIKO, { grade: '4kyu', awardedOn: '2099-01-01', examiner: null });
    expect((await repo.getJudoProgress(AIKO))?.grade).toBe('4kyu');
  });

  it('keeps the baseball demo unchanged', async () => {
    const repo = new DemoRepository(new Date(), baseballDemo);
    const teams = await repo.listTeams();
    expect(teams.every((t) => t.sport === 'baseball')).toBe(true);
  });
});
