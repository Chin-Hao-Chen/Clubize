export type AuthLink =
  | { kind: 'tokens'; accessToken: string; refreshToken: string }
  | { kind: 'code'; code: string }
  | { kind: 'error'; message: string };

// 從登入連結取出登入資訊。支援 #access_token=… 與 ?code=… 兩種格式；不是登入連結就回傳 null
export function parseAuthLink(url: string): AuthLink | null {
  // 從信件複製的連結可能把 & 變成 &amp;
  const clean = url.replace(/&amp;/g, '&');
  const params = new URLSearchParams();
  for (const part of [clean.split('#')[1], clean.split('?')[1]?.split('#')[0]]) {
    if (part) new URLSearchParams(part).forEach((v, k) => params.set(k, v));
  }

  const errorDescription = params.get('error_description');
  if (errorDescription) return { kind: 'error', message: errorDescription };

  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  if (accessToken && refreshToken) return { kind: 'tokens', accessToken, refreshToken };

  const code = params.get('code');
  if (code) return { kind: 'code', code };
  return null;
}
