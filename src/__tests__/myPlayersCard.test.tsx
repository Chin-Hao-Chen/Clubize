// @ts-expect-error react-dom 在這個專案沒有型別宣告，只用來在測試裡把元件轉成字串
import { renderToStaticMarkup } from 'react-dom/server';

import { MyPlayersCard } from '@/components/my-players-card';
import { DataProvider } from '@/data/DataProvider';
import { FakeRepository } from '@/data/fakeRepository';
import type { ChildRequest, MyContext, Player, TeamJoin } from '@/data/types';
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
const request = (over: Partial<ChildRequest>): ChildRequest => ({
  id: 'r1', teamId: 't1', playerId: null, firstName: '阿德', lastName: '', relation: 'guardian', status: 'pending', requestedBy: 'u1', requesterName: 'Pat', createdAt: '', ...over,
});

const club = { id: 'c1', name: 'Club', logoUrl: null, role: 'member' as const };
const render = (ctx: MyContext | undefined, requests: ChildRequest[] | undefined, joins: TeamJoin[] = []) =>
  renderToStaticMarkup(
    <DataProvider repo={new FakeRepository({ club, me: ctx ?? me(), teams: [], players: [], events: [], attendance: [], posts: [], venues: [], notifications: [] })}>
      <MyPlayersCard me={ctx} requests={requests} joins={joins} teamName={() => 'U12'} onUnlink={() => {}} onCancel={() => {}} />
    </DataProvider>,
  );
const count = (html: string, text: string) => html.split(`>${text}<`).length - 1;

describe('my players card', () => {
  it('offers both "myself" and "add a child" directly', () => {
    const html = render(me(), []);
    expect(count(html, '球員本人')).toBe(1);
    expect(count(html, '新增小孩')).toBe(1);
  });

  it('labels me and my child', () => {
    const html = render(me({ ownPlayers: [player('a', '阿明')], children: [player('b', '小華')] }), []);
    expect(count(html, '本人')).toBe(1);
    expect(count(html, '小孩')).toBe(1);
  });

  it('says where to join a team when my player has none, and which team is waiting', () => {
    const teamless = { ...player('a', '阿明'), teamId: null, teamIds: [] };
    expect(render(me({ ownPlayers: [teamless] }), [])).toContain('還沒有球隊，參加季賽請到球隊頁申請加入');
    const join = (over: Partial<TeamJoin>): TeamJoin => ({ id: 'j1', teamId: 't1', playerId: 'a', status: 'pending', requestedBy: 'u1', requesterName: '', createdAt: '', ...over });
    const html = render(me({ ownPlayers: [teamless] }), [], [join({})]);
    expect(html).toContain('等待加入：U12');
    expect(html).not.toContain('還沒有球隊');
    expect(render(me({ ownPlayers: [teamless] }), [], [join({ status: 'declined' })])).toContain('還沒有球隊');
  });

  it('explains what to do before the season to someone without players, but not to coaches or once a player exists', () => {
    const hint = '想參加季賽活動，請先建立或連結球員，再到球隊頁申請加入球隊。';
    expect(render(me(), [])).toContain(hint);
    expect(render(me({ role: 'staff' }), [])).not.toContain(hint);
    expect(render(me({ ownPlayers: [player('a', '阿明')] }), [])).not.toContain(hint);
    expect(render(undefined, undefined)).not.toContain(hint);
  });

  it('hides "myself" once I am linked, but still lets me add a child', () => {
    const html = render(me({ ownPlayers: [player('a', '阿明')] }), []);
    expect(count(html, '球員本人')).toBe(0);
    expect(count(html, '新增小孩')).toBe(1);
  });

  it('hides "myself" while my request is waiting and shows what it is for', () => {
    const html = render(me(), [request({ relation: 'self' })]);
    expect(count(html, '球員本人')).toBe(0);
    expect(count(html, '本人')).toBe(1);
    expect(html).toContain('等待教練核准');
  });

  it('lists a player once, as me, when I am both the player and a guardian', () => {
    const p = player('a', '阿明');
    const html = render(me({ ownPlayers: [p], children: [p] }), []);
    expect(count(html, '阿明')).toBe(1);
    expect(count(html, '本人')).toBe(1);
    expect(count(html, '小孩')).toBe(0);
  });

  it("does not list other people's or finished requests", () => {
    const html = render(me(), [request({ requestedBy: 'u2' }), request({ id: 'r2', status: 'declined' })]);
    expect(html).not.toContain('阿德');
  });
});
