jest.mock('@/lib/supabase', () => ({ supabase: {} }));
// eslint-disable-next-line @typescript-eslint/no-require-imports -- 官方的 jest 替身
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
// eslint-disable-next-line import/first -- 要在 jest.mock 之後載入
import { GAME_LIST_SELECT } from '@/lib/scoring/data';

// games 與 game_records 之間有兩條關聯（每場的記錄、正式記錄），嵌入時一定要指定是哪一條
test('比賽列表的嵌入查詢指定 game_records 的關聯', () => {
  expect(GAME_LIST_SELECT).toContain('game_records!game_records_game_id_fkey(');
});
