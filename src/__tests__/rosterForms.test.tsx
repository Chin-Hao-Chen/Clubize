// @ts-expect-error react-dom 在這個專案沒有型別宣告，只用來在測試裡把元件轉成字串
import { renderToStaticMarkup } from 'react-dom/server';

import { AddPlayerForm, ExistingPlayerForm, RosterEntryEditor } from '@/components/roster';
import type { Player } from '@/data/types';
import i18n from '@/i18n';

jest.mock('react-native', () => jest.requireActual('react-native-web'));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }), SafeAreaView: 'div' }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'en-US', languageCode: 'en' }] }));
jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));
jest.mock('@/theme/ThemeProvider', () => ({ useTheme: () => ({ colors: jest.requireActual('@/theme/palette').lightPalette }) }));
jest.mock('@/data/queries', () => ({ useClubAction: () => ({ isPending: false, mutateAsync: jest.fn() }) }));

beforeAll(async () => {
  await i18n.changeLanguage('zh-Hant');
});

const player: Player = {
  id: 'p1', teamId: null, teamIds: [], firstName: '小明', lastName: '王', jerseyNumber: null, position: null, bats: 'S', throws: 'L', userId: null,
};
const noop = () => {};
/** 依畫面順序列出找到的欄位名稱。 */
const fields = (html: string) => ['背號', '守備位置', '打擊', '投球'].map((f) => [f, html.indexOf(`>${f}<`)] as const).filter(([, i]) => i >= 0).sort((a, b) => a[1] - b[1]).map(([f]) => f);
/** 選取的選項是粗體（網頁版不輸出選取狀態）。 */
const picked = (html: string, label: string) => new RegExp(`font-weight:700[^>]*>${label}<`).test(html);

const forms = {
  'new player': <AddPlayerForm teamId="t1" onDone={noop} />,
  'player from the club': <ExistingPlayerForm teamId="t1" player={player} onDone={noop} />,
  'roster entry': <RosterEntryEditor teamId="t1" player={player} onDone={noop} />,
};

describe('roster forms', () => {
  it.each(Object.entries(forms))('ask for the same things in the same order (%s)', (_name, form) => {
    expect(fields(renderToStaticMarkup(form))).toEqual(['背號', '守備位置', '打擊', '投球']);
  });

  it('starts from what is already saved for the player', () => {
    for (const form of [forms['player from the club'], forms['roster entry']]) {
      const html = renderToStaticMarkup(form);
      expect(picked(html, '左右開弓')).toBe(true);
      expect(picked(html, '不填')).toBe(false);
    }
    expect(picked(renderToStaticMarkup(forms['new player']), '不填')).toBe(true);
  });

  it('leaves out number and positions when a new player has no team', () => {
    expect(fields(renderToStaticMarkup(<AddPlayerForm teamId={null} onDone={noop} />))).toEqual(['打擊', '投球']);
  });
});
