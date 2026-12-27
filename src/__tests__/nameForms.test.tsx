import { act } from 'react';
import { createRoot, type Root, type TestInstance } from 'test-renderer';

import AccountScreen from '@/app/account';
import ProfileNameScreen from '@/app/profile-name';
import { RosterEntryEditor } from '@/components/roster';
import type { Player } from '@/data/types';
import i18n from '@/i18n';

const mockSaveName = jest.fn(async () => {});
const mockRepo = { updateRosterEntry: jest.fn(async () => {}), endRosterEntry: jest.fn(async () => {}) };
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '1.0.0' } }, expoConfig: { version: '1.0.0' } }));
jest.mock('expo-image-manipulator', () => ({}));
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'zh-Hant', languageCode: 'zh' }] }));
jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(async () => null), setItem: jest.fn(async () => {}) }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/auth', () => ({
  useAuth: () => ({ session: null, profile: { display_name: '小明 王', first_name: '小明', last_name: '王' }, saveName: mockSaveName, signOut: jest.fn() }),
}));
jest.mock('@/lib/clubs', () => ({ useClubs: () => ({ clubs: [], current: null, select: jest.fn(), refresh: jest.fn() }) }));
jest.mock('@/theme/ThemeProvider', () => ({
  useTheme: () => ({ colors: jest.requireActual('@/theme/palette').lightPalette, preference: 'light', setPreference: jest.fn() }),
  useThemeSchemeOrNull: () => 'light',
}));
jest.mock('@/data/DataProvider', () => ({ RequireRepo: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('@/data/queries', () => {
  const none = () => ({ data: undefined });
  return {
    useMe: none, useTeams: none, useChildRequests: none, useTeamJoins: none, usePlayer: none,
    useClubAction: (fn: (repo: unknown, v: unknown) => Promise<unknown>) => ({ isPending: false, mutateAsync: (v: unknown) => fn(mockRepo, v) }),
  };
});

let root: Root;
const all = (match: (e: TestInstance) => boolean) => root.container.queryAll(match);
const only = <X,>(found: X[], what: string) => {
  if (found.length !== 1) throw new Error(`${found.length} found: ${what}`);
  return found[0];
};
const textOf = (e: TestInstance): string => e.children.map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
const button = (label: string) => only(all((e) => !!e.props.onClick && textOf(e) === label), label);
const press = (label: string) => act(async () => button(label).props.onClick({ stopPropagation() {} }));
const input = (label: string) => only(all((e) => e.type === 'TextInput' && e.props.accessibilityLabel === label), label).props;
const type = (label: string, value: string) => act(async () => input(label).onChangeText(value));
const disabled = (label: string) => !!button(label).props.accessibilityState?.disabled;
const show = (el: React.ReactElement) => act(async () => root.render(el));

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
  await i18n.changeLanguage('zh-Hant');
  root = createRoot();
});
afterEach(() => act(async () => root.unmount()));

describe('account name', () => {
  it('asks for first and last name at first sign-in, last name optional', async () => {
    await show(<ProfileNameScreen />);
    expect(disabled('繼續')).toBe(true);
    await type('姓氏', '王');
    expect(disabled('繼續')).toBe(true);
    await type('名字', '小明');
    await press('繼續');
    expect(mockSaveName).toHaveBeenCalledWith({ firstName: '小明', lastName: '王' });
  });

  it('edits both on the account page, starting from what is saved', async () => {
    await show(<AccountScreen />);
    await press('修改名字');
    expect([input('名字').value, input('姓氏').value]).toEqual(['小明', '王']);
    expect([input('名字').maxLength, input('姓氏').maxLength]).toEqual([40, 40]);
    expect(disabled('儲存')).toBe(true);
    await type('姓氏', '陳');
    await press('儲存');
    expect(mockSaveName).toHaveBeenCalledWith({ firstName: '小明', lastName: '陳' });
  });
});

describe('player name in the roster editor', () => {
  const player: Player = {
    id: 'p1', teamId: 't1', teamIds: ['t1'], firstName: '小明', lastName: '', jerseyNumber: '7', position: 'P', bats: 'R', throws: 'R', userId: null,
  };

  it('can be corrected, and is saved with the rest', async () => {
    await show(<RosterEntryEditor teamId="t1" player={player} onDone={() => {}} />);
    expect([input('名字').value, input('姓氏').value]).toEqual(['小明', '']);
    await type('名字', ' 曉明 ');
    await type('姓氏', '王');
    await press('儲存');
    expect(mockRepo.updateRosterEntry).toHaveBeenCalledWith('t1', 'p1', { jersey: 7, position: 'P', bats: 'R', throws: 'R' }, { firstName: '曉明', lastName: '王' });
  });

  it('cannot be saved without a first name', async () => {
    await show(<RosterEntryEditor teamId="t1" player={player} onDone={() => {}} />);
    await type('名字', ' ');
    expect(disabled('儲存')).toBe(true);
  });
});
