import type { Member, Player } from '@/data/types';
import { rosterChoices, sortMembers } from '@/lib/members';

const m = (userId: string, name: string, role: Member['role']): Member => ({ userId, name, role, title: null, playerIds: [], childIds: [] });
const p = (id: string, teamIds: string[], firstName: string): Player => ({
  id, teamId: teamIds[0], teamIds, firstName, lastName: '', jerseyNumber: null, position: null, bats: null, throws: null, userId: null,
});

describe('sortMembers', () => {
  it('lists admins, then staff, then members, each by name', () => {
    const sorted = sortMembers([m('1', '陳', 'member'), m('2', 'Bea', 'staff'), m('3', 'Ann', 'member'), m('4', 'Zoe', 'admin')]);
    expect(sorted.map((x) => x.userId)).toEqual(['4', '2', '3', '1']);
  });
});

describe('rosterChoices', () => {
  it('lists a player on two teams only once, sorted by name', () => {
    const both = p('b', ['t12', 't15'], 'Bob');
    expect(rosterChoices([p('c', ['t12'], 'Cid'), both, { ...both, teamId: 't15' }, p('a', ['t15'], 'Al')]).map((x) => x.id)).toEqual(['a', 'b', 'c']);
  });
});
