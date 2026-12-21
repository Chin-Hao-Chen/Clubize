import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { useAuth } from '@/lib/auth';
import { clubLogoUrl } from '@/lib/club-logo';
import type { Role } from '@/lib/roles';
import { supabase } from '@/lib/supabase';

export type ClubSummary = { id: string; name: string; role: Role; logoPath: string | null; logoUrl: string | null; description: string | null };

const STORAGE_KEY = 'clubize.currentClub';

type ClubsState = {
  clubs: ClubSummary[];
  current: ClubSummary | null;
  // 已讀完目前帳號的俱樂部清單
  ready: boolean;
  select: (id: string) => Promise<void>;
  refresh: () => Promise<void>;
};

const ClubsContext = createContext<ClubsState>({
  clubs: [],
  current: null,
  ready: false,
  select: async () => {},
  refresh: async () => {},
});

type Row = { role: Role; clubs: { id: string; name: string; logo_path: string | null; description: string | null } | null };

export function ClubProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const [clubs, setClubs] = useState<ClubSummary[]>([]);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [currentId, setCurrentId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!userId) return;
    const [{ data, error }, saved] = await Promise.all([
      supabase.from('club_members').select('role, clubs(id, name, logo_path, description)').eq('user_id', userId),
      AsyncStorage.getItem(STORAGE_KEY),
    ]);
    if (error) throw new Error(error.message);
    const list = ((data ?? []) as unknown as Row[])
      .filter((r) => r.clubs)
      .map((r) => ({ id: r.clubs!.id, name: r.clubs!.name, role: r.role, logoPath: r.clubs!.logo_path, logoUrl: clubLogoUrl(r.clubs!.logo_path), description: r.clubs!.description ?? null }))
      .sort((a, b) => a.name.localeCompare(b.name));
    setClubs(list);
    setCurrentId((prev) => prev ?? saved);
    setLoadedFor(userId);
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    // 讀不到（例如沒有網路）就每 3 秒重試，不要誤判成「沒有俱樂部」
    let timer: ReturnType<typeof setTimeout> | undefined;
    const attempt = () => {
      refresh().catch(() => {
        timer = setTimeout(attempt, 3000);
      });
    };
    attempt();
    return () => clearTimeout(timer);
  }, [userId, refresh]);

  const select = useCallback(async (id: string) => {
    setCurrentId(id);
    await AsyncStorage.setItem(STORAGE_KEY, id);
  }, []);

  const value = useMemo<ClubsState>(() => {
    const ready = !!userId && loadedFor === userId;
    // 換帳號或登出時，不沿用上一個帳號的清單
    const mine = ready ? clubs : [];
    // 存的俱樂部不在清單裡（例如已退出）時用第一個
    const current = mine.find((c) => c.id === currentId) ?? mine[0] ?? null;
    return { clubs: mine, current, ready, select, refresh };
  }, [clubs, currentId, userId, loadedFor, select, refresh]);

  return <ClubsContext.Provider value={value}>{children}</ClubsContext.Provider>;
}

export function useClubs() {
  return useContext(ClubsContext);
}
