// @ts-expect-error react-dom 在這個專案沒有型別宣告，只用來在測試裡把元件轉成字串
import { renderToStaticMarkup } from 'react-dom/server';

import MeScreen from '@/app/(tabs)/me';
import { DataProvider } from '@/data/DataProvider';
import { FakeRepository } from '@/data/fakeRepository';
import i18n from '@/i18n';

const mockClub = { id: 'c1', name: 'Lausanne Mariners', logoUrl: null, role: 'member' as const };

jest.mock('react-native', () => jest.requireActual('react-native-web'));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }), SafeAreaView: 'div' }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('expo-constants', () => ({ expoConfig: { version: '1.0.0' } }));
jest.mock('expo-image-manipulator', () => ({}));
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'en-US', languageCode: 'en' }] }));
jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/auth', () => ({ useAuth: () => ({ session: null, profile: { display_name: 'Pat' }, saveName: jest.fn(), signOut: jest.fn() }) }));
jest.mock('@/lib/clubs', () => ({ useClubs: () => ({ clubs: [mockClub], current: mockClub, select: jest.fn(), refresh: jest.fn() }) }));
jest.mock('@/theme/ThemeProvider', () => ({
  useTheme: () => ({ colors: jest.requireActual('@/theme/palette').lightPalette, preference: 'light', setPreference: jest.fn() }),
}));

// DataProvider 的查詢快取會排 5 分鐘的清除計時器；用假計時器，Jest 跑完才會結束
beforeAll(() => jest.useFakeTimers());
afterAll(() => jest.useRealTimers());

const render = () =>
  renderToStaticMarkup(
    <DataProvider repo={new FakeRepository({
      club: mockClub,
      me: { userId: 'u1', displayName: 'Pat', role: 'member', children: [], ownPlayers: [] },
      teams: [], players: [], events: [], attendance: [], posts: [], venues: [], notifications: [],
    })}>
      <MeScreen />
    </DataProvider>,
  );

describe('Me screen account section', () => {
  it.each([
    ['en', 'Sign out', 'Leave this club'],
    ['zh-Hant', '登出', '退出這個俱樂部'],
  ])('offers sign out but no way to leave the club (%s)', async (lang, signOut, leave) => {
    await i18n.changeLanguage(lang);
    const html = render();
    expect(html).toContain(signOut);
    expect(html).toContain('Lausanne Mariners');
    expect(html).not.toContain(leave);
  });
});

describe('Me screen players section', () => {
  it.each([
    ['zh-Hant', '我的球員', '我的小孩'],
    ['en', 'My players', 'My children'],
    ['de', 'Meine Spieler', 'Meine Kinder'],
    ['fr', 'Mes joueurs', 'Mes enfants'],
  ])('is titled "my players" (%s)', async (lang, title, oldTitle) => {
    await i18n.changeLanguage(lang);
    const html = render();
    expect(html).toContain(title);
    expect(html).not.toContain(oldTitle);
  });

  it.each([
    ['zh-Hant', '「我的球員」'],
    ['en', 'under My players'],
  ])('is named the same in the request confirmation (%s)', async (lang, title) => {
    await i18n.changeLanguage(lang);
    expect(i18n.t('addChild.sent')).toContain(title);
  });
});
