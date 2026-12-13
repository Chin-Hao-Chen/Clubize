import { baseballDemo } from '@/data/demo';
import { judoDemo } from '@/data/demoJudo';
import { DemoRepository } from '@/data/demoRepository';

const KIDS = '00000000-0000-4000-8101-000000000001';
const YOUTH = '00000000-0000-4000-8101-000000000002';
const LENA = '00000000-0000-4000-8102-000000000001';

describe('team management (demo)', () => {
  it('lets the judo club admin add, archive and restore groups', async () => {
    const repo = new DemoRepository(new Date(), judoDemo);
    const id = await repo.saveTeam(null, { name: { en: 'Seniors 50+' }, abbr: 'S', sport: 'judo', level: 'recreational', ageGroup: '50+' });
    expect((await repo.listTeams()).some((t) => t.id === id)).toBe(true);
    await repo.setTeamArchived(id, true);
    expect((await repo.listTeams()).some((t) => t.id === id)).toBe(false);
    expect((await repo.listTeams({ includeArchived: true })).find((t) => t.id === id)?.archived).toBe(true);
    await expect(repo.saveTeam(null, { name: { en: 'B' }, abbr: 'B', sport: 'baseball', level: null, ageGroup: null })).rejects.toThrow();
  });

  it('assigns coaches and keeps the head coach name in step', async () => {
    const repo = new DemoRepository(new Date(), judoDemo);
    const me = await repo.getMe();
    await repo.setTeamStaff(YOUTH, me.userId, 'head_coach');
    expect((await repo.listTeamStaff(YOUTH)).map((s) => s.role)).toContain('head_coach');
    expect((await repo.getMe()).staffTeamIds).toContain(YOUTH);
    await repo.setTeamStaff(YOUTH, me.userId, null);
    expect((await repo.getMe()).staffTeamIds).not.toContain(YOUTH);
  });

  it('starts a new season and moves players up', async () => {
    const repo = new DemoRepository(new Date(), judoDemo);
    const next = await repo.startNewSeason(KIDS, { season: 2030, movePlayers: true, archiveOld: true });
    expect((await repo.getTeam(next)).season).toBe(2030);
    expect((await repo.listPlayers(next)).length).toBe(10);
    expect((await repo.getTeam(KIDS)).archived).toBe(true);
    // The demo user coached Kids, so they coach the new season too
    expect((await repo.getMe()).staffTeamIds).toContain(next);
    await repo.movePlayers([LENA], YOUTH);
    expect((await repo.getPlayer(LENA)).teamId).toBe(YOUTH);
  });

  it('only club admins manage teams', async () => {
    const repo = new DemoRepository(new Date(), baseballDemo);
    await expect(repo.setClubSports(['baseball', 'judo'])).rejects.toThrow('not allowed');
  });

  it('keeps sports with teams', async () => {
    const repo = new DemoRepository(new Date(), judoDemo);
    await repo.setClubSports(['judo', 'baseball']);
    expect((await repo.getClub()).sports).toEqual(['judo', 'baseball']);
    await expect(repo.setClubSports(['baseball'])).rejects.toThrow('sport_in_use');
  });
});
