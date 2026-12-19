import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { useAuthLinkListener } from '@/lib/auth-link';
import { supabase } from '@/lib/supabase';

export type Profile = { display_name: string };

type AuthState = {
  session: Session | null;
  // 登入狀態與個人資料都讀完了才是 true
  ready: boolean;
  profile: Profile | null;
  saveName: (name: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState>({
  session: null,
  ready: false,
  profile: null,
  saveName: async () => {},
  signOut: async () => {},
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
      .select('display_name')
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
    async (name: string) => {
      if (!userId) return;
      const display_name = name.trim();
      if (!display_name) throw new Error('errors.nameRequired');
      const { error } = await supabase.from('profiles').upsert({ user_id: userId, display_name });
      if (error) throw new Error(error.message);
      setProfile({ display_name });
      setProfileFor(userId);
    },
    [userId],
  );

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
  }, []);

  const ready = sessionReady && (!userId || profileFor === userId);
  // 換帳號或登出時，不沿用上一個帳號的個人資料
  const myProfile = userId && profileFor === userId ? profile : null;
  return <AuthContext.Provider value={{ session, ready, profile: myProfile, saveName, signOut }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
