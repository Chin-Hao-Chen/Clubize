// @ts-expect-error react-dom 在這個專案沒有型別宣告，只用來在測試裡把元件轉成字串
import { renderToStaticMarkup } from 'react-dom/server';

import MeScreen from '@/app/(tabs)/me';
import MyClubsScreen from '@/app/my-clubs';
import { DataProvider } from '@/data/DataProvider';
import { FakeRepository } from '@/data/fakeRepository';
import i18n from '@/i18n';

let mockClub: { id: string; name: string; logoUrl: null; role: 'member' | 'admin' } = { id: 'c1', name: 'Lausanne Mariners', logoUrl: null, role: 'member' };
const mockOther = { id: 'c2', name: 'Zurich Bears', logoUrl: null, role: 'member' as const };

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
jest.mock('@/lib/clubs', () => ({ useClubs: () => ({ clubs: [mockClub, mockOther], current: mockClub, select: jest.fn(), refresh: jest.fn() }) }));
jest.mock('@/theme/ThemeProvider', () => ({
  useTheme: () => ({ colors: jest.requireActual('@/theme/palette').lightPalette, preference: 'light', setPreference: jest.fn() }),
}));

// DataProvider 的查詢快取會排 5 分鐘的清除計時器；用假計時器，Jest 跑完才會結束
beforeAll(() => jest.useFakeTimers());
afterAll(() => jest.useRealTimers());

const render = (screen = <MeScreen />) =>
  renderToStaticMarkup(
    <DataProvider repo={new FakeRepository({
      club: mockClub,
      me: { userId: 'u1', displayName: 'Pat', role: 'member', children: [], ownPlayers: [] },
      teams: [], players: [], events: [], attendance: [], posts: [], venues: [], notifications: [],
    })}>
      {screen}
    </DataProvider>,
  );

describe('Me screen order', () => {
  it.each([
    ['zh-Hant', ['我的俱樂部', 'Lausanne Mariners', '我的球員', '外觀', '語言', '帳號', 'Pat']],
    ['en', ['My clubs', 'Lausanne Mariners', 'My players', 'Appearance', 'Language', 'Account', 'Pat']],
  ])('is clubs, players, appearance, language, account (%s)', async (lang, titles) => {
    await i18n.changeLanguage(lang);
    const html = render();
    const at = titles.map((title) => html.indexOf(`>${title}<`));
    expect(at).not.toContain(-1);
    expect(at).toEqual([...at].sort((x, y) => x - y));
  });

  it.each([
    ['en', ['Sign out', 'Edit name', 'Change password', 'Delete account', 'Leave this club']],
    ['zh-Hant', ['登出', '修改名字', '修改密碼', '刪除帳號', '退出這個俱樂部']],
  ])('keeps account actions off this tab (%s)', async (lang, actions) => {
    await i18n.changeLanguage(lang);
    const html = render();
    for (const action of actions) expect(html).not.toContain(action);
  });
});

describe('My clubs page', () => {
  const as = async (role: 'member' | 'admin') => {
    mockClub = { ...mockClub, role };
    await i18n.changeLanguage('zh-Hant');
  };
  const order = (html: string, titles: string[]) => titles.map((title) => html.indexOf(`>${title}<`));

  it('is where the other clubs and the club actions are, not on the Me tab', async () => {
    await as('admin');
    const html = render();
    for (const title of ['Zurich Bears', '成員', '球員申請待核准', '俱樂部設定', '加入其他俱樂部', '建立其他俱樂部']) expect(html).not.toContain(`>${title}<`);
  });

  it('lists clubs, then what an admin manages, then join and create', async () => {
    await as('admin');
    const at = order(render(<MyClubsScreen />), ['Lausanne Mariners', 'Zurich Bears', '成員', '球員申請待核准', '俱樂部設定', '加入其他俱樂部', '建立其他俱樂部']);
    expect(at).not.toContain(-1);
    expect(at).toEqual([...at].sort((x, y) => x - y));
  });

  it('offers a member no management', async () => {
    await as('member');
    const html = render(<MyClubsScreen />);
    expect(order(html, ['Lausanne Mariners', '加入其他俱樂部', '建立其他俱樂部'])).not.toContain(-1);
    for (const title of ['球員申請待核准', '俱樂部設定']) expect(html).not.toContain(title);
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
