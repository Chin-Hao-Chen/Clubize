// 信裡原始連結（…/auth/v1/verify?token=…&type=…）可接受的種類
const LINK_TYPES = ['magiclink', 'signup', 'email', 'recovery'] as const;
export type LinkOtpType = (typeof LINK_TYPES)[number];

export type AuthLink =
  | { kind: 'tokens'; accessToken: string; refreshToken: string }
  | { kind: 'code'; code: string }
  | { kind: 'tokenHash'; tokenHash: string; type: LinkOtpType }
  | { kind: 'error'; message: string };

// 從登入連結取出登入資訊。支援 #access_token=… 與 ?code=… 兩種格式；不是登入連結就回傳 null
function linkParams(url: string): URLSearchParams {
  // 從信件複製的連結可能把 & 變成 &amp;
  const clean = url.trim().replace(/&amp;/g, '&');
  const params = new URLSearchParams();
  for (const part of [clean.split('#')[1], clean.split('?')[1]?.split('#')[0]]) {
    if (part) new URLSearchParams(part).forEach((v, k) => params.set(k, v));
  }
  return params;
}

// 重設密碼信裡的連結：登入後要先設定新密碼
export function isRecoveryLink(url: string): boolean {
  return linkParams(url).get('type') === 'recovery';
}

export function parseAuthLink(url: string): AuthLink | null {
  const params = linkParams(url);

  const errorDescription = params.get('error_description');
  if (errorDescription) return { kind: 'error', message: errorDescription };

  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  if (accessToken && refreshToken) return { kind: 'tokens', accessToken, refreshToken };

  const code = params.get('code');
  if (code) return { kind: 'code', code };

  // 信裡原始的連結：token 就是 token_hash，可以直接驗證，不需要跳轉
  const tokenHash = params.get('token');
  const type = params.get('type');
  if (tokenHash && (LINK_TYPES as readonly string[]).includes(type ?? '')) {
    return { kind: 'tokenHash', tokenHash, type: type as LinkOtpType };
  }
  return null;
}
