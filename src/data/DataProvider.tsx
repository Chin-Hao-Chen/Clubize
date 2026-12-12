import type { Session } from '@supabase/supabase-js';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { isSupabaseConfigured, supabase } from '@/lib/supabase';

import { DemoRepository } from './demoRepository';
import type { ClubRepository } from './repository';
import { SupabaseRepository } from './supabaseRepository';

export type DataState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'noClub' }
  | { status: 'error'; message: string }
  | { status: 'ready'; repo: ClubRepository };

const DataContext = createContext<DataState>({ status: 'loading' });

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
});

function useSupabaseSession(): Session | null | undefined {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'SIGNED_OUT') queryClient.clear();
      setSession(s);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return session;
}

type ClubLookup = { userId: string; state: DataState };

/**
 * Chooses the data source: the demo club when no Supabase project is configured,
 * otherwise the signed-in user's first club.
 */
export function DataProvider({ children }: { children: ReactNode }) {
  const session = useSupabaseSession();
  const [demo] = useState(() => (isSupabaseConfigured ? null : new DemoRepository()));
  const [lookup, setLookup] = useState<ClubLookup | null>(null);
  const userId = session?.user.id;

  useEffect(() => {
    if (!supabase || !userId) return;
    let cancelled = false;
    supabase.rpc('my_clubs').then(({ data, error }) => {
      if (cancelled) return;
      const state: DataState = error
        ? { status: 'error', message: error.message }
        : !data?.length
          ? { status: 'noClub' }
          : { status: 'ready', repo: new SupabaseRepository(supabase!, data[0].id, userId) };
      setLookup({ userId, state });
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const value = useMemo<DataState>(() => {
    if (demo) return { status: 'ready', repo: demo };
    if (session === undefined) return { status: 'loading' };
    if (session === null) return { status: 'signedOut' };
    if (!lookup || lookup.userId !== session.user.id) return { status: 'loading' };
    return lookup.state;
  }, [demo, session, lookup]);

  return (
    <QueryClientProvider client={queryClient}>
      <DataContext.Provider value={value}>{children}</DataContext.Provider>
    </QueryClientProvider>
  );
}

export function useDataState(): DataState {
  return useContext(DataContext);
}

/** The repository for screens rendered after the app is ready. */
export function useRepo(): ClubRepository {
  const state = useContext(DataContext);
  if (state.status !== 'ready') throw new Error('Repository used before data was ready');
  return state.repo;
}
