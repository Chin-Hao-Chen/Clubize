import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { releaseStaleToken } from '@/lib/push';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

import { baseballDemo } from './demo';
import { judoDemo } from './demoJudo';
import { DemoRepository } from './demoRepository';
import type { ClubRepository } from './repository';
import { SupabaseRepository } from './supabaseRepository';
import type { JoinRole, SportId } from './types';

/** A club as listed by my_access(): the user's standing with it. */
export type ClubAccess = {
  clubId: string;
  clubName: string;
  access: 'member' | 'pending' | 'fan' | 'rejected' | 'none';
  requestId: string | null;
  requestRole: JoinRole | null;
  requestTeam: string | null;
  decisionNote: string | null;
};

/** Roles offered on the first screen. Fans may also browse without an account. */
export type SignUpRole = JoinRole | 'fan';

export type DataState =
  | { status: 'loading' }
  /** Signed out and not browsing: show the role chooser. */
  | { status: 'welcome' }
  /** Signed in but not (yet) part of a club: show the join form. */
  | { status: 'join'; clubs: ClubAccess[]; rejected: ClubAccess | null }
  /** Join request sent, waiting for the club. */
  | { status: 'pending'; club: ClubAccess }
  | { status: 'error'; message: string }
  | { status: 'ready'; repo: ClubRepository };

type Actions = {
  /** Fans: look around without an account. */
  browseAsGuest: () => void;
  /** Guests: go back to the first screen to sign in or create an account. */
  leaveGuest: () => void;
  /** Re-check the user's standing (after sending, cancelling or being approved). */
  refresh: () => void;
  /** The role picked on the first screen, kept until the join form is sent. */
  intendedRole: SignUpRole | null;
  setIntendedRole: (role: SignUpRole | null) => void;
  /** Demo mode only: which fictional club is shown (to present Clubize to different sports). */
  demoSport: SportId;
  setDemoSport: (sport: SportId) => void;
};

const DEMO_DATA = { baseball: baseballDemo, judo: judoDemo } as const;

const DataContext = createContext<DataState>({ status: 'loading' });
const ActionsContext = createContext<Actions | null>(null);

const GUEST_KEY = 'clubize.guest';
const ROLE_KEY = 'clubize.signupRole';
const DEMO_KEY = 'clubize.demoSport';
/** Optional: pin the app to one club (white-label builds). Otherwise the first club is used. */
const CLUB_SLUG = process.env.EXPO_PUBLIC_CLUB_SLUG;

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
});

function useSupabaseSession(): Session | null | undefined {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session), () => setSession(null));
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'SIGNED_OUT') queryClient.clear();
      setSession(s);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return session;
}

/** Chooses which club to open when the user could see several. */
export function pickClub<T extends { clubId: string }>(rows: T[], slugs: Record<string, string>): T | undefined {
  if (CLUB_SLUG) {
    const pinned = rows.find((r) => slugs[r.clubId] === CLUB_SLUG);
    if (pinned) return pinned;
  }
  return rows[0];
}

/** Turns my_access() rows into what the app should show. */
export function resolveAccess(
  rows: ClubAccess[],
  slugs: Record<string, string>,
  make: (clubId: string, access: 'member' | 'fan') => ClubRepository,
): DataState {
  const by = (a: ClubAccess['access']) => rows.filter((r) => r.access === a);
  const member = pickClub(by('member'), slugs);
  if (member) return { status: 'ready', repo: make(member.clubId, 'member') };
  const pending = pickClub(by('pending'), slugs);
  if (pending) return { status: 'pending', club: pending };
  const fan = pickClub(by('fan'), slugs);
  if (fan) return { status: 'ready', repo: make(fan.clubId, 'fan') };
  const clubs = CLUB_SLUG ? rows.filter((r) => slugs[r.clubId] === CLUB_SLUG) : rows;
  return { status: 'join', clubs: clubs.length ? clubs : rows, rejected: by('rejected')[0] ?? null };
}

type Lookup = { key: string; state: DataState };

/**
 * Chooses the data source and the screen to show: the demo club when no Supabase project is
 * configured; otherwise the role chooser, guest browsing, the join form, the waiting screen,
 * or the user's club.
 */
