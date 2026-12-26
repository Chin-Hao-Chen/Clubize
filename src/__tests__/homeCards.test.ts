import type { ClubEvent, MyContext, Player } from '@/data/types';
import { homeCards, nextEventFor } from '@/lib/home-cards';

const kid: Player = { id: 'kid', teamId: 't12', teamIds: ['t12'], firstName: 'Luca', lastName: 'M', jerseyNumber: '7', position: null, bats: null, throws: null, userId: null };
const me = (over: Partial<MyContext> = {}): MyContext => ({ userId: 'u1', displayName: 'P', role: 'member', children: [], ownPlayers: [], ...over });
const ev = (id: string, teamIds: string[], startsAt: string, cancelled = false): ClubEvent => ({
  id,
  clubId: 'c1',
  teamIds,
  kind: 'practice',
  title: id,
  startsAt,
  endsAt: null,
  meetAt: null,
  meetPoint: null,
  venue: null,
  gameId: null,
  cancelled,
});

describe('homeCards', () => {
  it('shows no role cards for a plain member', () => {
    expect(homeCards(me(), [])).toEqual({ children: [], coach: false });
  });

  it('shows the coach card for staff and admins', () => {
    expect(homeCards(me({ role: 'staff' }), []).coach).toBe(true);
    expect(homeCards(me({ role: 'admin' }), []).coach).toBe(true);
  });

  it("gives each child the next event of its team, skipping cancelled ones", () => {
    const events = [ev('A', ['t12', 't15'], '2026-12-23T10:00:00Z', true), ev('B', ['t12'], '2026-12-24T10:00:00Z')];
    expect(homeCards(me({ children: [kid] }), events).children).toEqual([{ player: kid, event: events[1] }]);
  });

  it('shows a child card without an event when nothing is scheduled', () => {
    expect(homeCards(me({ children: [kid] }), []).children).toEqual([{ player: kid, event: null }]);
  });
});

describe('homeCards with a child on two teams', () => {
  it("finds the next event of either team", () => {
    const twoTeams: Player = { ...kid, teamIds: ['t12', 't15'] };
    const events = [ev('U15', ['t15'], '2026-12-23T10:00:00Z'), ev('U12', ['t12'], '2026-12-24T10:00:00Z')];
    expect(homeCards(me({ children: [twoTeams] }), events).children[0].event).toBe(events[0]);
  });
});

describe('nextEventFor', () => {
  it('finds a multi-team event for each of its teams', () => {
    const both = ev('both', ['t12', 't15'], '2026-12-23T10:00:00Z');
    expect(nextEventFor('t12', [both])).toBe(both);
    expect(nextEventFor('t15', [both])).toBe(both);
    expect(nextEventFor('t99', [both])).toBeNull();
  });
});

describe('homeCards for a player without a team', () => {
  const teamless: Player = { ...kid, teamId: null, teamIds: [] };
  it('shows the next practice of any team, not a game they cannot join', () => {
    const events = [{ ...ev('game', ['t12'], '2026-12-23T10:00:00Z'), kind: 'game' as const }, ev('practice', ['t15'], '2026-12-24T10:00:00Z')];
    expect(homeCards(me({ ownPlayers: [teamless] }), events).children[0].event?.id).toBe('practice');
  });
  it('shows a club-wide event', () => {
    const party = { ...ev('party', [], '2026-12-23T10:00:00Z'), kind: 'other' as const };
    expect(homeCards(me({ ownPlayers: [teamless] }), [party]).children[0].event?.id).toBe('party');
  });
});
