import { LINK_KINDS, linkIcon, mapUrl, normalizeUrl, sortLinks } from '@/lib/club-info';

test('網址：補上 https、升級 http、擋掉不安全或不完整的', () => {
  expect(normalizeUrl('facebook.com/x')).toBe('https://facebook.com/x');
  expect(normalizeUrl('http://a.tw')).toBe('https://a.tw');
  expect(normalizeUrl('  https://a.tw/ ')).toBe('https://a.tw/');
  expect(normalizeUrl('HTTPS://A.tw')).toBe('https://A.tw');
  expect(normalizeUrl('javascript:alert(1)')).toBeNull();
  expect(normalizeUrl('ftp://a.tw')).toBeNull();
  expect(normalizeUrl('abc')).toBeNull();
  expect(normalizeUrl('')).toBeNull();
  expect(normalizeUrl('https://a b.tw')).toBeNull();
  expect(normalizeUrl('https://a.tw/' + 'a'.repeat(300))).toBeNull();
});

test('地圖網址：有地址用地址，iPhone 用 Apple 地圖', () => {
  const v = { name: '天母棒球場', address: '台北市士林區忠誠路二段77號' };
  expect(mapUrl(v, 'ios')).toBe('https://maps.apple.com/?q=' + encodeURIComponent(v.address));
  expect(mapUrl(v, 'android')).toBe('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(v.address));
  expect(mapUrl({ name: '新生 A 場', address: null }, 'web')).toBe('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('新生 A 場'));
  expect(mapUrl({ name: '新生', address: '  ' }, 'ios')).toBe('https://maps.apple.com/?q=' + encodeURIComponent('新生'));
});

test('連結排序：依固定類型順序，同類依 position', () => {
  const links = [
    { kind: 'other' as const, position: 0 },
    { kind: 'instagram' as const, position: 0 },
    { kind: 'facebook' as const, position: 2 },
    { kind: 'facebook' as const, position: 1 },
  ];
  expect(sortLinks(links).map((l) => `${l.kind}${l.position}`)).toEqual(['facebook1', 'facebook2', 'instagram0', 'other0']);
  expect(LINK_KINDS).toEqual(['facebook', 'instagram', 'youtube', 'line', 'website', 'other']);
  expect(linkIcon('facebook')).toBe('logo-facebook');
});
