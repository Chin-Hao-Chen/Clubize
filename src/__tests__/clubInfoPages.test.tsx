import { act, type ReactElement } from 'react';
import { createRoot, type Root, type TestInstance } from 'test-renderer';

import LinkEditScreen from '@/app/link-edit';
import LinksScreen from '@/app/links';
import VenueEditScreen from '@/app/venue-edit';
import VenuesScreen from '@/app/venues';
import i18n from '@/i18n';

let mockRole = 'member';
let mockParams: { id?: string } = {};
const mockRouter = { push: jest.fn(), back: jest.fn() };
const mockSave = { venue: jest.fn(async () => {}), link: jest.fn(async () => {}) };
jest.mock('expo-router', () => ({
  get router() { return mockRouter; },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (f: () => void) => jest.requireActual('react').useEffect(f, [f]),
}));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'en-US', languageCode: 'en' }] }));
jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));
jest.mock('@/theme/ThemeProvider', () => ({ useTheme: () => ({ colors: jest.requireActual('@/theme/palette').lightPalette }) }));
jest.mock('@/lib/clubs', () => ({ useClubs: () => ({ current: { id: 'c1', name: 'Club', logoUrl: null, role: mockRole } }) }));
jest.mock('@/data/DataProvider', () => ({ RequireRepo: ({ children }: { children: ReactElement }) => children }));
jest.mock('@/data/queries', () => ({ useClubAction: (f: (r: unknown, v: unknown) => unknown) => ({ isPending: false, mutateAsync: async (v: unknown) => f({}, v) }) }));
jest.mock('@/lib/club-info-data', () => ({
  loadVenues: async () => [{ id: 'v1', name: '河濱球場', address: '河濱路 1 號', notes: '從東門進' }],
  loadVenue: async () => ({ id: 'v1', name: '河濱球場', address: '河濱路 1 號', notes: '從東門進' }),
  loadLinks: async () => [
    { id: 'l1', kind: 'facebook', label: null, url: 'https://facebook.com/club', position: 1 },
    { id: 'l2', kind: 'other', label: '相簿', url: 'https://photos.example.com', position: 2 },
  ],
  loadLink: async () => ({ id: 'l1', kind: 'facebook', label: null, url: 'https://facebook.com/club', position: 1 }),
  saveVenue: (...a: unknown[]) => (mockSave.venue as jest.Mock)(...a),
  saveLink: (...a: unknown[]) => (mockSave.link as jest.Mock)(...a),
  deleteVenue: jest.fn(),
  deleteLink: jest.fn(),
}));

const textOf = (e: TestInstance): string => e.children.map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
let root: Root;
const text = () => textOf(root.container);
const all = (match: (e: TestInstance) => boolean) => root.container.queryAll(match);
const show = async (el: ReactElement) => {
  root = createRoot();
  await act(async () => root.render(el));
};
const press = (label: string) => act(async () => all((e) => !!e.props.onClick && textOf(e) === label)[0].props.onClick({ stopPropagation() {} }));
const type = (label: string, v: string) => act(async () => all((e) => e.type === 'TextInput' && e.props.accessibilityLabel === label)[0].props.onChangeText(v));

beforeAll(() => i18n.changeLanguage('zh-Hant'));
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
  mockRole = 'member';
  mockParams = {};
});
afterEach(() => act(async () => root.unmount()));

describe('fields page', () => {
  it('shows members the address and notes, but nothing to edit', async () => {
    await show(<VenuesScreen />);
    for (const s of ['河濱球場', '河濱路 1 號', '從東門進', '用地圖開啟']) expect(text()).toContain(s);
    expect(text()).not.toContain('新增球場');
    expect(text()).not.toContain('編輯球場');
  });

  it.each([['admin', true], ['staff', false]])('%s can edit: %s', async (role, canEdit) => {
    mockRole = role;
    await show(<VenuesScreen />);
    expect(text().includes('編輯球場')).toBe(canEdit);
  });

  it('saves an edited field with its id', async () => {
    mockRole = 'admin';
    mockParams = { id: 'v1' };
    await show(<VenueEditScreen />);
    await type('名稱', '新河濱球場');
    await press('儲存');
    expect(mockSave.venue).toHaveBeenCalledWith('c1', { id: 'v1', name: '新河濱球場', address: '河濱路 1 號', notes: '從東門進' });
    expect(mockRouter.back).toHaveBeenCalled();
  });
});

describe('official accounts page', () => {
  it('shows members the accounts, but nothing to edit', async () => {
    await show(<LinksScreen />);
    expect(text()).toContain('Facebook');
    expect(text()).toContain('相簿');
    expect(text()).not.toContain('新增連結');
    expect(text()).not.toContain('編輯連結');
  });

  it('lets an admin edit', async () => {
    mockRole = 'admin';
    await show(<LinksScreen />);
    expect(text()).toContain('新增連結');
    expect(text()).toContain('編輯連結');
  });

  it('adds https:// for the admin, and refuses something that is not a link', async () => {
    mockRole = 'admin';
    await show(<LinkEditScreen />);
    await type('連結', 'not a link');
    await press('儲存');
    expect(text()).toContain('請輸入正確的連結');
    expect(mockSave.link).not.toHaveBeenCalled();
    await type('連結', 'facebook.com/club');
    await press('儲存');
    expect(mockSave.link).toHaveBeenCalledWith('c1', { id: undefined, kind: 'facebook', label: '', url: 'https://facebook.com/club' });
  });

  it.each([[<VenueEditScreen key="v" />], [<LinkEditScreen key="l" />]])('shows no form to someone who is not an admin', async (el) => {
    await show(el);
    expect(all((e) => e.type === 'TextInput')).toHaveLength(0);
  });
});
