import { baseballDemo } from '@/data/demo';
import { judoDemo } from '@/data/demoJudo';
import { DemoRepository } from '@/data/demoRepository';
import { byPlayerName, sortPlayers } from '@/lib/names';

describe('player names A–Z', () => {
  it('sorts by first name, ignoring case and accents, then by last name', () => {
    const list = [
      { firstName: 'zoë', lastName: 'A' },
      { firstName: 'Émile', lastName: 'Roth' },
      { firstName: 'emma', lastName: 'Keller' },
      { firstName: 'Emma', lastName: 'Bauer' },
      { firstName: 'Ben', lastName: 'Frei' },
    ];
    expect(sortPlayers(list).map((p) => `${p.firstName} ${p.lastName}`)).toEqual([
      'Ben Frei',
      'Émile Roth',
      'Emma Bauer',
      'emma Keller',
      'zoë A',
    ]);
    expect(list[0].firstName).toBe('zoë'); // the input stays as it was
  });

  it('is used for team rosters and a parent’s children', async () => {
    const repo = new DemoRepository(new Date(), baseballDemo);
    for (const team of await repo.listTeams()) {
      const players = await repo.listPlayers(team.id);
      expect(players).toEqual([...players].sort(byPlayerName));
    }
    const { children } = await repo.getMe();
    expect(children).toEqual([...children].sort(byPlayerName));
  });
});

describe('team order', () => {
  it('lets the club admin set the order that every team list follows', async () => {
    const repo = new DemoRepository(new Date(), judoDemo); // the judo demo user is a club admin
    const ids = (await repo.listTeams()).map((t) => t.id);
    const reversed = [...ids].reverse();
    await repo.setTeamOrder(reversed);
    expect((await repo.listTeams()).map((t) => t.id)).toEqual(reversed);
  });
});
