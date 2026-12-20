import { isRecoveryLink, parseAuthLink } from '@/lib/auth-link-parse';

const base = 'exp://192.168.1.157:8081/--/auth-callback';

test('從 # 後面取出 access_token 與 refresh_token', () => {
  expect(parseAuthLink(`${base}#access_token=AAA&expires_in=3600&refresh_token=RRR&type=magiclink`)).toEqual({
    kind: 'tokens',
    accessToken: 'AAA',
    refreshToken: 'RRR',
  });
});

test('從信件複製時被轉成 &amp; 的連結也能讀', () => {
  expect(parseAuthLink(`${base}#access_token=AAA&amp;expires_in=3600&amp;refresh_token=RRR`)).toEqual({
    kind: 'tokens',
    accessToken: 'AAA',
    refreshToken: 'RRR',
  });
});

test('?code= 格式', () => {
  expect(parseAuthLink(`clubize://auth-callback?code=CCC`)).toEqual({ kind: 'code', code: 'CCC' });
});

test('連結帶錯誤說明', () => {
  expect(parseAuthLink(`${base}#error=access_denied&error_description=Email+link+is+invalid`)).toEqual({
    kind: 'error',
    message: 'Email link is invalid',
  });
});

test('一般開啟 App 的網址不是登入連結', () => {
  expect(parseAuthLink('exp://192.168.1.157:8081')).toBeNull();
  expect(parseAuthLink('clubize://invite/ABC123')).toBeNull();
  expect(parseAuthLink(`${base}#access_token=AAA`)).toBeNull();
});

test('信裡原始的 verify 連結（含 token 與 type）', () => {
  const url =
    'https://abc.supabase.co/auth/v1/verify?token=7571c1&amp;type=magiclink&amp;redirect_to=clubize://';
  expect(parseAuthLink(url)).toEqual({ kind: 'tokenHash', tokenHash: '7571c1', type: 'magiclink' });
  expect(parseAuthLink('https://abc.supabase.co/auth/v1/verify?token=XYZ&type=signup')).toEqual({
    kind: 'tokenHash',
    tokenHash: 'XYZ',
    type: 'signup',
  });
});

test('前後有空白也能讀', () => {
  expect(parseAuthLink('  https://abc.supabase.co/auth/v1/verify?token=XYZ&type=magiclink \n')).toEqual({
    kind: 'tokenHash',
    tokenHash: 'XYZ',
    type: 'magiclink',
  });
});

test('不認得的 type 不當成登入連結', () => {
  expect(parseAuthLink('https://abc.supabase.co/auth/v1/verify?token=XYZ&type=invite')).toBeNull();
});

test('重設密碼的原始連結也能解析', () => {
  expect(parseAuthLink('https://x.supabase.co/auth/v1/verify?token=HHH&type=recovery&redirect_to=exp://a')).toEqual({
    kind: 'tokenHash',
    tokenHash: 'HHH',
    type: 'recovery',
  });
});

test('isRecoveryLink 認出重設密碼連結', () => {
  expect(isRecoveryLink(`${base}#access_token=AAA&refresh_token=RRR&type=recovery`)).toBe(true);
  expect(isRecoveryLink('https://x.supabase.co/auth/v1/verify?token=HHH&amp;type=recovery')).toBe(true);
  expect(isRecoveryLink(`${base}#access_token=AAA&refresh_token=RRR&type=signup`)).toBe(false);
  expect(isRecoveryLink('hello')).toBe(false);
});
