import { act } from 'react';
import { createRoot, type Root, type TestInstance } from 'test-renderer';

import { AddToTeam } from '@/components/roster';
import type { Player } from '@/data/types';
import i18n from '@/i18n';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }), SafeAreaView: 'View' }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'en-US', languageCode: 'en' }] }));
jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));
jest.mock('@/theme/ThemeProvider', () => ({ useTheme: () => ({ colors: jest.requireActual('@/theme/palette').lightPalette }) }));
const mockRepo = { addPlayer: jest.fn(), addExistingPlayer: jest.fn() };
let mockPlayers: Player[] = [];
jest.mock('@/data/queries', () => ({
  useClubAction: (f: (repo: unknown, v: unknown) => unknown) => ({ isPending: false, mutateAsync: async (v: unknown) => f(mockRepo, v) }),
  useClubPlayers: () => ({ data: mockPlayers }),
}));

beforeAll(async () => {
  await i18n.changeLanguage('zh-Hant');
});

const player: Player = {
  id: 'p1', teamId: null, teamIds: [], firstName: '小明', lastName: '王', jerseyNumber: null, position: null, bats: 'S', throws: 'L', userId: null,
};

describe('adding players to a team', () => {
  const second: Player = { ...player, id: 'p2', firstName: '大華', lastName: '陳', bats: null, throws: 'R' };
  let root: Root;

  const all = (match: (e: TestInstance) => boolean) => root.container.queryAll(match);
  const only = <X,>(found: X[], what: string) => {
    if (found.length !== 1) throw new Error(`${found.length} found: ${what}`);
    return found[0];
  };
  const textOf = (e: TestInstance): string => e.children.map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
  const text = () => textOf(root.container);
  const press = (label: string) => act(async () => {
    only(all((e) => !!e.props.onClick && textOf(e) === label), label).props.onClick({ stopPropagation() {} });
  });
  const input = (label: string) => only(all((e) => e.type === 'TextInput' && e.props.accessibilityLabel === label), label).props;
  const type = (label: string, value: string) => act(async () => input(label).onChangeText(value));
  /** 目前選了哪些選項。 */
  const chosen = () => all((e) => !!e.props.accessibilityState?.selected).map(textOf);

  beforeEach(async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    jest.clearAllMocks();
    mockPlayers = [player, second, { ...player, id: 'p3', firstName: '有隊', teamIds: ['t9'] }];
    root = createRoot();
    await act(async () => root.render(<AddToTeam teamId="t1" />));
  });
  afterEach(() => act(async () => root.unmount()));

  it('fills the one form with the player that was tapped, and locks the name', async () => {
    expect(text()).not.toContain('有隊');
    await press('小明 王');
    expect([input('名字').value, input('姓氏').value]).toEqual(['小明', '王']);
    expect([input('名字').readOnly, input('姓氏').readOnly]).toEqual([true, true]);
    expect(chosen()).toEqual(['小明 王', '左右開弓', '左']);
    expect(text()).not.toContain('新增球員');
  });

  it('adds the tapped player to the team instead of creating a second one', async () => {
    await press('小明 王');
    await type('背號', '21');
    await press('加入這隊');
    expect(mockRepo.addExistingPlayer).toHaveBeenCalledWith('t1', 'p1', { jersey: 21, position: null, bats: 'S', throws: 'L' });
    expect(mockRepo.addPlayer).not.toHaveBeenCalled();
    expect([input('名字').value, input('背號').value]).toEqual(['', '']);
  });

  it('empties the form when the same player is tapped again', async () => {
    await press('小明 王');
    await type('背號', '21');
    await press('小明 王');
    expect([input('名字').value, input('背號').value, input('名字').readOnly]).toEqual(['', '', false]);
    expect(chosen()).toEqual(['不填', '不填']);
    expect(text()).toContain('新增球員');
  });

  it('keeps nothing from the previous player when another is tapped', async () => {
    await press('小明 王');
    await type('背號', '21');
    await press('大華 陳');
    expect([input('名字').value, input('背號').value]).toEqual(['大華', '']);
    expect(chosen()).toEqual(['大華 陳', '不填', '右']);
  });

  it('still creates a new player when nobody is tapped', async () => {
    await type('名字', '新人');
    await press('新增球員');
    expect(mockRepo.addPlayer).toHaveBeenCalledWith('t1', { firstName: '新人', lastName: '', jersey: null, position: null, bats: null, throws: null });
    expect(mockRepo.addExistingPlayer).not.toHaveBeenCalled();
  });
});
