import type { MyContext, Player } from '@/data/types';
import { hasTeam } from '@/lib/schedule';

const p = (teamIds: string[]): Player => ({ id: `p${teamIds.join()}`, teamId: teamIds[0] ?? null, teamIds, firstName: 'A', lastName: '', jerseyNumber: null, position: null, bats: null, throws: null, userId: null });
const me = (over: Partial<MyContext>): MyContext => ({ userId: 'u1', displayName: 'P', role: 'member', children: [], ownPlayers: [], ...over });

describe('hasTeam', () => {
  it('is true when I or one of my children is on a team', () => {
    expect(hasTeam(me({ ownPlayers: [p([])], children: [p(['t1'])] }))).toBe(true);
  });
  it('is false for an empty account and for players without a team', () => {
    expect(hasTeam(me({}))).toBe(false);
    expect(hasTeam(me({ ownPlayers: [p([])] }))).toBe(false);
  });
});
