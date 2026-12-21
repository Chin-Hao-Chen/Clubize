import { judoDemo } from '@/data/demoJudo';
import { DemoRepository } from '@/data/demoRepository';
import { myPlayers } from '@/data/types';

/** A player with their own account (a teen or adult) answers games and practices themself. */
describe('players with their own account', () => {
  async function linkOwnPlayer() {
    const repo = new DemoRepository(new Date(), judoDemo);
    const me = await repo.getMe();
    const teams = await repo.listTeams();
    for (const team of teams.filter((x) => !me.staffTeamIds.includes(x.id))) {
      for (const p of await repo.listPlayers(team.id)) {
        if (me.children.some((c) => c.id === p.id)) continue;
        try {
          await repo.setPlayerAccount(p.id, me.userId);
          return { repo, player: p };
        } catch {
          // too young for an own account: try the next one
        }
      }
    }
    throw new Error('no player old enough in the demo club');
  }

  it('counts the own player among my players', async () => {
    const { repo, player } = await linkOwnPlayer();
    const me = await repo.getMe();
    expect(myPlayers(me).map((p) => p.id)).toContain(player.id);
  });

  it('lists the own player on the attendance of their team', async () => {
    const { repo, player } = await linkOwnPlayer();
    const events = await repo.listEvents({ kind: 'team', teamId: player.teamId });
    const event = events.find((e) => e.teamId === player.teamId);
    expect(event).toBeDefined();
    const rows = await repo.listAttendance(event!.id);
    expect(rows.map((r) => r.playerId)).toContain(player.id);
  });
});
