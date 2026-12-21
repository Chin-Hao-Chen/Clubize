import type { IconName } from '@/components/ui';

// 首頁選單的球場資訊與官方連結：網址檢查、地圖網址、排序與圖示

export type LinkKind = 'facebook' | 'instagram' | 'youtube' | 'line' | 'website' | 'other';
export const LINK_KINDS: LinkKind[] = ['facebook', 'instagram', 'youtube', 'line', 'website', 'other'];

// 使用者打的網址：沒寫開頭就補 https://，http 升級成 https；其他開頭或不像網址的回傳 null（資料庫也會再擋一次）
export function normalizeUrl(input: string): string | null {
  let s = input.trim();
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(s);
  if (scheme) {
    const name = scheme[1].toLowerCase();
    if (name !== 'http' && name !== 'https') return null;
    s = 'https' + s.slice(name.length);
  } else {
    s = 'https://' + s;
  }
  if (!/^https:\/\/[^\s/]+\.[^\s]+$/.test(s) || s.length > 300) return null;
  return s;
}

export function mapUrl(v: { name: string; address: string | null }, os: 'ios' | 'android' | 'web' | string): string {
  const q = encodeURIComponent(v.address?.trim() || v.name);
  return os === 'ios' ? `https://maps.apple.com/?q=${q}` : `https://www.google.com/maps/search/?api=1&query=${q}`;
}

export function sortLinks<T extends { kind: LinkKind; position: number }>(links: T[]): T[] {
  return [...links].sort((a, b) => LINK_KINDS.indexOf(a.kind) - LINK_KINDS.indexOf(b.kind) || a.position - b.position);
}

const ICONS: Record<LinkKind, IconName> = {
  facebook: 'logo-facebook',
  instagram: 'logo-instagram',
  youtube: 'logo-youtube',
  line: 'chatbubble-ellipses',
  website: 'globe-outline',
  other: 'link-outline',
};
export const linkIcon = (kind: LinkKind): IconName => ICONS[kind];
