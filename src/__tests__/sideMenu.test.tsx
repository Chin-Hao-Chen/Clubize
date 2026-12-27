import { act } from 'react';
import { createRoot, type Root, type TestInstance } from 'test-renderer';

import { SideMenuButton } from '@/components/side-menu';
import i18n from '@/i18n';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (x: unknown) => mockPush(x) } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'en-US', languageCode: 'en' }] }));
jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));
jest.mock('@/theme/ThemeProvider', () => ({ useTheme: () => ({ colors: jest.requireActual('@/theme/palette').lightPalette }) }));
jest.mock('@/lib/clubs', () => ({ useClubs: () => ({ current: { id: 'c1', name: '示範俱樂部', logoUrl: null, role: 'member' } }) }));

const textOf = (e: TestInstance): string => e.children.map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
let root: Root;
const all = (match: (e: TestInstance) => boolean) => root.container.queryAll(match);
const pressLabel = (label: string) => act(async () => all((e) => !!e.props.onClick && e.props.accessibilityLabel === label)[0].props.onClick({ stopPropagation() {} }));
const items = () => all((e) => !!e.props.onClick && e.props.accessibilityRole === 'button' && !e.props.accessibilityLabel);

beforeAll(() => i18n.changeLanguage('zh-Hant'));
beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  jest.useFakeTimers();
  mockPush.mockClear();
  root = createRoot();
  await act(async () => root.render(<SideMenuButton />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  jest.useRealTimers();
});

describe('side menu', () => {
  it('is closed until the button is pressed, then lists the club pages in order', async () => {
    expect(items()).toHaveLength(0);
    await pressLabel('開啟選單');
    expect(textOf(root.container)).toContain('示範俱樂部');
    expect(items().map(textOf)).toEqual(['球隊', '球員', '球場資訊', '官方帳號']);
  });

  it.each([['球隊', '/teams'], ['球員', '/players'], ['球場資訊', '/venues'], ['官方帳號', '/links']])('%s opens %s and closes the menu', async (label, href) => {
    await pressLabel('開啟選單');
    const item = items().find((e) => textOf(e) === label)!;
    await act(async () => item.props.onClick({ stopPropagation() {} }));
    expect(mockPush).toHaveBeenCalledWith(href);
    expect(items()).toHaveLength(0);
  });

  it('closes without going anywhere', async () => {
    await pressLabel('開啟選單');
    await pressLabel('關閉選單');
    expect(items()).toHaveLength(0);
    expect(mockPush).not.toHaveBeenCalled();
  });
});
