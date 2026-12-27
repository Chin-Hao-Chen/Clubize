import { act } from 'react';
import { createRoot, type Root, type TestInstance } from 'test-renderer';

import PlayersScreen from '@/app/players';
import type { Player } from '@/data/types';
import i18n from '@/i18n';

const p = (id: string, jerseyNumber: string, teamIds: string[]): Player => ({
  id, teamId: teamIds[0], teamIds, firstName: id, lastName: '', jerseyNumber, position: 'P', bats: null, throws: null, userId: null,
});
let mockHasRepo = true;
jest.mock('expo-router', () => ({ router: { push: jest.fn() }, Stack: { Screen: () => null } }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'en-US', languageCode: 'en' }] }));
jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));
jest.mock('@/theme/ThemeProvider', () => ({ useTheme: () => ({ colors: jest.requireActual('@/theme/palette').lightPalette }) }));
jest.mock('@/data/DataProvider', () => ({ RequireRepo: ({ children, fallback }: { children: unknown; fallback: unknown }) => (mockHasRepo ? children : fallback) }));
const mockQuery = (data: unknown) => ({ data, isLoading: false, error: null, refetch: jest.fn() });
jest.mock('@/data/queries', () => ({
  useNotifications: () => mockQuery([]),
  useTeams: () => mockQuery([{ id: 't1', name: 'U12', archived: false }, { id: 't2', name: 'U15', archived: false }]),
  useClubPlayers: () => mockQuery([p('Ken', '7', ['t1', 't2']), p('Ann', '3', ['t1'])]),
  // Ken 在 U15 穿 70 號
  usePlayers: (teamId: string | null) => (teamId === 't2' ? mockQuery([p('Ken', '70', ['t2'])]) : mockQuery(undefined)),
}));

const textOf = (e: TestInstance): string => e.children.map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
let root: Root;
const show = async () => {
  root = createRoot();
  await act(async () => root.render(<PlayersScreen />));
};
const text = () => textOf(root.container);
const press = (label: string) => act(async () => root.container.queryAll((e) => !!e.props.onClick && textOf(e) === label)[0].props.onClick({ stopPropagation() {} }));

beforeAll(() => i18n.changeLanguage('zh-Hant'));
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  mockHasRepo = true;
});
afterEach(() => act(async () => root.unmount()));

test('lists every player once with their teams', async () => {
  await show();
  expect(text().match(/Ken/g)).toHaveLength(1);
  expect(text()).toContain('U12、U15');
  expect(text().indexOf('Ann')).toBeLessThan(text().indexOf('Ken'));
});

test('shows the jersey number of the chosen team', async () => {
  await show();
  await press('U15');
  expect(text()).toContain('70');
  expect(text()).not.toContain('Ann');
});

test('waits for the club when opened cold', async () => {
  mockHasRepo = false;
  await show();
  expect(text()).not.toContain('Ken');
});
