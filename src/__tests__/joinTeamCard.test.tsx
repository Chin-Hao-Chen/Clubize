// @ts-expect-error react-dom 在這個專案沒有型別宣告，只用來在測試裡把元件轉成字串
import { renderToStaticMarkup } from 'react-dom/server';

import { JoinTeamCard } from '@/components/join-team-card';
import type { MyContext, Player, TeamJoin } from '@/data/types';
import i18n from '@/i18n';

jest.mock('react-native', () => jest.requireActual('react-native-web'));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }), SafeAreaView: 'div' }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'en-US', languageCode: 'en' }] }));
jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('expo-image-manipulator', () => ({}));
jest.mock('expo-image-picker', () => ({}));
jest.mock('@/lib/auth', () => ({ useAuth: () => ({ session: null }) }));
jest.mock('@/lib/clubs', () => ({ useClubs: () => ({ current: null }) }));
jest.mock('@/theme/ThemeProvider', () => ({ useTheme: () => ({ colors: jest.requireActual('@/theme/palette').lightPalette }) }));

beforeAll(async () => {
  jest.useFakeTimers();
  await i18n.changeLanguage('zh-Hant');
});
afterAll(() => jest.useRealTimers());

const player = (id: string, firstName: string): Player => ({
  id, teamId: 't1', teamIds: ['t1'], firstName, lastName: '', jerseyNumber: null, position: null, bats: null, throws: null, userId: null,
});
const me = (over: Partial<MyContext> = {}): MyContext => ({ userId: 'u1', displayName: 'Pat', role: 'member', children: [], ownPlayers: [], ...over });
const join = (over: Partial<TeamJoin> = {}): TeamJoin => ({ id: 'j1', teamId: 't9', playerId: 'a', status: 'pending', requestedBy: 'u1', requesterName: '', createdAt: '', ...over });
const render = (ctx: MyContext, joins: TeamJoin[] = []) =>
  renderToStaticMarkup(<JoinTeamCard teamId="t9" me={ctx} joins={joins} onRequest={() => {}} onCancel={() => {}} />);

describe('join team card', () => {
  it('lets me ask for each of my players who is not on this team', () => {
    const html = render(me({ ownPlayers: [player('a', '阿明')], children: [player('b', '小華'), { ...player('c', '小美'), teamIds: ['t9'] }] }));
    expect(html).toContain('申請讓阿明加入');
    expect(html).toContain('申請讓小華加入');
    expect(html).not.toContain('小美');
  });

  it('shows a waiting request with a way to cancel instead of asking again', () => {
    const html = render(me({ ownPlayers: [player('a', '阿明')] }), [join()]);
    expect(html).toContain('等待教練核准');
    expect(html).toContain('取消申請');
    expect(html).not.toContain('申請讓阿明加入');
  });

  it('ignores requests for other teams and finished ones', () => {
    const html = render(me({ ownPlayers: [player('a', '阿明')] }), [join({ teamId: 't8' }), join({ status: 'declined' })]);
    expect(html).toContain('申請讓阿明加入');
  });

  it('shows nothing to an account without players: linking only happens in Me', () => {
    expect(render(me())).toBe('');
  });

  it('shows nothing to a coach without players, or when all my players are already on the team', () => {
    expect(render(me({ role: 'staff' }))).toBe('');
    expect(render(me({ children: [{ ...player('c', '小美'), teamIds: ['t9'] }] }))).toBe('');
  });
});
