import de from '@/i18n/locales/de.json';
import en from '@/i18n/locales/en.json';
import fr from '@/i18n/locales/fr.json';
import zhHant from '@/i18n/locales/zh-Hant.json';

type Tree = { [k: string]: string | Tree };

/** Flattens keys and drops i18next plural suffixes, which differ per language. */
function keys(tree: Tree, prefix = ''): Set<string> {
  const out = new Set<string>();
  for (const [k, v] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') out.add(path.replace(/_(zero|one|two|few|many|other)$/, ''));
    else keys(v, path).forEach((x) => out.add(x));
  }
  return out;
}

const base = keys(en as Tree);

describe.each([
  ['fr', fr],
  ['de', de],
  ['zh-Hant', zhHant],
])('%s translation', (_lang, tree) => {
  const other = keys(tree as Tree);
  it('has every English key', () => {
    expect([...base].filter((k) => !other.has(k))).toEqual([]);
  });
  it('has no extra keys', () => {
    expect([...other].filter((k) => !base.has(k))).toEqual([]);
  });
});

jest.mock('expo-localization', () => ({ getLocales: jest.fn(() => [{ languageTag: 'en-US', languageCode: 'en' }]) }));
jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));

describe('device language', () => {
  const localization = jest.requireMock('expo-localization') as { getLocales: jest.Mock };
  const { deviceLanguage } = jest.requireActual('@/i18n') as typeof import('@/i18n');

  it('picks zh-Hant for zh-Hans-CN', () => {
    localization.getLocales.mockReturnValueOnce([{ languageTag: 'zh-Hans-CN', languageCode: 'zh' }]);
    expect(deviceLanguage()).toBe('zh-Hant');
  });

  it('picks en for ja-JP', () => {
    localization.getLocales.mockReturnValueOnce([{ languageTag: 'ja-JP', languageCode: 'ja' }]);
    expect(deviceLanguage()).toBe('en');
  });

  it('restores saved language', async () => {
    const storage = jest.requireMock('@react-native-async-storage/async-storage') as { getItem: jest.Mock };
    storage.getItem.mockResolvedValueOnce('fr');
    const { restoreLanguage, default: i18n } = jest.requireActual('@/i18n') as typeof import('@/i18n');
    await restoreLanguage();
    expect(i18n.language).toBe('fr');
  });

  it('names the four languages', () => {
    const { LANGUAGE_NAMES } = jest.requireActual('@/i18n') as typeof import('@/i18n');
    expect(LANGUAGE_NAMES).toEqual({ 'zh-Hant': '繁體中文', en: 'English', fr: 'Français', de: 'Deutsch' });
  });
});
