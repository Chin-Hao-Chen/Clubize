import { SupabaseRepository } from '@/data/supabaseRepository';
import type { EventInput } from '@/data/types';

// 只測 SupabaseRepository 呼叫資料庫的順序與快取行為；資料庫本身由權限測試與實機驗證。
const calls: string[] = [];
const rpcResults: Record<string, unknown> = {};
const rpcErrors: Record<string, Error> = {};
const rpcArgs: Record<string, Record<string, unknown>[]> = {};
const mockAttendance: { rows: { event_id: string; player_id: string; rsvp: string | null; reason: string | null; checked_in: boolean }[] } = { rows: [] };

const mockTables: Record<string, unknown[]> = {};
const mockUpdates: { table: string; values: unknown }[] = [];
const mockEvent = { kind: 'practice' };
jest.mock('@/lib/supabase', () => {
  const chain = (table: string, slice = [0, 999]): unknown =>
    new Proxy(
      {},
      {
        get: (_t, prop) => {
          if (prop === 'update') return (values: unknown) => (mockUpdates.push({ table, values }), chain(table));
          // 和伺服器一樣，一次最多回 1000 列
          if (prop === 'range') return (from: number, to: number) => chain(table, [from, Math.min(to, from + 999)]);
          if (prop === 'then') return (ok: (v: unknown) => unknown) => Promise.resolve({ data: (mockTables[table] ?? []).slice(slice[0], slice[1] + 1), error: null }).then(ok);
          return () => chain(table, slice);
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
    (rpcArgs[name] ??= []).push(args);
    // 模擬資料庫：save_roll 之後，出席紀錄就是剛存的那份
    if (name === 'save_roll') {
      await new Promise((r) => setTimeout(r, 5));
      const present = args.p_present as string[];
      for (const row of mockAttendance.rows) row.checked_in = present.includes(row.player_id);
    }
    if (rpcErrors[name]) throw rpcErrors[name];
    return rpcResults[name];
  },
  loadEvent: async () => ({ id: 'e1', kind: mockEvent.kind, event_teams: mockTables.event_teams ?? [], notes: 'keep', meet_at: '2026-12-23T09:30:00Z', meet_point: 'Gate' }),
  loadAttendance: async () => mockAttendance.rows,
}));


const repo = () => new SupabaseRepository({ id: 'c1', name: 'Club', logoUrl: null, role: 'staff' }, 'u1', 'Coach');
const input: EventInput = {
  teamIds: ['t1'], kind: 'practice', title: 'P',
  startsAt: '2026-12-23T09:00:00Z', endsAt: null,
  meetAt: '2026-12-23T08:30:00Z', meetPoint: 'Gate', venueId: null, notes: null,
};

beforeEach(() => {
  calls.length = 0;
  mockUpdates.length = 0;
  for (const k of Object.keys(rpcArgs)) delete rpcArgs[k];
  mockAttendance.rows = [];
  mockEvent.kind = 'practice';
  for (const k of Object.keys(mockTables)) delete mockTables[k];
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

describe('SupabaseRepository batch 2c', () => {
  it('saves bats and throws when adding a player', async () => {
    rpcResults.add_player = 'p9';
    await repo().addPlayer('t1', { firstName: 'A', lastName: 'B', jersey: null, position: null, bats: 'L', throws: 'R' });
    expect(rpcArgs.add_player[0]).toMatchObject({ p_bats: 'L', p_throws: 'R' });
  });

  it('creates a team in this club', async () => {
    rpcResults.create_team = 't9';
    await expect(repo().createTeam(' U12 ')).resolves.toBe('t9');
    expect(rpcArgs.create_team[0]).toMatchObject({ p_club_id: 'c1', p_name: 'U12' });
  });

  it('saves a team abbreviation through the database function', async () => {
    await repo().setTeamShortName('t1', 'NLA');
    expect(rpcArgs.set_team_short_name).toEqual([{ p_team_id: 't1', p_short_name: 'NLA' }]);
  });

  it('saves event notes when creating and editing', async () => {
    rpcResults.create_events = ['n1'];
    await repo().createEvent({ ...input, meetAt: null, notes: '帶手套' });
    expect(rpcArgs.create_events[0]).toMatchObject({ p_notes: '帶手套' });
    await repo().updateEvent('e1', { ...input, notes: '改了' });
    expect(rpcArgs.update_event[0]).toMatchObject({ p_notes: '改了' });
  });

  it('creates every weekly occurrence in one call and gives each the same meet offset', async () => {
    rpcResults.create_events = ['w1', 'w2'];
    const id = await repo().createEvent(input, ['2026-12-23T09:00:00Z', '2026-12-30T09:00:00Z']);
    expect(id).toBe('w1');
    expect(rpcArgs.create_events[0].p_starts).toEqual(['2026-12-23T09:00:00Z', '2026-12-30T09:00:00Z']);
    expect(rpcArgs.set_event_meet.map((a) => a.p_meet_at)).toEqual(['2026-12-23T08:30:00.000Z', '2026-12-30T08:30:00.000Z']);
  });

  it('saves a check-in as a whole roll call, so it counts toward attendance', async () => {
    mockTables.event_teams = [{ team_id: 't1' }];
    mockTables.effective_rosters = [{ player_id: 'a' }, { player_id: 'b' }];
    mockAttendance.rows = [
      { event_id: 'e1', player_id: 'a', rsvp: 'yes', reason: null, checked_in: true },
      { event_id: 'e1', player_id: 'b', rsvp: 'yes', reason: null, checked_in: false },
    ];
    await repo().setCheckIn('e1', 'b', true);
    expect(rpcArgs.save_roll[0].p_present).toEqual(['a', 'b']);
    mockAttendance.rows[1].checked_in = true;
    await repo().setCheckIn('e1', 'a', false);
    expect(rpcArgs.save_roll[1].p_present).toEqual(['b']);
  });

  it('adds a venue in this club', async () => {
    await repo().createVenue('  市立球場 ');
    expect(calls).toContain('from:venues');
  });

  it('reads this year\'s practice attendance, zero when there is none', async () => {
    await expect(repo().getAttendanceRate('p1', 2026)).resolves.toEqual({ expected: 0, present: 0 });
    expect(calls).toContain('from:player_attendance');
  });

  it('keeps every check-in when the coach taps several players quickly', async () => {
    mockTables.event_teams = [{ team_id: 't1' }];
    mockTables.effective_rosters = [{ player_id: 'a' }, { player_id: 'b' }, { player_id: 'c' }];
    mockAttendance.rows = ['a', 'b', 'c'].map((id) => ({ event_id: 'e1', player_id: id, rsvp: null, reason: null, checked_in: false }));
    const r = repo();
    await Promise.all([r.setCheckIn('e1', 'a', true), r.setCheckIn('e1', 'b', true), r.setCheckIn('e1', 'c', true)]);
    expect(rpcArgs.save_roll.at(-1)!.p_present).toEqual(['a', 'b', 'c']);
  });

  it('leaves out players who are no longer on the team of a game, so the roll call still saves', async () => {
    mockEvent.kind = 'game';
    mockTables.event_teams = [{ team_id: 't1' }];
    mockTables.effective_rosters = [{ player_id: 'b' }];
    mockAttendance.rows = [
      { event_id: 'e1', player_id: 'gone', rsvp: 'yes', reason: null, checked_in: true },
      { event_id: 'e1', player_id: 'b', rsvp: 'yes', reason: null, checked_in: false },
    ];
    await repo().setCheckIn('e1', 'b', true);
    expect(rpcArgs.save_roll[0].p_present).toEqual(['b']);
  });

  it('keeps the meet point of a new event that has no meet time', async () => {
    rpcResults.create_events = ['m1'];
    await repo().createEvent({ ...input, meetAt: null, meetPoint: '一壘側' });
    expect(rpcArgs.set_event_meet[0]).toMatchObject({ p_meet_at: null, p_meet_point: '一壘側' });
  });
});

describe('SupabaseRepository games (batch 3)', () => {
  const game: EventInput = {
    ...input, kind: 'game', title: '', teamIds: ['t1'], meetAt: null, meetPoint: null,
    game: { opponentId: 'opp', opponentName: '', weAre: 'away', gameKind: 'official', competition: 'NLB 2027' },
  };

  it('creates a game event through save_game_event with our team, opponent and side', async () => {
    rpcResults.save_game_event = 'ev1';
    await expect(repo().createEvent(game)).resolves.toBe('ev1');
    expect(rpcArgs.create_events).toBeUndefined();
    expect(rpcArgs.save_game_event[0]).toMatchObject({
      p_event_id: null, p_club_id: 'c1', p_team_id: 't1', p_opponent_id: 'opp', p_we_are: 'away', p_kind: 'official', p_competition: 'NLB 2027',
    });
  });

  it('creates a guest club and team first when the opponent is new', async () => {
    rpcResults.create_guest_club = 'gc1';
    rpcResults.create_team = 'gt1';
    rpcResults.save_game_event = 'ev2';
    await repo().createEvent({ ...game, game: { ...game.game!, opponentId: null, opponentName: ' Bern Bears ' } });
    expect(rpcArgs.create_guest_club[0]).toMatchObject({ p_name: 'Bern Bears', p_for_club: 'c1' });
    expect(rpcArgs.create_team[0]).toMatchObject({ p_club_id: 'gc1', p_name: 'Bern Bears' });
    expect(rpcArgs.save_game_event[0]).toMatchObject({ p_opponent_id: 'gt1' });
  });

  it('sends no competition for a friendly game', async () => {
    rpcResults.save_game_event = 'ev3';
    await repo().createEvent({ ...game, game: { ...game.game!, gameKind: 'friendly' } });
    expect(rpcArgs.save_game_event[0].p_competition).toBeNull();
  });

  it('updates a game event through save_game_event instead of update_event', async () => {
    rpcResults.save_game_event = 'e1';
    await repo().updateEvent('e1', game);
    expect(rpcArgs.update_event).toBeUndefined();
    expect(rpcArgs.save_game_event[0]).toMatchObject({ p_event_id: 'e1' });
  });

  it('puts the old meet time back when saving the game fails', async () => {
    rpcErrors.save_game_event = new Error('game started');
    await expect(repo().updateEvent('e1', game)).rejects.toThrow('game started');
    expect(calls.filter((c) => c.startsWith('set_event_meet'))).toEqual(['set_event_meet:null', 'set_event_meet:"2026-12-23T09:30:00Z"']);
  });

  it('reports a failed meet time when editing a game', async () => {
    rpcResults.save_game_event = 'e1';
    let n = 0;
    const r = repo();
    const orig = (r as unknown as { saveMeet: (...a: unknown[]) => Promise<void> }).saveMeet.bind(r);
    (r as unknown as { saveMeet: (...a: unknown[]) => Promise<void> }).saveMeet = async (...a: unknown[]) => {
      n++;
      if (n === 1) throw new Error('meet failed');
      return orig(...a);
    };
    await expect(r.updateEvent('e1', { ...game, meetAt: '2026-12-23T08:30:00Z' })).rejects.toThrow('meet failed');
  });
});

describe('SupabaseRepository.listLiveGames', () => {
  it('returns live games with both team ids, and leaves out games whose record is already finished', async () => {
    const row = { status: 'live', kind: 'friendly', competition: null, starts_at: '2027-04-10T10:00:00Z', home_team_id: 'th', away_team_id: 'ta', home_score: null, away_score: null, home: { name: 'H', club_id: 'c' }, away: { name: 'A', club_id: 'x' } };
    mockTables.teams = [{ id: 'th', club_id: 'c', name: 'H', color: null }];
    mockTables.games = [
      { ...row, id: 'g1', records: [{ status: 'live', home_score: null, away_score: null }] },
      { ...row, id: 'g2', records: [{ status: 'final', home_score: 1, away_score: 0 }] },
    ];
    const repo = new SupabaseRepository({ id: 'c', name: 'C', logoUrl: null, role: 'member' }, 'u', 'U');
    const games = await repo.listLiveGames();
    expect(games).toEqual([expect.objectContaining({ id: 'g1', homeTeamId: 'th', awayTeamId: 'ta' })]);
  });
});

describe('SupabaseRepository player links', () => {
  const teamless = { id: 'p7', first_name: '阿德', last_name: '林', bats: null, throws: null, user_id: 'u1' };
  const team = { id: 't1', club_id: 'c1', name: 't1', short_name: null, color: null, archived_at: null, roster_memberships: [] };
  afterEach(() => { delete rpcResults.club_teamless_players; });

  it('tells the database whether the link is for myself or my child', async () => {
    await repo().requestPlayerLink('p1', 'self');
    await repo().createMyPlayer({ firstName: 'A', lastName: 'B' }, 'guardian');
    expect(rpcArgs.request_player_link).toEqual([{ p_club_id: 'c1', p_player_id: 'p1', p_relation: 'self' }]);
    expect(rpcArgs.create_my_player).toEqual([{ p_club_id: 'c1', p_first_name: 'A', p_last_name: 'B', p_relation: 'guardian' }]);
  });

  it('adds a player without a team through its own function', async () => {
    await repo().addPlayer(null, { firstName: 'A', lastName: 'B', jersey: null, position: null, bats: 'L', throws: 'R' });
    expect(rpcArgs.add_player).toBeUndefined();
    expect(rpcArgs.add_club_player).toEqual([{ p_club_id: 'c1', p_first_name: 'A', p_last_name: 'B', p_bats: 'L', p_throws: 'R' }]);
  });

  it('includes players without a team in the club list, in my players and on the player page', async () => {
    rpcResults.club_teamless_players = [teamless];
    mockTables.teams = [team];
    mockTables.players = [{ id: 'p7' }];
    expect((await repo().listClubPlayers()).map((p) => [p.id, p.teamIds])).toEqual([['p7', []]]);
    expect((await repo().getMe()).ownPlayers.map((p) => p.id)).toEqual(['p7']);
    expect((await repo().getPlayer('p7')).firstName).toBe('阿德');
  });

  it('keeps others who are coming in the roll call of a practice', async () => {
    mockTables.event_teams = [{ team_id: 't1' }];
    mockTables.effective_rosters = [{ player_id: 'a' }];
    mockAttendance.rows = [
      { event_id: 'e1', player_id: 'guest', rsvp: 'yes', reason: null, checked_in: true },
      { event_id: 'e1', player_id: 'late', rsvp: 'yes', reason: null, checked_in: false },
    ];
    await repo().setCheckIn('e1', 'late', true);
    expect((rpcArgs.save_roll[0].p_present as string[]).sort()).toEqual(['guest', 'late']);
  });

  it('lists a club player on two teams once, with both teams', async () => {
    const players = { id: 'p1', first_name: 'A', last_name: 'B', bats: null, throws: null, user_id: null };
    mockTables.teams = ['t1', 't2'].map((id) => ({ id, club_id: 'c1', name: id, short_name: null, color: null, archived_at: null, roster_memberships: [] }));
    mockTables.roster_memberships = ['t1', 't2'].map((team_id) => ({ team_id, jersey_number: 1, position: null, players }));
    const list = await repo().listClubPlayers();
    delete mockTables.teams;
    delete mockTables.roster_memberships;
    expect(list.map((p) => [p.id, p.teamIds])).toEqual([['p1', ['t1', 't2']]]);
  });
});

describe('SupabaseRepository announcements that need confirming', () => {
  it('saves the switch with the post', async () => {
    rpcResults.save_announcement = 'a1';
    await repo().savePost(null, { teamIds: [], title: ' 停練 ', body: '下雨', pinned: false, imagePath: null, needsAck: true });
    expect(rpcArgs.save_announcement[0]).toMatchObject({ p_title: '停練', p_needs_ack: true });
  });

  it('confirms and reads who confirmed', async () => {
    await repo().confirmRead('a1');
    expect(rpcArgs.confirm_announcement_read[0]).toEqual({ p_id: 'a1' });
    rpcResults.my_announcement_reads = [{ announcement_id: 'a1', title: '停練', read_at: null }];
    expect(await repo().listMyReads()).toEqual([{ postId: 'a1', title: '停練', readAt: null }]);
    rpcResults.announcement_read_report = [{ user_id: 'u2', name: '林媽', read_at: null }];
    expect(await repo().getReadReport('a1')).toEqual([{ userId: 'u2', name: '林媽', readAt: null }]);
  });
});

describe('SupabaseRepository roster entries', () => {
  const entry = { jersey: 13, position: 'LF,P', bats: 'L' as const, throws: 'R' as const };

  it('adds a club player with number, positions, bats and throws', async () => {
    await repo().addExistingPlayer('t1', 'p1', entry);
    expect(rpcArgs.add_existing_player[0]).toEqual({ p_team_id: 't1', p_player_id: 'p1', p_jersey: 13 });
    expect(rpcArgs.update_roster_entry[0]).toEqual({ p_team_id: 't1', p_player_id: 'p1', p_jersey: 13, p_position: 'LF,P' });
    expect(mockUpdates).toEqual([{ table: 'players', values: { bats: 'L', throws: 'R' } }]);
  });

  it('edits the same fields, and can clear them', async () => {
    await repo().updateRosterEntry('t1', 'p1', { jersey: null, position: null, bats: null, throws: null });
    expect(rpcArgs.update_roster_entry[0]).toEqual({ p_team_id: 't1', p_player_id: 'p1', p_jersey: null, p_position: null });
    expect(mockUpdates).toEqual([{ table: 'players', values: { bats: null, throws: null } }]);
  });

  it('renames the player along with the entry', async () => {
    await repo().updateRosterEntry('t1', 'p1', entry, { firstName: '小明', lastName: '王' });
    expect(mockUpdates).toEqual([{ table: 'players', values: { bats: 'L', throws: 'R', first_name: '小明', last_name: '王' } }]);
  });
});

describe('SupabaseRepository player stats', () => {
  it('groups stats by player', async () => {
    mockTables.player_season_stats = [
      { player_id: 'p1', stat: 'batting.g', total: 2, year: 2026 },
      { player_id: 'p1', stat: 'batting.h', total: 3, year: 2026 },
      { player_id: 'p2', stat: 'pitching.g', total: 1, year: 2025 },
    ];
    const out = await repo().listPlayerStats(['p1', 'p2', 'p3']);
    expect(out.p1).toMatchObject([{ season: 2026, batting: { g: 2, h: 3 }, pitching: null }]);
    expect(out.p2).toMatchObject([{ season: 2025, batting: null, pitching: { g: 1 } }]);
    expect(out.p3).toBeUndefined();
  });

  it('keeps reading past the 1000 rows the server returns at once', async () => {
    mockTables.player_season_stats = Array.from({ length: 2500 }, () => ({ player_id: 'p1', stat: 'batting.g', total: 1, year: 2026 }));
    const out = await repo().listPlayerStats(['p1']);
    expect(out.p1[0].batting?.g).toBe(2500);
  });

  it('asks the server for nothing when there are no players', async () => {
    expect(await repo().listPlayerStats([])).toEqual({});
    expect(calls).toEqual([]);
  });
});
