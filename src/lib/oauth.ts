import * as WebBrowser from 'expo-web-browser';

import { signInWithPastedLink } from '@/lib/auth-link';
import { supabase } from '@/lib/supabase';

// Google 登入完成後導回的網址。登入視窗（ASWebAuthenticationSession）會直接攔下這個網址，
// 所以在 Expo Go 裡也能用；它必須在 Supabase 的 Redirect URLs 上（clubize://**）。
export const OAUTH_REDIRECT = 'clubize://auth-callback';

WebBrowser.maybeCompleteAuthSession();

// 開啟 Google 登入視窗；完成後用回傳網址裡的登入資訊建立登入狀態
export async function signInWithGoogle(): Promise<'ok' | 'cancelled'> {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: OAUTH_REDIRECT, skipBrowserRedirect: true },
  });
  if (error || !data?.url) throw new Error(error?.message ?? 'no url');
  const result = await WebBrowser.openAuthSessionAsync(data.url, OAUTH_REDIRECT);
  if (result.type !== 'success') return 'cancelled';
  if (!(await signInWithPastedLink(result.url))) throw new Error('no session');
  return 'ok';
}
