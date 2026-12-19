import { lookup } from '@/i18n/lookup';
import { de, en, fr } from '@/i18n/strings';

function flat(o: object, prefix = ''): Record<string, string> {
  return Object.entries(o).reduce<Record<string, string>>((acc, [k, v]) => {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') acc[key] = v;
    else Object.assign(acc, flat(v, key));
    return acc;
  }, {});
}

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
