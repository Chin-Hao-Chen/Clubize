import { SupabaseRepository } from '@/data/supabaseRepository';
import type { EventInput } from '@/data/types';

// 只測 SupabaseRepository 呼叫資料庫的順序與快取行為；資料庫本身由權限測試與實機驗證。
const calls: string[] = [];
const rpcResults: Record<string, unknown> = {};
const rpcErrors: Record<string, Error> = {};

jest.mock('@/lib/supabase', () => {
  const chain = (table: string): unknown =>
    new Proxy(
      {},
      {
        get: (_t, prop) => {
          if (prop === 'then') return (ok: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(ok);
          return () => chain(table);
        },
      },
    );
  return {
    supabase: {
      from: (table: string) => {
        calls.push(`from:${table}`);
        return chain(table);
      },
    },
  };
});

jest.mock('@/lib/events', () => ({
  ...jest.requireActual('@/lib/events'),
  rpc: async (name: string, args: Record<string, unknown>) => {
    calls.push(`${name}:${JSON.stringify(args.p_meet_at ?? args.p_starts_at ?? null)}`);
    if (rpcErrors[name]) throw rpcErrors[name];
    return rpcResults[name];
  },
  loadEvent: async () => ({ id: 'e1', notes: 'keep', meet_at: '2026-12-23T09:30:00Z', meet_point: 'Gate' }),
}));


const repo = () => new SupabaseRepository({ id: 'c1', name: 'Club', logoUrl: null, role: 'staff' }, 'u1', 'Coach');
const input: EventInput = {
  teamIds: ['t1'], kind: 'practice', title: 'P',
  startsAt: '2026-12-23T09:00:00Z', endsAt: null,
  meetAt: '2026-12-23T08:30:00Z', meetPoint: 'Gate', venueId: null,
};

beforeEach(() => {
  calls.length = 0;
  for (const k of Object.keys(rpcErrors)) delete rpcErrors[k];
});

describe('SupabaseRepository events', () => {
  it('clears the old meet time before moving an event earlier, then sets the new one', async () => {
    await repo().updateEvent('e1', input);
    expect(calls).toEqual([
      'set_event_meet:null',
      'update_event:"2026-12-23T09:00:00Z"',
      'set_event_meet:"2026-12-23T08:30:00Z"',
    ]);
  });

  it('still returns the new event when saving its meet fails, so pressing Save again makes no duplicate', async () => {
    rpcResults.create_events = ['new1'];
    rpcErrors.set_event_meet = new Error('boom');
    await expect(repo().createEvent(input)).resolves.toBe('new1');
  });
});

describe('SupabaseRepository me', () => {
  it('reloads my players and teams on every refetch', async () => {
    const r = repo();
    await r.getMe();
    const first = calls.filter((c) => c === 'from:player_guardians').length;
    await r.getMe();
    expect(calls.filter((c) => c === 'from:player_guardians').length).toBe(first * 2);
  });
});

describe('SupabaseRepository cache scope', () => {
  it('differs per signed-in user, so one user never sees another user\'s cached data', () => {
    const a = new SupabaseRepository({ id: 'c1', name: 'Club', logoUrl: null, role: 'member' }, 'u1', 'A');
    const b = new SupabaseRepository({ id: 'c1', name: 'Club', logoUrl: null, role: 'member' }, 'u2', 'B');
    const a2 = new SupabaseRepository({ id: 'c1', name: 'Club', logoUrl: null, role: 'member' }, 'u1', 'A');
    expect(a.scope).not.toBe(b.scope);
    expect(a.scope).toBe(a2.scope);
  });
});
