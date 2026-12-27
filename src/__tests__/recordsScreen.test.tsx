import { act } from 'react';
import { createRoot, type Root, type TestInstance } from 'test-renderer';

import RecordsScreen from '@/app/(tabs)/records';
import type { Player } from '@/data/types';
import i18n from '@/i18n';
import { currentSeason } from '@/lib/dates';
import { emptyBatting, emptyPitching } from '@/lib/stats';

const mockPush = jest.fn();
let mockStats: Record<string, unknown> = {};
const mockPlayer = (id: string, jerseyNumber: string, teamIds: string[]): Player => ({
  id, teamId: teamIds[0], teamIds, firstName: id, lastName: '', jerseyNumber, position: null, bats: null, throws: null, userId: null,
});
jest.mock('expo-router', () => ({ router: { push: (x: unknown) => mockPush(x) }, useFocusEffect: () => {} }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'en-US', languageCode: 'en' }] }));
jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));
jest.mock('@/theme/ThemeProvider', () => ({ useTheme: () => ({ colors: jest.requireActual('@/theme/palette').lightPalette }) }));
const mockQuery = (data: unknown) => ({ data, isLoading: false, error: null, refetch: jest.fn() });
jest.mock('@/data/queries', () => ({
  useTeams: () => mockQuery([{ id: 't1', name: 'U12', archived: false }, { id: 't2', name: 'U15', archived: false }]),
  useClubPlayers: () => mockQuery([mockPlayer('Ken', '7', ['t1']), mockPlayer('Ann', '3', ['t2'])]),
  usePlayers: (id: string | null) => mockQuery(id === 't2' ? [mockPlayer('Ann', '33', ['t2'])] : undefined),
  useClubStats: () => mockQuery(mockStats),
}));

const textOf = (e: TestInstance): string => e.children.map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
let root: Root;
const text = () => textOf(root.container);
const buttons = () => root.container.queryAll((e) => !!e.props.onClick);
const press = (label: string) => act(async () => buttons().find((e) => textOf(e).startsWith(label))!.props.onClick({ stopPropagation() {} }));
const order = () => ['Ken', 'Ann'].filter((n) => text().includes(n)).sort((a, b) => text().indexOf(a) - text().indexOf(b));

const year = currentSeason();
beforeAll(() => i18n.changeLanguage('zh-Hant'));
beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  mockPush.mockClear();
  mockStats = {
    Ken: [
      { season: year, batting: { ...emptyBatting(), g: 2, ab: 10, h: 3 }, pitching: null },
      { season: year - 1, batting: null, pitching: { ...emptyPitching(), g: 1, outs: 9, er: 1 } },
    ],
    Ann: [{ season: year, batting: { ...emptyBatting(), g: 5, ab: 10, h: 2 }, pitching: null }],
  };
  root = createRoot();
  await act(async () => root.render(<RecordsScreen />));
});
afterEach(() => act(async () => root.unmount()));

test('starts with this year\'s batting, best average first', () => {
  expect(order()).toEqual(['Ken', 'Ann']);
  expect(text()).toContain('.300');
});

test('sorts by the tapped column, and the other way when tapped again', async () => {
  await press('出賽');
  expect(order()).toEqual(['Ann', 'Ken']);
  await press('出賽');
  expect(order()).toEqual(['Ken', 'Ann']);
});

test('shows pitching, including earlier years under career', async () => {
  await press('投球成績');
  expect(order()).toEqual([]);
  expect(text()).toContain('還沒有成績紀錄。');
  await press('生涯');
  expect(order()).toEqual(['Ken']);
  expect(text()).toContain('3.00');
});

test('filters by team, with that team\'s jersey number', async () => {
  await press('U15');
  expect(order()).toEqual(['Ann']);
  expect(text()).toContain('#33');
});

test('opens the player', async () => {
  await press('#7 Ken');
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/player/[id]', params: { id: 'Ken' } });
});
