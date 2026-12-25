// @ts-expect-error react-dom 在這個專案沒有型別宣告，只用來在測試裡把元件轉成字串
import { renderToStaticMarkup } from 'react-dom/server';

import { TeamHeader } from '@/components/team-header';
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
  useTeamStaff: () => ({ data: mockState.heads.map((userId) => ({ userId, name: userId })) }),
  useClubAction: () => ({ mutateAsync: jest.fn(), isPending: false }),
}));

const team = { id: 't1', clubId: 'c1', name: 'Mariners', shortName: null as string | null, color: null, archived: false, playerCount: 3 };
const render = (role: Role, heads: string[], shortName: string | null = null) => {
  Object.assign(mockState, { role, heads });
  return renderToStaticMarkup(<TeamHeader team={{ ...team, shortName }} />);
};

describe('TeamHeader', () => {
  beforeAll(() => i18n.changeLanguage('en'));

  it('shows the abbreviation, or the first letter when there is none', () => {
    expect(render('member', [], 'NLA')).toContain('>NLA<');
    expect(render('member', [])).toContain('>M<');
  });

  it.each<[string, Role, string[], boolean]>([
    ['an admin', 'admin', [], true],
    ['the head coach', 'staff', ['u1'], true],
    ['a coach of another team', 'staff', ['u2'], false],
    ['a member', 'member', [], false],
  ])('offers editing to %s: %s %s → %s', (_who, role, heads, shown) => {
    expect(render(role, heads).includes('Edit abbreviation')).toBe(shown);
  });

  it.each(['en', 'fr', 'de', 'zh-Hant'])('has every string in %s', (lng) => {
    const strings = i18n.getResourceBundle(lng, 'translation');
    expect(strings.team).toMatchObject({ shortName: expect.any(String), editShortName: expect.any(String), shortNameHint: expect.any(String), shortNameTooLong: expect.any(String) });
    expect(strings.common.cancel).toEqual(expect.any(String));
    expect(strings.roster.save).toEqual(expect.any(String));
  });
});
