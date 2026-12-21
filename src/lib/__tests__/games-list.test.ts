import type { GameListItem } from '@/data/types';
import { groupGames, toGameListItem, type GameListRow } from '@/lib/games-list';

const row = (o: Partial<GameListRow>): GameListRow => ({
  id: 'g', status: 'scheduled', kind: 'friendly', competition: null, starts_at: '2027-04-01T10:00:00Z',
  home_team_id: 'h', away_team_id: 'a', home_score: null, away_score: null,
  home: { name: 'Mariners', club_id: 'c' }, away: { name: 'Cardinals', club_id: 'c2' }, records: [], ...o,
});

test('有記錄完成就算已結束，比分用記錄的（客隊在前）', () => {
  const g = toGameListItem(row({ status: 'live', records: [{ status: 'final', home_score: 4, away_score: 3 }] }));
  expect(g).toMatchObject({ status: 'final', score: [3, 4], awayName: 'Cardinals', homeName: 'Mariners' });
});

test('正式比分優先於記錄比分', () => {
  const g = toGameListItem(row({ status: 'final', home_score: 5, away_score: 1, records: [{ status: 'final', home_score: 4, away_score: 3 }] }));
  expect(g.score).toEqual([1, 5]);
});

test('進行中沒有比分', () => {
  expect(toGameListItem(row({ status: 'live', records: [{ status: 'live', home_score: null, away_score: null }] }))).toMatchObject({ status: 'live', score: null });
});

test('分組：即將開始最近的在前，已結束最新的在前', () => {
  const it = (id: string, status: GameListItem['status'], startsAt: string) => ({ id, status, startsAt }) as GameListItem;
  const g = groupGames([it('f1', 'final', '2027-01-01'), it('s2', 'scheduled', '2027-06-01'), it('l', 'live', '2027-03-01'), it('s1', 'scheduled', '2027-05-01'), it('f2', 'final', '2027-02-01')]);
  expect(g.live.map((x) => x.id)).toEqual(['l']);
  expect(g.scheduled.map((x) => x.id)).toEqual(['s1', 's2']);
  expect(g.final.map((x) => x.id)).toEqual(['f2', 'f1']);
});
