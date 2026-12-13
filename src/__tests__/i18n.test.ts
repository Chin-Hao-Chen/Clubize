import de from '@/i18n/locales/de.json';
import en from '@/i18n/locales/en.json';
import fr from '@/i18n/locales/fr.json';
import ja from '@/i18n/locales/ja.json';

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
  ['ja', ja],
])('%s translation', (_lang, tree) => {
  const other = keys(tree as Tree);
  it('has every English key', () => {
    expect([...base].filter((k) => !other.has(k))).toEqual([]);
  });
  it('has no extra keys', () => {
    expect([...other].filter((k) => !base.has(k))).toEqual([]);
  });
});
