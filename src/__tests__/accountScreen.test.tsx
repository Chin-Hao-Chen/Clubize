import { act } from 'react';
import { Alert } from 'react-native';
import { createRoot, type Root, type TestInstance } from 'test-renderer';

import AccountScreen from '@/app/account';
import ChangeEmailScreen from '@/app/change-email';
import i18n from '@/i18n';

const mockPush = jest.fn();
const mockBack = jest.fn();
const mockUpdateUser = jest.fn();
const mockRefresh = jest.fn(async () => {});
const mockSignOut = jest.fn(async () => {});
let mockUser: { email: string; new_email?: string; app_metadata: { providers: string[] } };

jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('expo-linking', () => ({ createURL: (p: string) => `clubize://${p}`, getInitialURL: async () => null, addEventListener: () => ({ remove() {} }) }));
jest.mock('expo-router', () => ({ router: { push: (...a: unknown[]) => mockPush(...a), back: () => mockBack() } }));
jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'zh-Hant', languageCode: 'zh' }] }));
jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(async () => null), setItem: jest.fn(async () => {}) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }), SafeAreaView: 'View' }));
jest.mock('@/lib/supabase', () => ({ supabase: { auth: { updateUser: (...a: unknown[]) => mockUpdateUser(...a) } } }));
jest.mock('@/lib/auth', () => ({
  useAuth: () => ({
    session: { user: mockUser }, profile: { display_name: '小明 王', first_name: '小明', last_name: '王' },
    saveName: jest.fn(), signOut: mockSignOut, refreshUser: mockRefresh,
  }),
}));
jest.mock('@/theme/ThemeProvider', () => ({
  useTheme: () => ({ colors: jest.requireActual('@/theme/palette').lightPalette, preference: 'light', setPreference: jest.fn() }),
  useThemeSchemeOrNull: () => 'light',
}));
jest.mock('@/data/DataProvider', () => ({ RequireRepo: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('@/data/queries', () => ({
  useMe: () => ({ data: undefined }),
  useClubAction: () => ({ isPending: false, mutateAsync: jest.fn() }),
}));

let root: Root;
const all = (match: (e: TestInstance) => boolean) => root.container.queryAll(match);
const textOf = (e: TestInstance): string => e.children.map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
const pressables = () => all((e) => !!e.props.onClick).map(textOf);
const press = (label: string) =>
  act(async () => all((e) => !!e.props.onClick && textOf(e).startsWith(label))[0].props.onClick({ stopPropagation() {} }));
const type = (label: string, value: string) =>
  act(async () => all((e) => e.type === 'TextInput' && e.props.accessibilityLabel === label)[0].props.onChangeText(value));
const show = (el: React.ReactElement) => act(async () => root.render(el));
const text = () => textOf(root.container as unknown as TestInstance);

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
  mockUpdateUser.mockResolvedValue({ data: {}, error: null });
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  mockUser = { email: 'old@x.com', app_metadata: { providers: ['email'] } };
  await i18n.changeLanguage('zh-Hant');
  root = createRoot();
});
afterEach(() => act(async () => root.unmount()));

describe('account page', () => {
  it('lists the account actions in the agreed order', async () => {
    await show(<AccountScreen />);
    expect(pressables().map((l) => l.replace('old@x.com', ''))).toEqual(['修改名字', '更換 Email', '修改密碼', '隱私權說明', '登出', '刪除帳號']);
  });

  it('opens the change email page', async () => {
    await show(<AccountScreen />);
    await press('更換 Email');
    expect(mockPush).toHaveBeenCalledWith('/change-email');
  });

  it('offers no email or password change to people who only sign in with Google', async () => {
    mockUser = { email: 'g@x.com', app_metadata: { providers: ['google'] } };
    await show(<AccountScreen />);
    expect(pressables()).toEqual(['修改名字', '隱私權說明', '登出', '刪除帳號']);
    expect(text()).toContain('g@x.com');
  });

  it('shows a new email that still waits for confirmation, and can check again', async () => {
    mockUser = { ...mockUser, new_email: 'new@x.com' };
    await show(<AccountScreen />);
    expect(text()).toContain('old@x.com');
    expect(text()).toContain('new@x.com');
    await press('我已確認');
    expect(mockRefresh).toHaveBeenCalledTimes(1);
  });
});

describe('change email page', () => {
  it('sends the confirmation and says where to look', async () => {
    await show(<ChangeEmailScreen />);
    await type('新的 Email', 'New@x.com');
    await press('寄出確認信');
    expect(mockUpdateUser).toHaveBeenCalledWith({ email: 'new@x.com' }, { emailRedirectTo: 'clubize://auth-callback' });
    expect(text()).toContain('new@x.com');
    await press('完成');
    expect(mockBack).toHaveBeenCalled();
  });

  it('refuses the current email without sending anything', async () => {
    await show(<ChangeEmailScreen />);
    await type('新的 Email', 'OLD@x.com');
    await press('寄出確認信');
    expect(mockUpdateUser).not.toHaveBeenCalled();
    expect(text()).toContain('這就是你目前的 Email');
  });

  it('says so when another account already uses the email', async () => {
    mockUpdateUser.mockResolvedValue({ data: {}, error: { message: 'A user with this email address has already been registered', status: 422 } });
    await show(<ChangeEmailScreen />);
    await type('新的 Email', 'taken@x.com');
    await press('寄出確認信');
    expect(text()).toContain('這個 Email 已經有人使用');
  });
});