export function DataProvider({ children }: { children: ReactNode }) {
  const session = useSupabaseSession();
  const [demoSport, setDemoSportState] = useState<SportId>('baseball');
  const demo = useMemo(() => (isSupabaseConfigured ? null : new DemoRepository(new Date(), DEMO_DATA[demoSport])), [demoSport]);
  const [guest, setGuest] = useState<boolean | undefined>(undefined);
  const [intendedRole, setRole] = useState<SignUpRole | null>(null);
  const [version, setVersion] = useState(0);
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const userId = session?.user.id;

  // The next person on this phone starts with no role picked.
  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      // A push token the last user left on this phone (signed out offline) is released by
      // whoever signs in next, even before a club accepts them.
      if ((event === 'SIGNED_IN' || event === 'INITIAL_SESSION') && s) setTimeout(() => releaseStaleToken().catch(() => undefined), 0);
      if (event !== 'SIGNED_OUT') return;
      setRole(null);
      AsyncStorage.removeItem(ROLE_KEY).catch(() => undefined);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    AsyncStorage.multiGet([GUEST_KEY, ROLE_KEY, DEMO_KEY]).then(
      ([[, g], [, r], [, d]]) => {
        setGuest(g === '1');
        setRole((r as SignUpRole | null) ?? null);
        if (d === 'judo') setDemoSportState('judo');
      },
      // Storage unreadable: start as a new user rather than wait forever.
      () => setGuest(false),
    );
  }, []);

  // What to look up: the signed-in user's standing, or the club a guest browses.
  const key = userId ? `user:${userId}:${version}` : guest ? `guest:${version}` : null;

  useEffect(() => {
    if (!supabase || !key) return;
    const db = supabase;
    let cancelled = false;
    const done = (state: DataState) => !cancelled && setLookup({ key, state });

    (async () => {
      const clubs = await db.from('clubs').select('id, slug, name').eq('status', 'active').order('name');
      if (clubs.error) return done({ status: 'error', message: clubs.error.message });
      const slugs = Object.fromEntries(clubs.data.map((c) => [c.id, c.slug]));

      if (!userId) {
        const club = pickClub(clubs.data.map((c) => ({ ...c, clubId: c.id })), slugs);
        return done(club ? { status: 'ready', repo: new SupabaseRepository(db, club.id, null, 'guest') } : { status: 'welcome' });
      }

      const { data, error } = await db.rpc('my_access');
      if (error) return done({ status: 'error', message: error.message });
      const rows: ClubAccess[] = (data ?? []).map((r: Record<string, any>) => ({
        clubId: r.club_id,
        clubName: r.club_name,
        access: r.access,
        requestId: r.request_id,
        requestRole: r.request_role,
        requestTeam: r.request_team,
        decisionNote: r.decision_note,
      }));
      done(resolveAccess(rows, slugs, (clubId, access) => new SupabaseRepository(db, clubId, userId, access)));
    })();

    return () => {
      cancelled = true;
    };
  }, [key, userId]);

  const value = useMemo<DataState>(() => {
    if (demo) return { status: 'ready', repo: demo };
    if (session === undefined || guest === undefined) return { status: 'loading' };
    if (!key) return { status: 'welcome' };
    if (!lookup || lookup.key !== key) return { status: 'loading' };
    return lookup.state;
  }, [demo, session, guest, key, lookup]);

  const setIntendedRole = useCallback((role: SignUpRole | null) => {
    setRole(role);
    if (role) AsyncStorage.setItem(ROLE_KEY, role);
    else AsyncStorage.removeItem(ROLE_KEY);
  }, []);

  const actions = useMemo<Actions>(
    () => ({
      browseAsGuest: () => {
        AsyncStorage.setItem(GUEST_KEY, '1');
        setGuest(true);
      },
      leaveGuest: () => {
        AsyncStorage.removeItem(GUEST_KEY);
        queryClient.clear();
        setGuest(false);
      },
      refresh: () => {
        queryClient.clear();
        setVersion((v) => v + 1);
      },
      intendedRole,
      setIntendedRole,
      demoSport,
      setDemoSport: (sport: SportId) => {
        AsyncStorage.setItem(DEMO_KEY, sport);
        queryClient.clear();
        setDemoSportState(sport);
      },
    }),
    [intendedRole, setIntendedRole, demoSport],
  );

  return (
    <QueryClientProvider client={queryClient}>
      <ActionsContext.Provider value={actions}>
        <DataContext.Provider value={value}>{children}</DataContext.Provider>
      </ActionsContext.Provider>
    </QueryClientProvider>
  );
}

export function useDataState(): DataState {
  return useContext(DataContext);
}

export function useDataActions(): Actions {
  const actions = useContext(ActionsContext);
  if (!actions) throw new Error('useDataActions outside DataProvider');
  return actions;
}

/** The repository for screens rendered after the app is ready. */
export function useRepo(): ClubRepository {
  const state = useContext(DataContext);
  if (state.status !== 'ready') throw new Error('Repository used before data was ready');
  return state.repo;
}
