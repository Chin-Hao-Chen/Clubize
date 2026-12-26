import type { ClubEvent, MyContext, Player } from '@/data/types';
import { eventActions, repliers } from '@/lib/event-actions';

const kid: Player = { id: 'kid', teamId: 't12', teamIds: ['t12', 't20'], firstName: 'Luca', lastName: 'M', jerseyNumber: '7', position: null, bats: null, throws: null, userId: null };
const me = (over: Partial<MyContext> = {}): MyContext => ({ userId: 'u1', displayName: 'P', role: 'member', children: [], ownPlayers: [], ...over });
const ev = (over: Partial<ClubEvent> = {}): ClubEvent => ({
  id: 'e1', clubId: 'c1', teamIds: ['t12'], kind: 'practice', title: 'Practice',
  startsAt: '2026-12-23T10:00:00Z', endsAt: '2026-12-23T12:00:00Z',
  meetAt: null, meetPoint: null, venue: null, gameId: null, cancelled: false, ...over,
});
const now = new Date('2026-12-21T10:00:00Z');
const none = { canReply: false, canCheckIn: false, canEdit: false };

describe('eventActions', () => {
  it('allows no reply or check-in on a cancelled event, even for staff', () => {
    expect(eventActions(ev({ cancelled: true }), me({ children: [kid] }), now)).toEqual(none);
    expect(eventActions(ev({ cancelled: true }), me({ role: 'staff', children: [kid] }), now)).toMatchObject({ canReply: false, canCheckIn: false });
  });

  it('still lets staff open a cancelled event to restore or delete it', () => {
    expect(eventActions(ev({ cancelled: true }), me({ role: 'staff' }), now).canEdit).toBe(true);
  });

  it("lets a parent reply for a child on the event's team, but not check in or edit", () => {
    expect(eventActions(ev(), me({ children: [kid] }), now)).toEqual({ canReply: true, canCheckIn: false, canEdit: false });
  });

  it('lets a player reply for themself', () => {
    expect(eventActions(ev({ teamIds: ['t15', 't12'] }), me({ ownPlayers: [kid] }), now).canReply).toBe(true);
  });

  it("lets a parent reply for a child's second team", () => {
    expect(eventActions(ev({ teamIds: ['t20'] }), me({ children: [kid] }), now).canReply).toBe(true);
  });

  it('lets staff and admins check in and edit', () => {
    expect(eventActions(ev(), me({ role: 'staff' }), now)).toEqual({ canReply: false, canCheckIn: true, canEdit: true });
    expect(eventActions(ev(), me({ role: 'admin' }), now)).toMatchObject({ canCheckIn: true, canEdit: true });
  });

  it('lets any linked player reply to any practice, with or without a team', () => {
    const teamless = { ...kid, teamId: null, teamIds: [] };
    expect(eventActions(ev({ teamIds: ['t15'] }), me({ children: [kid] }), now).canReply).toBe(true);
    expect(eventActions(ev({ teamIds: [] }), me({ ownPlayers: [teamless] }), now).canReply).toBe(true);
  });

  it('keeps an account without players read-only', () => {
    expect(eventActions(ev(), me(), now)).toEqual(none);
  });

  it.each(['game', 'other'] as const)("gives no reply to a %s when the child isn't on any of its teams", (kind) => {
    expect(eventActions(ev({ kind, teamIds: ['t15'] }), me({ children: [kid] }), now).canReply).toBe(false);
    expect(eventActions(ev({ kind, teamIds: [] }), me({ children: [kid] }), now).canReply).toBe(false);
  });

  it('asks for a reply only for the players who can take part', () => {
    const other = { ...kid, id: 'other', teamId: null, teamIds: [] };
    const family = me({ children: [kid, other] });
    expect(repliers(ev(), family).map((p) => p.id)).toEqual(['kid', 'other']);
    expect(repliers(ev({ kind: 'game' }), family).map((p) => p.id)).toEqual(['kid']);
  });

  it('closes replies once the event is over', () => {
    expect(eventActions(ev(), me({ children: [kid] }), new Date('2026-12-23T12:30:00Z')).canReply).toBe(false);
    expect(eventActions(ev({ endsAt: null }), me({ children: [kid] }), new Date('2026-12-23T10:30:00Z')).canReply).toBe(false);
  });
});
