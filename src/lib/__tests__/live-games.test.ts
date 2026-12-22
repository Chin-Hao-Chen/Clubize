import type { GameListItem } from '@/data/types';
import { lookup } from '@/i18n/lookup';
import type { Lang } from '@/i18n/pick-language';
import { liveGames, liveSituation } from '@/lib/live-games';
import type { LiveSnapshot } from '@/lib/scoring/engine';

const now = new Date('2027-04-10T12:00:00Z');
const it_ = (id: string, over: Partial<GameListItem> = {}): GameListItem => ({
  id, status: 'live', kind: 'friendly', competition: null, startsAt: '2027-04-10T10:00:00Z',
  homeTeamId: 'other', awayTeamId: 'guest', homeName: 'H', awayName: 'A', score: null, ...over,
});

test('只留進行中的比賽', () => {
  const list = [it_('l'), it_('s', { status: 'scheduled' }), it_('f', { status: 'final' })];
  expect(liveGames(list, [], now).map((g) => g.id)).toEqual(['l']);
});

test('忘了按結束的比賽，開賽超過 24 小時就不顯示', () => {
  const list = [it_('old', { startsAt: '2027-04-09T11:59:00Z' }), it_('recent', { startsAt: '2027-04-09T12:01:00Z' })];
  expect(liveGames(list, [], now).map((g) => g.id)).toEqual(['recent']);
});

test('自己球隊的排最前面（主客隊都算），其次依開賽時間', () => {
  const list = [
    it_('late', { startsAt: '2027-04-10T11:00:00Z' }),
    it_('early', { startsAt: '2027-04-10T08:00:00Z' }),
    it_('mineAway', { startsAt: '2027-04-10T11:30:00Z', awayTeamId: 't1' }),
    it_('mineHome', { startsAt: '2027-04-10T09:00:00Z', homeTeamId: 't1' }),
  ];
  expect(liveGames(list, ['t1'], now).map((g) => g.id)).toEqual(['mineHome', 'mineAway', 'early', 'late']);
});

describe('liveSituation', () => {
  const snap = (over: Partial<LiveSnapshot> = {}): LiveSnapshot => ({
    inning: 4, top: false, outs: 1, balls: 0, strikes: 0, bases: [true, false, true], runs: [[], []], hits: [0, 0], errors: [0, 0], over: false, ...over,
  });
  const say = (lang: Lang, over?: Partial<LiveSnapshot>) => liveSituation(snap(over), (k, p) => lookup(lang, k, p));

  test('局數、出局數、壘上跑者', () => {
    expect(say('zh-Hant')).toBe('4 局下 · 1 出局 · 一、三壘有人');
    expect(say('en')).toBe('Bottom 4 · 1 out · Runners on 1st & 3rd');
    expect(say('fr')).toBe('Fin 4e · 1 retrait · Coureurs en 1re et 3e');
    expect(say('de')).toBe('4. Inning unten · 1 Out · Läufer auf 1 und 3');
  });

  test('滿壘與壘上無人', () => {
    expect(say('zh-Hant', { top: true, outs: 2, bases: [true, true, true] })).toBe('4 局上 · 2 出局 · 滿壘');
    expect(say('en', { outs: 0, bases: [false, false, false] })).toBe('Bottom 4 · 0 outs · Bases empty');
  });
});
