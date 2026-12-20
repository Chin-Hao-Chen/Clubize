jest.mock('@/lib/supabase', () => ({ supabase: {} }));
// eslint-disable-next-line import/first -- 要在 jest.mock 之後載入
import { EVENT_SELECT, gameSide, type EventGame } from '@/lib/events';

const game = (home: string, away: string, status: EventGame['status'] = 'scheduled'): EventGame => ({
  id: 'g', status, kind: 'friendly', competition: null, home_team_id: home, away_team_id: away, home_score: null, away_score: null, home: null, away: null,
});

test('活動查詢帶上連結的比賽', () => {
  expect(EVENT_SELECT).toContain('game:games(');
});

test('我方是主隊', () => {
  expect(gameSide(game('t1', 'opp'), ['t1', 't2'])).toEqual({ teamId: 't1', opponentId: 'opp', weAre: 'home' });
});

test('我方是客隊', () => {
  expect(gameSide(game('opp', 't2'), ['t1', 't2'])).toEqual({ teamId: 't2', opponentId: 'opp', weAre: 'away' });
});

test('兩隊都不是我方時回傳 null', () => {
  expect(gameSide(game('a', 'b'), ['t1'])).toBeNull();
});
