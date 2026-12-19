import { dictionaries, type Lang } from '@/i18n/strings';

// 依「a.b.c」路徑取出文字，並代入 {n} 這類參數；找不到時退回英文，再找不到就回傳 key 本身
export function lookup(lang: Lang, key: string, params?: Record<string, string | number>): string {
  const find = (l: Lang) => key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], dictionaries[l]);
  const raw = find(lang) ?? find('en');
  const text = typeof raw === 'string' ? raw : key;
  return params ? text.replace(/\{(\w+)\}/g, (_, k) => String(params[k] ?? `{${k}}`)) : text;
}
