// @ts-expect-error react-dom 在這個專案沒有型別宣告，只用來在測試裡把元件轉成字串
import { renderToStaticMarkup } from 'react-dom/server';

import { DataProvider, RequireRepo } from '@/data/DataProvider';
import { FakeRepository } from '@/data/fakeRepository';

jest.mock('@/lib/auth', () => ({ useAuth: () => ({ session: null, profile: null }) }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/clubs', () => ({ useClubs: () => ({ current: null }) }));

const Boom = () => {
  throw new Error('screen rendered without a club');
};

describe('RequireRepo', () => {
  it('shows the fallback instead of the screen while no club is loaded (cold-start deep link)', () => {
    const html = renderToStaticMarkup(
      <DataProvider>
        <RequireRepo fallback={<span>wait</span>}>
          <Boom />
        </RequireRepo>
      </DataProvider>,
    );
    expect(html).toBe('<span>wait</span>');
  });

  it('shows the screen once a club is loaded', () => {
    const html = renderToStaticMarkup(
      <DataProvider repo={new FakeRepository({
        club: { id: 'c1', name: 'Club', logoUrl: null, role: 'member' },
        me: { userId: 'u1', displayName: 'P', role: 'member', children: [], ownPlayers: [] },
        teams: [], players: [], events: [], attendance: [], posts: [], venues: [], notifications: [],
      })}>
        <RequireRepo fallback={<span>wait</span>}>
          <span>screen</span>
        </RequireRepo>
      </DataProvider>,
    );
    expect(html).toBe('<span>screen</span>');
  });
});
