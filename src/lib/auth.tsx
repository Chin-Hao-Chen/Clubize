import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import type { PlayerName } from '@/data/types';
import { pendingEmail } from '@/lib/account';
import { useAuthLinkListener } from '@/lib/auth-link';
import { supabase } from '@/lib/supabase';

/** display_name 由資料庫用名字與姓氏合成。 */
export type Profile = { display_name: string; first_name: string; last_name: string };

const PROFILE_COLUMNS = 'display_name, first_name, last_name';

type AuthState = {
  session: Session | null;
  // 登入狀態與個人資料都讀完了才是 true
  ready: boolean;
  profile: Profile | null;
  saveName: (name: PlayerName) => Promise<void>;
  signOut: () => Promise<void>;
  /** 重新讀取帳號：Email 可能已在別的裝置上確認。 */
  refreshUser: () => Promise<void>;
};

const AuthContext = createContext<AuthState>({
  session: null,
  ready: false,
  profile: null,
  saveName: async () => {},
  signOut: async () => {},
  refreshUser: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileFor, setProfileFor] = useState<string | null>(null);
  useAuthLinkListener();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setSessionReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id ?? null;
  useEffect(() => {
    if (!userId) return;
    let alive = true;
    supabase
      .from('profiles')
      .select(PROFILE_COLUMNS)
      .eq('user_id', userId)
      .maybeSingle()
      .then(({ data }) => {
        if (!alive) return;
        setProfile((data as Profile | null) ?? null);
        setProfileFor(userId);
      });
    return () => {
      alive = false;
    };
  }, [userId]);

  const saveName = useCallback(
    async (name: PlayerName) => {
      if (!userId) return;
      const first_name = name.firstName.trim();
      if (!first_name) throw new Error('errors.nameRequired');
      const { data, error } = await supabase
        .from('profiles')
        .upsert({ user_id: userId, first_name, last_name: name.lastName.trim() })
        .select(PROFILE_COLUMNS)
        .single();
      if (error) throw new Error(error.message);
      setProfile(data as Profile);
      setProfileFor(userId);
    },
    [userId],
  );

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
  }, []);

  const refreshUser = useCallback(async () => {
    const { error } = await supabase.auth.refreshSession();
    if (error) throw new Error(error.message);
  }, []);

  // 等待確認新 Email 時，回到 App 就重新讀取；沒有網路就等下次
  const waiting = !!pendingEmail(session?.user);
  useEffect(() => {
    if (!waiting) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshUser().catch(() => undefined);
    });
    return () => sub.remove();
  }, [waiting, refreshUser]);

  const ready = sessionReady && (!userId || profileFor === userId);
  // 換帳號或登出時，不沿用上一個帳號的個人資料
  const myProfile = userId && profileFor === userId ? profile : null;
  return <AuthContext.Provider value={{ session, ready, profile: myProfile, saveName, signOut, refreshUser }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
