import { FakeRepository, type FakeData } from '@/data/fakeRepository';
import type { ClubEvent, Player } from '@/data/types';

const player = (id: string, teamId: string): Player => ({ id, teamId, teamIds: [teamId], firstName: id, lastName: '', jerseyNumber: null, position: null, bats: null, throws: null, userId: null });
const event = (id: string, teamIds: string[], startsAt: string): ClubEvent => ({
  id,
  clubId: 'c1',
  teamIds,
  kind: 'practice',
  title: id,
  startsAt,
  endsAt: null,
  meetAt: null,
  meetPoint: null,
  venue: null,
  gameId: null,
  cancelled: false,
});

function data(): FakeData {
  return {
    club: { id: 'c1', name: 'Mariners', logoUrl: null, role: 'member' },
    me: { userId: 'u1', displayName: 'Parent', role: 'member', children: [player('kid', 't12')], ownPlayers: [] },
    teams: [
      { id: 't12', clubId: 'c1', name: 'U12', shortName: null, color: null, archived: false, playerCount: 2 },
      { id: 't15', clubId: 'c1', name: 'U15', shortName: null, color: null, archived: false, playerCount: 1 },
    ],
    players: [player('kid', 't12'), player('p2', 't12'), player('p3', 't15')],
    events: [event('e12', ['t12'], '2026-12-23T16:00:00Z'), event('e15', ['t15'], '2026-12-24T16:00:00Z'), event('eboth', ['t12', 't15'], '2026-12-25T16:00:00Z')],
    attendance: [],
    posts: [],
    venues: [],
    notifications: [],
  };
}

const RANGE = { from: '2026-12-01T00:00:00Z', to: '2027-01-01T00:00:00Z' };

