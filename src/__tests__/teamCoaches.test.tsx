// @ts-expect-error react-dom 在這個專案沒有型別宣告，只用來在測試裡把元件轉成字串
import { renderToStaticMarkup } from 'react-dom/server';

import { TeamCoaches } from '@/components/roster';
import i18n from '@/i18n';
import type { Role } from '@/lib/roles';

const mockState: { role: Role; heads: string[] } = { role: 'member', heads: [] };

jest.mock('react-native', () => jest.requireActual('react-native-web'));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }), SafeAreaView: 'div' }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'en-US', languageCode: 'en' }] }));
jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));
jest.mock('@/theme/ThemeProvider', () => ({ useTheme: () => ({ colors: jest.requireActual('@/theme/palette').lightPalette }) }));
jest.mock('@/data/queries', () => ({
  useMe: () => ({ data: { userId: 'u1', role: mockState.role } }),
  useTeamStaff: () => ({ data: mockState.heads.map((userId) => ({ userId, name: 'Kim' })) }),
  useMembers: (enabled: boolean) => ({ data: enabled ? [{ userId: 'u1', name: 'Kim', role: 'staff', title: 'Pitching', playerIds: [], childIds: [] }] : undefined }),
  useClubAction: () => ({ mutateAsync: jest.fn(), isPending: false }),
}));

const render = (role: Role) => {
  Object.assign(mockState, { role, heads: ['u1'] });
  return renderToStaticMarkup(<TeamCoaches teamId="t1" role={role} />);
};

describe('TeamCoaches', () => {
  beforeAll(() => i18n.changeLanguage('en'));

  it.each<[Role, boolean]>([['admin', true], ['staff', false], ['member', false]])('offers assigning coaches to %s: %s', (role, shown) => {
    expect(render(role).includes('Assign coaches')).toBe(shown);
  });

  it('still shows coaches with their job title to staff', () => expect(render('staff')).toContain('Kim（Pitching）'));
});
