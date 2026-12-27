jest.mock('@/lib/supabase', () => ({ supabase: {} }));
// eslint-disable-next-line import/first -- 要在 jest.mock 之後載入
import { EVENT_SELECT } from '@/lib/events';

test('活動查詢帶上連結的比賽', () => {
  expect(EVENT_SELECT).toContain('game:games(');
});