describe('repository contract (FakeRepository)', () => {
  it('records a reply and counts it', async () => {
    const repo = new FakeRepository(data());
    await repo.setRsvp('e12', 'kid', 'absent', 'sick');
    expect(await repo.listAttendance('e12')).toEqual([{ eventId: 'e12', playerId: 'kid', status: 'absent', reason: 'sick', checkedIn: false }]);
    expect(await repo.getAttendanceSummary('e12')).toEqual({ going: 0, absent: 1, maybe: 0, noReply: 1, total: 2 });
  });

  it('lists only events of the team', async () => {
    const repo = new FakeRepository(data());
    expect((await repo.listEvents({ kind: 'team', teamId: 't15' }, RANGE)).map((e) => e.id)).toEqual(['e15', 'eboth']);
  });

  it("lists my children's events once each", async () => {
    const repo = new FakeRepository(data());
    expect((await repo.listEvents({ kind: 'mine' }, RANGE)).map((e) => e.id)).toEqual(['e12', 'eboth']);
  });

  it('cancels and restores an event', async () => {
    const repo = new FakeRepository(data());
    await repo.setEventCancelled('e12', true);
    expect((await repo.getEvent('e12')).cancelled).toBe(true);
    await repo.setEventCancelled('e12', false);
    expect((await repo.getEvent('e12')).cancelled).toBe(false);
  });

  it('drops the reason when the reply is not an absence', async () => {
    const repo = new FakeRepository(data());
    await repo.setRsvp('e12', 'kid', 'absent', 'sick');
    await repo.setRsvp('e12', 'kid', 'going', 'sick');
    expect((await repo.listAttendance('e12'))[0].reason).toBeNull();
  });

  it('returns the same pending request when a parent asks twice for the same child', async () => {
    const repo = new FakeRepository(data());
    const a = await repo.requestPlayerLink('p2', 'guardian');
    expect(await repo.requestPlayerLink('p2', 'guardian')).toBe(a);
    expect((await repo.listChildRequests()).filter((r) => r.status === 'pending')).toHaveLength(1);
  });

  it('creates my child without a team and without approval', async () => {
    const repo = new FakeRepository(data());
    const id = await repo.createMyPlayer({ firstName: '小明', lastName: '王' }, 'guardian');
    const child = (await repo.getMe()).children.find((c) => c.id === id);
    expect(child).toMatchObject({ firstName: '小明', teamIds: [] });
    expect((await repo.listClubPlayers()).map((p) => p.id)).toContain(id);
  });

  it('creates myself as a player', async () => {
    const repo = new FakeRepository(data());
    const id = await repo.createMyPlayer({ firstName: '阿德', lastName: '林' }, 'self');
    expect((await repo.getMe()).ownPlayers.map((p) => p.id)).toEqual([id]);
  });

  it('puts a player on the team once a coach approves the request to join', async () => {
    const repo = new FakeRepository(data());
    const id = await repo.createMyPlayer({ firstName: '阿德', lastName: '林' }, 'self');
    const join = await repo.requestTeamJoin('t15', id);
    expect(await repo.requestTeamJoin('t15', id)).toBe(join);
    expect((await repo.getMe()).ownPlayers[0].teamIds).toEqual([]);
    await repo.decideTeamJoin(join, true, 18);
    expect((await repo.getMe()).ownPlayers[0].teamIds).toEqual(['t15']);
    expect((await repo.listPlayers('t15')).find((p) => p.id === id)?.jerseyNumber).toBe('18');
    expect((await repo.listTeamJoins()).map((j) => j.status)).toEqual(['approved']);
  });

  it('leaves the player off the team when the request is declined or cancelled', async () => {
    const repo = new FakeRepository(data());
    await repo.decideTeamJoin(await repo.requestTeamJoin('t15', 'kid'), false, null);
    await repo.cancelTeamJoin(await repo.requestTeamJoin('t15', 'kid'));
    expect((await repo.getPlayer('kid')).teamIds).toEqual(['t12']);
  });

  it('lets a coach add a player without a team and put them on one later', async () => {
    const repo = new FakeRepository(data());
    const id = await repo.addPlayer(null, { firstName: '新人', lastName: '', jersey: null, position: null });
    expect((await repo.getPlayer(id)).teamIds).toEqual([]);
    await repo.addExistingPlayer('t15', id, { jersey: 3, position: 'P,SS', bats: 'L', throws: 'R' });
    expect((await repo.listPlayers('t15')).map((p) => p.id)).toContain(id);
  });

  it('shows every event to someone whose players have no team', async () => {
    const d = data();
    d.me.children = [];
    expect((await new FakeRepository(d).listEvents({ kind: 'mine' }, RANGE)).map((e) => e.id)).toEqual(['e12', 'e15', 'eboth']);
  });

  it('counts others who are coming to a practice', async () => {
    const repo = new FakeRepository(data());
    await repo.setRsvp('e12', 'p3', 'going', null);
    expect(await repo.getAttendanceSummary('e12')).toEqual({ going: 1, absent: 0, maybe: 0, noReply: 2, total: 3 });
  });

  it('makes me the player, not a parent, once a coach approves my own request', async () => {
    const repo = new FakeRepository(data());
    const id = await repo.requestPlayerLink('p2', 'self');
    await repo.decideChildLink(id, true, null);
    const me = await repo.getMe();
    expect(me.ownPlayers.map((p) => p.id)).toEqual(['p2']);
    expect(me.children.map((p) => p.id)).toEqual(['kid']);
  });

  it('lists the players of every team in the club once each', async () => {
    const d = data();
    d.players[1].teamIds = ['t12', 't15'];
    expect((await new FakeRepository(d).listClubPlayers()).map((p) => p.id).sort()).toEqual(['kid', 'p2', 'p3']);
  });

  it('removes a child from my list when I unlink myself', async () => {
    const repo = new FakeRepository(data());
    await repo.unlinkMe('kid');
    expect((await repo.getMe()).children).toEqual([]);
  });

  it('refuses to make the last admin a member', async () => {
    const repo = new FakeRepository({ ...data(), members: [{ userId: 'u1', name: 'A', role: 'admin', title: null, playerIds: [], childIds: [] }] });
    await expect(repo.setMemberRole('u1', 'member')).rejects.toThrow('last admin');
  });

  it('lists team coaches with their names so plain members can see who coaches', async () => {
    const repo = new FakeRepository({ ...data(), members: [{ userId: 'u9', name: 'Coach Kim', role: 'staff', title: null, playerIds: [], childIds: [] }] });
    await repo.setTeamStaff('t15', 'u9', true);
    expect(await repo.listTeamStaff('t15')).toEqual([{ userId: 'u9', name: 'Coach Kim' }]);
  });

  it('lists the teams one coach is in charge of and clears them when they become a plain member', async () => {
    const coach = (userId: string) => ({ userId, name: userId, role: 'staff' as const, title: null, playerIds: [], childIds: [] });
    const repo = new FakeRepository({ ...data(), members: [coach('u8'), coach('u9')] });
    await repo.setTeamStaff('t12', 'u9', true);
    await repo.setTeamStaff('t15', 'u9', true);
    await repo.setTeamStaff('t15', 'u8', true);
    expect(await repo.listStaffTeams('u9')).toEqual(['t12', 't15']);
    await repo.setMemberRole('u9', 'member');
    expect(await repo.listStaffTeams('u9')).toEqual([]);
    expect(await repo.listStaffTeams('u8')).toEqual(['t15']);
  });

  it('changes the abbreviation of one team only, and clears it again', async () => {
    const repo = new FakeRepository(data());
    await repo.setTeamShortName('t15', 'NLA');
    expect((await repo.getTeam('t15')).shortName).toBe('NLA');
    expect((await repo.getTeam('t12')).shortName).toBeNull();
    await repo.setTeamShortName('t15', null);
    expect((await repo.getTeam('t15')).shortName).toBeNull();
  });
});
