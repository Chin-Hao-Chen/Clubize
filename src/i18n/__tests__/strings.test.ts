import { lookup } from '@/i18n/lookup';
import { pickLanguage } from '@/i18n/pick-language';
import { de, en, fr, zhHant } from '@/i18n/strings';

function flat(o: object, prefix = ''): Record<string, string> {
  return Object.entries(o).reduce<Record<string, string>>((acc, [k, v]) => {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') acc[key] = v;
    else Object.assign(acc, flat(v, key));
    return acc;
  }, {});
}

test('zh-Hant 的 key 與 en 相同且沒有空字串', () => {
  expect(Object.keys(flat(zhHant)).sort()).toEqual(Object.keys(flat(en)).sort());
  for (const v of Object.values(flat(zhHant))) expect(v.trim()).not.toBe('');
});

test('依裝置語言挑介面語言', () => {
  expect(pickLanguage(['zh-Hant-TW'])).toBe('zh-Hant');
  expect(pickLanguage(['zh-Hans-CN'])).toBe('zh-Hant');
  expect(pickLanguage(['de-CH'])).toBe('de');
  expect(pickLanguage(['fr-CH'])).toBe('fr');
  expect(pickLanguage(['ja-JP'])).toBe('en');
  expect(pickLanguage(['ja-JP', 'fr-CH'])).toBe('fr');
  expect(pickLanguage([])).toBe('en');
});

test('en、fr、de 的 key 完全相同且沒有空字串', () => {
  const keys = Object.keys(flat(en)).sort();
  expect(Object.keys(flat(fr)).sort()).toEqual(keys);
  expect(Object.keys(flat(de)).sort()).toEqual(keys);
  for (const d of [en, fr, de]) for (const v of Object.values(flat(d))) expect(v.trim()).not.toBe('');
});

test('找不到的 key 回傳 key 本身', () => {
  expect(lookup('de', 'common.missingKey')).toBe('common.missingKey');
});

test('參數代入', () => {
  expect(lookup('fr', 'signIn.resendIn', { n: 30 })).toBe('Renvoyer dans 30 s');
});

// 分檔的文字合併進主字典時，不能被主字典裡同名的區塊蓋掉（例如「links」）
test('分檔文字合併後都還在，沒有被同名區塊蓋掉', () => {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const parts: Record<string, [object, object][]> = {
    en: [],
    fr: [],
    de: [],
    zhHant: [],
  };
  const mods = [require('@/i18n/scoring-strings'), require('@/i18n/calendar-strings'), require('@/i18n/notification-strings'), require('@/i18n/club-info-strings')];
  const dict = { en, fr, de, zhHant } as Record<string, object>;
  for (const m of mods)
    for (const [name, value] of Object.entries(m as Record<string, object>)) {
      const lang = Object.keys(parts).find((l) => name.toLowerCase().endsWith(l.toLowerCase()));
      if (lang) parts[lang].push([value, dict[lang]]);
    }
  for (const lang of Object.keys(parts)) {
    expect(parts[lang].length).toBe(4);
    for (const [part, full] of parts[lang]) {
      const f = flat(full);
      for (const [k, v] of Object.entries(flat(part))) expect([lang, k, f[k]]).toEqual([lang, k, v]);
    }
  }
});
