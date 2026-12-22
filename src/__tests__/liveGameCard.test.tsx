// @ts-expect-error react-dom 在這個專案沒有型別宣告，只用來在測試裡把元件轉成字串
import { renderToStaticMarkup } from 'react-dom/server';

import { LiveGameCardView } from '@/components/live-game-card';
import type { GameListItem } from '@/data/types';
import { initialState, type GameState } from '@/lib/scoring/engine';
import { slotLineup } from '@/lib/scoring/data';

jest.mock('react-native', () => jest.requireActual('react-native-web'));
jest.mock('expo-router', () => ({}));
jest.mock('@react-native-async-storage/async-storage', () => ({}));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/data/DataProvider', () => ({}));
jest.mock('@/i18n/useLang', () => ({
  useLang: () => ({ lang: 'zh-Hant', t2: (k: string, p?: Record<string, number>) => jest.requireActual('@/i18n/lookup').lookup('zh-Hant', k, p) }),
}));
jest.mock('@/theme/ThemeProvider', () => ({ useTheme: () => ({ colors: jest.requireActual('@/theme/palette').lightPalette }) }));

const game: GameListItem = {
  id: 'g', status: 'live', kind: 'friendly', competition: 'Cup', startsAt: '2027-04-10T10:00:00Z',
  homeTeamId: 'h', awayTeamId: 'a', homeName: 'Mariners', awayName: 'Cardinals', score: null,
};
const state = (over: Partial<GameState> = {}): GameState => ({ ...initialState([slotLineup(0, 9), slotLineup(1, 9)], 7), score: [13, 25], ...over });
const html = (s: GameState | null) => renderToStaticMarkup(<LiveGameCardView game={game} state={s} onPress={() => {}} />) as string;

test('顯示進行中、隊名、比分與局況', () => {
  const out = html(state());
  for (const text of ['>進行中<', '>Cardinals<', '>Mariners<', '>13<', '>25<', '1 局上 · 0 出局 · 壘上無人', 'Cup']) expect(out).toContain(text);
  expect(out.indexOf('>13<')).toBeLessThan(out.indexOf('>25<'));
});

test('整張卡是一個按鈕，念得出兩隊比分', () => {
  expect(html(state())).toMatch(/aria-label="進行中, Cardinals 13, Mariners 25, 1 局上[^"]*"[^>]*role="button"|role="button"[^>]*aria-label="進行中, Cardinals 13/);
});

test('還沒有比分時只顯示隊名，不顯示 0', () => {
  const out = html(null);
  expect(out).toContain('>Cardinals<');
  expect(out).toContain('>進行中<');
  expect(out).not.toMatch(/>0</);
  expect(out).not.toContain('局');
});

test('打完但還沒按完成：顯示已結束，不顯示局數', () => {
  const out = html(state({ over: true }));
  expect(out).toContain('>已結束<');
  expect(out).toContain('>25<');
  expect(out).not.toContain('局上');
});
