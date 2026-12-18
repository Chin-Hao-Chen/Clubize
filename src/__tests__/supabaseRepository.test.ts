import type { SupabaseClient } from '@supabase/supabase-js';

import { SupabaseRepository } from '@/data/supabaseRepository';

type Result = { data: unknown; error: { message: string } | null };

/**
 * A stand-in for the Supabase client: every query on a table answers with the result
 * given for that table, whatever filters are chained on it.
 */
function fakeDb(results: Record<string, Result>) {
  const calls: string[] = [];
  const query = (table: string) => {
    const q: Record<string, unknown> = {};
    const chain = new Proxy(q, {
      get(_t, prop: string) {
        if (prop === 'then') {
          const r = results[table] ?? { data: [], error: null };
          return (ok: (v: Result) => unknown, fail: (e: unknown) => unknown) => Promise.resolve(r).then(ok, fail);
        }
        return (..._args: unknown[]) => {
          calls.push(`${table}.${prop}`);
          return chain;
        };
      },
    });
    return chain;
  };
  const db = { from: (table: string) => query(table), storage: { from: () => ({ createSignedUrls: async () => ({ data: [], error: null }) }) } };
  return { db: db as unknown as SupabaseClient, calls };
}

const input = { title: { en: 'Hi' }, summary: null, body: { en: 'Body' }, visibility: 'public', teamId: null, imagePath: null, pinned: false } as never;

describe('SupabaseRepository writes', () => {
  it('reports a post update that changed nothing (row hidden by permissions)', async () => {
    const { db } = fakeDb({ posts: { data: [], error: null } });
    const repo = new SupabaseRepository(db, 'club', 'user');
    await expect(repo.updatePost('p1', input)).rejects.toThrow('not_saved');
  });

  it('accepts a post update that changed the row', async () => {
    const { db } = fakeDb({ posts: { data: [{ id: 'p1' }], error: null } });
    const repo = new SupabaseRepository(db, 'club', 'user');
    await expect(repo.updatePost('p1', input)).resolves.toBeUndefined();
  });

  it('reports a delete that removed nothing', async () => {
    const { db } = fakeDb({ events: { data: [], error: null } });
    const repo = new SupabaseRepository(db, 'club', 'user');
    await expect(repo.deleteEvent('e1')).rejects.toThrow('not_saved');
  });

  it('reports moving players when some of them were not moved', async () => {
    const { db } = fakeDb({ players: { data: [{ id: 'a' }], error: null } });
    const repo = new SupabaseRepository(db, 'club', 'user');
    await expect(repo.movePlayers(['a', 'b'], 't2')).rejects.toThrow('not_saved');
  });
});

describe('SupabaseRepository getMe', () => {
  it('fails instead of showing an empty profile when a query fails', async () => {
    const { db } = fakeDb({ guardians: { data: null, error: { message: 'network down' } } });
    const repo = new SupabaseRepository(db, 'club', 'user');
    await expect(repo.getMe()).rejects.toThrow('network down');
  });
});
