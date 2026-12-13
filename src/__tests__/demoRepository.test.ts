import { DemoRepository } from '@/data/demoRepository';

const LUCA = '00000000-0000-4000-8002-000000000001';
const NEXT_GAME = '00000000-0000-4000-8003-000000000003';

describe('DemoRepository', () => {
  it('knows the demo user as the parent of Luca and Elena, and U12 coach', async () => {
    const repo = new DemoRepository(new Date('2026-12-12T10:00:00Z'));
    const me = await repo.getMe();
    expect(me.children.map((c) => c.firstName)).toEqual(['Luca', 'Elena']);
    expect(me.staffTeamIds).toHaveLength(1);
  });

  it('records an RSVP and updates the coach summary', async () => {
    const repo = new DemoRepository(new Date('2026-12-12T10:00:00Z'));
    const before = await repo.getAttendanceSummary(NEXT_GAME);
    await repo.setRsvp(NEXT_GAME, LUCA, 'absent', 'sick');
    const after = await repo.getAttendanceSummary(NEXT_GAME);
    expect(after.absent).toBe(before.absent + 1);
    expect(after.noReply).toBe(before.noReply - 1);
    const rows = await repo.listAttendance(NEXT_GAME);
    expect(rows.find((r) => r.playerId === LUCA)).toMatchObject({ status: 'absent', reason: 'sick' });
  });

  it('places events relative to today', async () => {
    const repo = new DemoRepository(new Date('2026-12-12T10:00:00Z'));
    const game = await repo.getEvent(NEXT_GAME);
    expect(game.startsAt).toBe('2026-12-19T07:00:00.000Z');
  });

  it('marks notifications read', async () => {
    const repo = new DemoRepository();
    await repo.markAllNotificationsRead();
    expect((await repo.listNotifications()).every((n) => n.readAt)).toBe(true);
  });

  it('builds season and career stats for Luca', async () => {
    const repo = new DemoRepository(new Date('2026-12-12T10:00:00Z'));
    const stats = await repo.getPlayerStats(LUCA);
    expect(stats.map((s) => s.season)).toEqual([2024, 2025, 2026]);
  });
});
