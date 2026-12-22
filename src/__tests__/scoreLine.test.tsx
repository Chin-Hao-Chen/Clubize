// @ts-expect-error react-dom 在這個專案沒有型別宣告，只用來在測試裡把元件轉成字串
import { renderToStaticMarkup } from 'react-dom/server';

import { ScoreLine } from '@/components/scoring/board';

jest.mock('react-native', () => jest.requireActual('react-native-web'));
jest.mock('@/hooks/use-color-scheme', () => ({ useColorScheme: () => 'light' }));
jest.mock('@/i18n/v2', () => ({
  useI18n: () => ({ t: (k: string) => jest.requireActual('@/i18n/lookup').lookup('zh-Hant', k) }),
}));

const html = () => renderToStaticMarkup(<ScoreLine score={[13, 25]} />) as string;

test('客隊比分在左、主隊在右', () => {
  expect(html().replace(/<[^>]+>/g, '|').replace(/\|+/g, '|')).toBe('|客隊|13|:|25|主隊|');
});

// iOS 整段文字用第一個字的行高：小字的「客隊」和大字的比分放在同一段，比分上半部就會被切掉
test('比分不和小字放在同一段文字裡', () => {
  expect(html()).not.toContain('<span');
});

test('旁白一次念完', () => {
  expect(html()).toContain('aria-label="客隊 13 : 25 主隊"');
});
