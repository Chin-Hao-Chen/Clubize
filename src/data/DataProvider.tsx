import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { useAuth } from '@/lib/auth';
import { useClubs } from '@/lib/clubs';

import type { ClubRepository } from './repository';
import { SupabaseRepository } from './supabaseRepository';

const RepoContext = createContext<ClubRepository | null>(null);

/**
 * 提供目前俱樂部的資料存取。沒有登入或還沒有俱樂部時不提供（轉頁由 _layout 的 decideRoute 處理）。
 * 測試可以用 `repo` 直接塞入 FakeRepository。
 */
export function DataProvider({ children, repo: injected }: { children: ReactNode; repo?: ClubRepository }) {
  const { session, profile } = useAuth();
  const { current } = useClubs();
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } }));
  const userId = session?.user.id ?? null;
  const name = profile?.display_name ?? '';

  const repo = useMemo<ClubRepository | null>(() => {
    if (injected) return injected;
    if (!userId || !current) return null;
    return new SupabaseRepository({ id: current.id, name: current.name, logoUrl: current.logoUrl, role: current.role, description: current.description }, userId, name);
  }, [injected, userId, current, name]);

  // 改了俱樂部名稱、logo 或簡介後，已開著的畫面立刻換成新的
  useEffect(() => {
    if (repo) client.invalidateQueries({ queryKey: [repo.scope, 'club'] });
  }, [client, repo]);

  return (
    <QueryClientProvider client={client}>
      <RepoContext.Provider value={repo}>{children}</RepoContext.Provider>
    </QueryClientProvider>
  );
}

/**
 * 需要俱樂部資料的畫面包在這裡面：還沒載入俱樂部時（例如冷啟動直接開活動連結）先顯示 fallback，
 * 而不是讓 useRepo() 丟錯；轉頁由 _layout 的 decideRoute 處理。
 */
export function RequireRepo({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  return useContext(RepoContext) ? <>{children}</> : <>{fallback}</>;
}

/** 只在已選定俱樂部的畫面裡使用。 */
export function useRepo(): ClubRepository {
  const repo = useContext(RepoContext);
  if (!repo) throw new Error('useRepo: no club selected');
  return repo;
}

/** 還沒有俱樂部的畫面（登入、建立、加入）用這個判斷。 */
export function useMaybeRepo(): ClubRepository | null {
  return useContext(RepoContext);
}
