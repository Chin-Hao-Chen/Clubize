import { act } from 'react';
import { createRoot, type Root, type TestInstance } from 'test-renderer';

import InviteScreen from '@/app/invite/[code]';
import PrivacyScreen from '@/app/privacy';
import { DataProvider } from '@/data/DataProvider';
import i18n from '@/i18n';

// 從連結直接打開頁面：俱樂部資料還沒載入，或邀請碼讀不到
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    router: { push: jest.fn(), back: jest.fn(), canGoBack: () => false },
    useLocalSearchParams: () => ({ code: 'ABC234' }),
    useFocusEffect: (fn: () => void) => useEffect(fn, [fn]),
  };
});
jest.mock('react-native-qrcode-svg', () => () => null);
jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'zh-Hant', languageCode: 'zh' }] }));
jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(async () => null), setItem: jest.fn(async () => {}) }));
jest.mock('@/lib/supabase', () => {
  const query: object = new Proxy({}, { get: (_t, key) => (key === 'then' ? (done: (r: unknown) => void) => done({ data: null, error: null }) : () => query) });
  return { supabase: { from: () => query, rpc: () => query } };
});
jest.mock('@/lib/auth', () => ({ useAuth: () => ({ session: null, profile: null }) }));
jest.mock('@/lib/clubs', () => ({ useClubs: () => ({ clubs: [], current: null }) }));
jest.mock('@/theme/ThemeProvider', () => ({
  useTheme: () => ({ colors: jest.requireActual('@/theme/palette').lightPalette, preference: 'light', setPreference: jest.fn() }),
  useThemeSchemeOrNull: () => 'light',
}));

let root: Root;
const textOf = (e: TestInstance): string => e.children.map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
const show = (screen: React.ReactNode) => act(async () => root.render(<DataProvider>{screen}</DataProvider>));

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  await i18n.changeLanguage('zh-Hant');
  root = createRoot();
});
afterEach(async () => {
  await act(async () => root.unmount());
});

test('俱樂部還沒載入時打開隱私權說明不會當掉', async () => {
  await expect(show(<PrivacyScreen />)).resolves.not.toThrow();
});

test('讀不到的邀請碼顯示說明，而不是一直載入中', async () => {
  await show(<InviteScreen />);
  expect(textOf(root.container)).toContain('這個邀請已經不存在');
});
