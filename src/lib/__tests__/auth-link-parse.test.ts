import { parseAuthLink } from '@/lib/auth-link-parse';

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
