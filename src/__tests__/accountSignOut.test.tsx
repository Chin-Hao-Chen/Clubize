import { act } from 'react';
import { createRoot, type Root, type TestInstance } from 'test-renderer';

import AccountScreen from '@/app/account';
import { DataProvider } from '@/data/DataProvider';
import i18n from '@/i18n';

// 登出後俱樂部資料先清空，過一下才轉到登入頁；這段空檔帳號頁還在畫面上
const mockUser = { id: 'u1', email: 'old@x.com', app_metadata: { providers: ['email'] } };
const mockClub = { id: 'c1', name: 'Mariners', logoUrl: null, role: 'member', description: null };
let mockSignedIn = true;
const mockSignOut = jest.fn(async () => { mockSignedIn = false; });

jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('expo-image-manipulator', () => ({}));
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'zh-Hant', languageCode: 'zh' }] }));
jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(async () => null), setItem: jest.fn(async () => {}) }));
jest.mock('@/lib/supabase', () => {
  const query: object = new Proxy({}, { get: (_t, key) => (key === 'then' ? (done: (r: unknown) => void) => done({ data: [], error: null }) : () => query) });
  return { supabase: { from: () => query, rpc: () => query } };
});
jest.mock('@/lib/auth', () => ({
  useAuth: () => ({ session: mockSignedIn ? { user: mockUser } : null, profile: null, saveName: jest.fn(), signOut: mockSignOut, refreshUser: jest.fn() }),
}));
jest.mock('@/lib/clubs', () => ({ useClubs: () => ({ clubs: [], current: mockSignedIn ? mockClub : null }) }));
jest.mock('@/theme/ThemeProvider', () => ({
  useTheme: () => ({ colors: jest.requireActual('@/theme/palette').lightPalette, preference: 'light', setPreference: jest.fn() }),
}));

let root: Root;
const textOf = (e: TestInstance): string => e.children.map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
const signOutRows = () => root.container.queryAll((e) => !!e.props.onClick && textOf(e) === '登出');
const show = () => act(async () => root.render(<DataProvider><AccountScreen /></DataProvider>));

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  jest.useFakeTimers();
  await i18n.changeLanguage('zh-Hant');
  root = createRoot();
});
afterEach(async () => {
  await act(async () => root.unmount());
  jest.useRealTimers();
});

test('在帳號頁登出不會當掉', async () => {
  await show();
  await act(async () => signOutRows()[0].props.onClick({ stopPropagation() {} }));
  expect(mockSignOut).toHaveBeenCalled();
  await show();
  expect(signOutRows()).toHaveLength(0);
});
