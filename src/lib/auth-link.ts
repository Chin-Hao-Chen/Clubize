import * as Linking from 'expo-linking';
import { useEffect, useSyncExternalStore } from 'react';

import { parseAuthLink, type AuthLink } from '@/lib/auth-link-parse';
import { supabase } from '@/lib/supabase';

// 登入信裡的連結會導回這個網址；它必須列在 Supabase「URL Configuration > Redirect URLs」中
export const authRedirectUrl = Linking.createURL('auth-callback');

export type AuthLinkStatus = 'idle' | 'working' | 'failed';

let status: AuthLinkStatus = 'idle';
const listeners = new Set<() => void>();
const handled = new Set<string>();

function setStatus(next: AuthLinkStatus) {
  status = next;
  listeners.forEach((l) => l());
}

// 用登入連結建立登入狀態。同一個連結只處理一次；不是登入連結就略過
export async function createSessionFromUrl(url: string): Promise<void> {
  const link = parseAuthLink(url);
  if (!link || handled.has(url)) return;
  handled.add(url);
  setStatus('working');
  try {
    await applyAuthLink(link);
    setStatus('idle');
  } catch {
    setStatus('failed');
  }
}

async function applyAuthLink(link: AuthLink): Promise<void> {
  if (link.kind === 'error') throw new Error(link.message);
  const { error } =
    link.kind === 'tokens'
      ? await supabase.auth.setSession({ access_token: link.accessToken, refresh_token: link.refreshToken })
      : link.kind === 'code'
        ? await supabase.auth.exchangeCodeForSession(link.code)
        : await supabase.auth.verifyOtp({ token_hash: link.tokenHash, type: link.type });
  if (error) throw error;
}

// 使用者把信裡的登入連結貼進 App 時用。不是登入連結就回傳 false；登入失敗會丟出錯誤
export async function signInWithPastedLink(text: string): Promise<boolean> {
  const link = parseAuthLink(text);
  if (!link) return false;
  await applyAuthLink(link);
  return true;
}

// 在 App 最外層監聽登入連結：App 冷啟動時的網址，以及開著時收到的網址。
// 放在最外層，連結抵達時不管畫面在哪一頁都不會漏掉。
export function useAuthLinkListener() {
  useEffect(() => {
    Linking.getInitialURL().then((url) => {
      if (url) createSessionFromUrl(url);
    });
    const sub = Linking.addEventListener('url', ({ url }) => createSessionFromUrl(url));
    return () => sub.remove();
  }, []);
}

export function useAuthLinkStatus(): AuthLinkStatus {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => status,
  );
}
