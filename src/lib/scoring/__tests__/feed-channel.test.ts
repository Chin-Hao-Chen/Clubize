import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

import { watchClubGames, watchGame } from '@/lib/scoring/feed-channel';

// 用真的 supabase-js 頻道（不連線），確認同一場比賽能同時被兩個畫面訂閱
class NoSocket {
  readyState = 0;
  close() {}
  send() {}
}
jest.useFakeTimers();
const opened: SupabaseClient[] = [];
const client = () => {
  const c = createClient('http://localhost:1', 'key', { realtime: { transport: NoSocket as never }, auth: { autoRefreshToken: false, persistSession: false } });
  opened.push(c);
  return c;
};
afterEach(() => {
  for (const c of opened.splice(0)) {
    void c.realtime.disconnect();
  }
});

test('首頁和比賽頁可以同時看同一場比賽，停掉一個不影響另一個', () => {
  const c = client();
  const stopHome = watchGame(c, 'g1', 'r1', () => {});
  const stopPage = watchGame(c, 'g1', 'r1', () => {});
  expect(c.getChannels()).toHaveLength(2);
  stopHome();
  expect(c.getChannels()).toHaveLength(1);
  stopPage();
  expect(c.getChannels()).toHaveLength(0);
});

type Joined = { bindings: { postgres_changes: { filter: { event: string; table: string; filter?: string } }[] } };
const watched = (recordId: string | null) => {
  const c = client();
  watchGame(c, 'g1', recordId, () => {});
  return (c.getChannels()[0] as unknown as Joined).bindings.postgres_changes.map((b) => b.filter);
};

test('「上一步」是刪除事件，Realtime 不能用欄位過濾刪除，所以不加過濾', () => {
  expect(watched('r1')).toContainEqual({ event: 'DELETE', schema: 'public', table: 'game_events' });
});

test('還沒有記錄時只看比賽和記錄本身', () => {
  expect(watched(null).map((f) => f.table).sort()).toEqual(['game_records', 'games']);
});

test('首頁要知道自己俱樂部的比賽何時開始和結束：主場、客場都看', () => {
  const c = client();
  const stop = watchClubGames(c, ['t1', 't2'], () => {});
  const filters = (c.getChannels()[0] as unknown as Joined).bindings.postgres_changes.map((b) => b.filter);
  expect(filters).toEqual([
    { event: 'UPDATE', schema: 'public', table: 'games', filter: 'home_team_id=in.(t1,t2)' },
    { event: 'UPDATE', schema: 'public', table: 'games', filter: 'away_team_id=in.(t1,t2)' },
  ]);
  stop();
  expect(c.getChannels()).toHaveLength(0);
});

test('從背景回到 App 時補讀一次，停止訂閱後不再補讀', () => {
  let fire: (s: string) => void = () => {};
  const remove = jest.fn(() => (fire = () => {}));
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, fn: (s: string) => void) => {
    fire = fn;
    return { remove };
  }) as never);
  const onChange = jest.fn();
  const stop = watchGame(client(), 'g1', 'r1', onChange);
  fire('background');
  expect(onChange).toHaveBeenCalledTimes(0);
  fire('active');
  expect(onChange).toHaveBeenCalledTimes(1);
  stop();
  expect(remove).toHaveBeenCalled();
  jest.restoreAllMocks();
});
