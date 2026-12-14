import { DemoRepository } from '@/data/demoRepository';
import { isValidJersey, jerseyTakenBy, normalizeJersey } from '@/lib/jersey';

describe('jersey numbers', () => {
  it('accepts 0–99 and 00, or nothing', () => {
    for (const v of ['', ' ', '0', '00', '7', '07', '99']) expect(isValidJersey(v)).toBe(true);
    for (const v of ['100', '-1', '7a', '1.5', '#7']) expect(isValidJersey(v)).toBe(false);
  });

  it('treats 07 and 7 as the same number, but 00 as its own', () => {
    expect(normalizeJersey('07')).toBe('7');
    expect(normalizeJersey(' 12 ')).toBe('12');
    expect(normalizeJersey('00')).toBe('00');
    expect(normalizeJersey('0')).toBe('0');
    expect(normalizeJersey('')).toBeNull();
  });

  it('finds a teammate who already wears the number, never the player themself', () => {
    const team = [
      { id: 'a', jerseyNumber: '7' },
      { id: 'b', jerseyNumber: '00' },
      { id: 'c', jerseyNumber: null },
    ];
    expect(jerseyTakenBy(team, 'x', '07')?.id).toBe('a');
    expect(jerseyTakenBy(team, 'a', '7')).toBeNull();
    expect(jerseyTakenBy(team, 'x', '0')).toBeNull();
    expect(jerseyTakenBy(team, 'x', '00')?.id).toBe('b');
    expect(jerseyTakenBy(team, 'x', '')).toBeNull();
  });
});

describe('editing a player (demo)', () => {
  const setup = async () => {
    const repo = new DemoRepository(new Date('2026-12-12T10:00:00Z'));
    const me = await repo.getMe();
    const coached = me.staffTeamIds[0];
    const [luca] = me.children.filter((c) => c.teamId === coached);
    const other = me.children.find((c) => c.teamId !== coached)!;
    return { repo, coached, luca, other };
  };

  it('lets a coach set number, position and bats/throws', async () => {
    const { repo, luca } = await setup();
    const teammates = await repo.listPlayers(luca.teamId);
    const free = ['98', '99', '97'].find((n) => !teammates.some((p) => p.jerseyNumber === n))!;
    await repo.savePlayer(luca.id, { firstName: 'Luca', lastName: luca.lastName, jerseyNumber: free, position: 'SS', bats: 'L', throws: 'R' });
    const p = await repo.getPlayer(luca.id);
    expect([p.jerseyNumber, p.position, p.bats, p.throws]).toEqual([free, 'SS', 'L', 'R']);
  });

  it('refuses a number a teammate already wears', async () => {
    const { repo, luca } = await setup();
    const mate = (await repo.listPlayers(luca.teamId)).find((p) => p.id !== luca.id && p.jerseyNumber)!;
    await expect(
      repo.savePlayer(luca.id, { firstName: 'Luca', lastName: luca.lastName, jerseyNumber: mate.jerseyNumber, position: null, bats: null, throws: null }),
    ).rejects.toThrow('jersey_taken');
  });

  it('does not let a parent edit a team they do not coach', async () => {
    const { repo, other } = await setup();
    await expect(
      repo.savePlayer(other.id, { firstName: other.firstName, lastName: other.lastName, jerseyNumber: null, position: null, bats: null, throws: null }),
    ).rejects.toThrow('not allowed');
  });
});
