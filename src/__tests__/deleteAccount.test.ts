import mockAsyncStorage from '@react-native-async-storage/async-storage/jest/async-storage-mock';

import { hasRealAccount } from '@/components/useDeleteAccount';
import type { ClubRepository } from '@/data/repository';

jest.mock('@react-native-async-storage/async-storage', () => mockAsyncStorage);

/** Account deletion must work on the join form and the waiting screen too (no club yet). */
describe('hasRealAccount', () => {
  const club = { clubId: 'c', clubName: 'C', access: 'pending', requestId: 'r', requestRole: 'parent', requestTeam: null, decisionNote: null } as const;

  it('is true on the join form and the waiting screen', () => {
    expect(hasRealAccount({ status: 'join', clubs: [], rejected: null }, true)).toBe(true);
    expect(hasRealAccount({ status: 'pending', club }, true)).toBe(true);
  });

  it('is false in the demo club and without Supabase', () => {
    expect(hasRealAccount({ status: 'ready', repo: { mode: 'demo' } as ClubRepository }, true)).toBe(false);
    expect(hasRealAccount({ status: 'join', clubs: [], rejected: null }, false)).toBe(false);
  });

  it('is true in a real club', () => {
    expect(hasRealAccount({ status: 'ready', repo: { mode: 'supabase' } as ClubRepository }, true)).toBe(true);
  });
});
