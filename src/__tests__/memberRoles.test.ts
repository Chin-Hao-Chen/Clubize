import { baseballDemo } from '@/data/demo';
import { judoDemo } from '@/data/demoJudo';
import { DemoRepository } from '@/data/demoRepository';

const KIDS = '00000000-0000-4000-8101-000000000001';
const LENA = '00000000-0000-4000-8102-000000000001';

describe('several roles per account (demo)', () => {
  it('lists the judo admin with every role they hold', async () => {
    const repo = new DemoRepository(new Date(), judoDemo);
    const me = await repo.getMe();
    const person = (await repo.listClubPeople()).find((p) => p.userId === me.userId)!;
    expect(person.isAdmin).toBe(true);
    expect(person.children.map((c) => c.playerId)).toContain(LENA);
    expect(person.staff.map((s) => s.teamId)).toContain(KIDS);
  });

  it('removing one role keeps the others', async () => {
    const repo = new DemoRepository(new Date(), judoDemo);
    const me = await repo.getMe();
    await repo.setGuardian(LENA, me.userId, false);
    const after = await repo.getMe();
    expect(after.children).toHaveLength(0);
    expect(after.isClubAdmin).toBe(true);
    expect(after.staffTeamIds).toContain(KIDS);
    await repo.setGuardian(LENA, me.userId, true);
    expect((await repo.getMe()).children.map((c) => c.id)).toContain(LENA);
  });

  it('keeps at least one club admin', async () => {
    const repo = new DemoRepository(new Date(), judoDemo);
    const me = await repo.getMe();
    await expect(repo.setClubAdmin(me.userId, false)).rejects.toThrow('last_admin');
    const coach = (await repo.listClubPeople()).find((p) => p.userId !== me.userId)!;
    await repo.setClubAdmin(coach.userId, true);
    await repo.setClubAdmin(me.userId, false);
    const after = await repo.getMe();
    expect(after.isClubAdmin).toBe(false);
    expect(after.children.length).toBe(1);
  });

  it('only club admins can change roles', async () => {
    const repo = new DemoRepository(new Date(), baseballDemo);
    const me = await repo.getMe();
    await expect(repo.setClubAdmin(me.userId, true)).rejects.toThrow();
  });
});
