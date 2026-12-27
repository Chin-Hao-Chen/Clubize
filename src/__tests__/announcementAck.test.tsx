// @ts-expect-error react-dom 在這個專案沒有型別宣告，只用來在測試裡把元件轉成字串
import { renderToStaticMarkup } from 'react-dom/server';

import { AckCard, PendingAcksCard, ReadReportCard } from '@/components/announcement-ack';
import { ClubIntro } from '@/components/club-about';
import { SwitchRow } from '@/components/form';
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
  await i18n.changeLanguage('zh-Hant');
});

const read = (postId: string, title: string, readAt: string | null) => ({ postId, title, readAt });
const noop = () => {};

describe('confirming an announcement', () => {
  it('asks a recipient to confirm, then says it is confirmed', () => {
    expect(renderToStaticMarkup(<AckCard mine={read('a', '停練', null)} onConfirm={noop} busy={false} />)).toContain('我已讀');
    const done = renderToStaticMarkup(<AckCard mine={read('a', '停練', '2026-12-26T10:00:00Z')} onConfirm={noop} busy={false} />);
    expect(done).toContain('已確認閱讀');
    expect(done).not.toContain('我已讀');
  });

  it('shows nothing to someone who does not have to confirm', () => {
    expect(renderToStaticMarkup(<AckCard mine={undefined} onConfirm={noop} busy={false} />)).toBe('');
  });

  it('lists only unconfirmed announcements on the home page', () => {
    const html = renderToStaticMarkup(<PendingAcksCard reads={[read('a', '停練', null), read('b', '新球衣', '2026-12-26T10:00:00Z')]} />);
    expect(html).toContain('停練');
    expect(html).not.toContain('新球衣');
    expect(renderToStaticMarkup(<PendingAcksCard reads={[read('b', '新球衣', '2026-12-26T10:00:00Z')]} />)).toBe('');
  });
});

describe('read report', () => {
  const readers = [{ userId: '1', name: '陳爸', readAt: '2026-12-26T10:00:00Z' }, { userId: '2', name: '林媽', readAt: null }, { userId: '3', name: '', readAt: null }];
  it('counts readers and keeps the names closed until opened', () => {
    const html = renderToStaticMarkup(<ReadReportCard readers={readers} />);
    expect(html).toContain('已讀 1／3');
    expect(html).not.toContain('陳爸');
  });
  it('opens to who has and has not read', () => {
    const html = renderToStaticMarkup(<ReadReportCard readers={readers} initiallyOpen />);
    expect(html.indexOf('還沒讀（2）')).toBeLessThan(html.indexOf('林媽'));
    expect(html.indexOf('林媽')).toBeLessThan(html.indexOf('已讀（1）'));
    expect(html.indexOf('已讀（1）')).toBeLessThan(html.indexOf('陳爸'));
  });
});

describe('club description', () => {
  const club = (description: string | null) => renderToStaticMarkup(<ClubIntro club={{ name: 'Mariners', logoUrl: null, description }} />);
  it('shows the heading and the text', () => {
    const html = club('洛桑的棒球俱樂部\n歡迎新手');
    expect(html).toContain('俱樂部簡介');
    expect(html).toContain('歡迎新手');
  });
  it('shows only the club name when there is no description', () => {
    for (const html of [club(null), club('  ')]) {
      expect(html).toContain('Mariners');
      expect(html).not.toContain('俱樂部簡介');
    }
  });
});

describe('switch', () => {
  it('uses the on colour when it is on', () => {
    const on = jest.requireActual('@/theme/palette').lightPalette.switchOn;
    const rgb = [1, 3, 5].map((i) => parseInt(on.slice(i, i + 2), 16)).join(',');
    expect(renderToStaticMarkup(<SwitchRow label="x" value onChange={noop} />)).toContain(`rgba(${rgb},`);
    expect(renderToStaticMarkup(<SwitchRow label="x" value={false} onChange={noop} />)).not.toContain(`rgba(${rgb},`);
  });
});
