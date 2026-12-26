import zhHant from '@/i18n/locales/zh-Hant.json';
import type { ChildRequest, Player } from '@/data/types';
import { accountErrorKey, canAddSelf, childErrorKey, playerOptions, sameName } from '@/lib/children';

const player = (id: string, over: Partial<Player> = {}): Player => ({
  id, teamId: 't1', teamIds: ['t1'], firstName: id, lastName: '', jerseyNumber: null, position: null, bats: null, throws: null, userId: null, ...over,
});

describe('sameName', () => {
  const list = [player('a', { firstName: '小明', lastName: '王' }), player('b', { firstName: 'Tom', lastName: 'Lee' })];
  it('finds a player with the same name whatever the case, spaces or order', () => {
    expect(sameName(list, ' tom ', 'LEE').map((p) => p.id)).toEqual(['b']);
    expect(sameName(list, '王小明', '').map((p) => p.id)).toEqual(['a']);
    expect(sameName(list, '王', '小明').map((p) => p.id)).toEqual(['a']);
  });
  it('does not match only part of a name', () => {
    expect(sameName(list, 'Tom', '')).toEqual([]);
    expect(sameName(list, '', '')).toEqual([]);
  });
  it('lists a player on two teams once', () => {
    expect(sameName([list[1], { ...list[1], teamId: 't2' }], 'Tom', 'Lee')).toHaveLength(1);
  });
});

describe('canAddSelf', () => {
  const me = { userId: 'u1', ownPlayers: [] as Player[] };
  const request = (over: Partial<ChildRequest>): ChildRequest => ({
    id: 'r1', teamId: 't1', playerId: 'p1', firstName: null, lastName: null, relation: 'self', status: 'pending', requestedBy: 'u1', requesterName: '', createdAt: '', ...over,
  });

  it('is offered when I have no player of my own', () => {
    expect(canAddSelf(me, [])).toBe(true);
  });
  it('is not offered once I am linked to my own player', () => {
    expect(canAddSelf({ ...me, ownPlayers: [player('p1')] }, [])).toBe(false);
  });
  it('is not offered while my own request is waiting', () => {
    expect(canAddSelf(me, [request({})])).toBe(false);
  });
  it.each([
    ['a request for my child', { relation: 'guardian' as const }],
    ['a declined request', { status: 'declined' as const }],
    ["someone else's request", { requestedBy: 'u2' }],
  ])('is still offered with %s', (_name, over) => {
    expect(canAddSelf(me, [request(over)])).toBe(true);
  });
  it('waits until my data has loaded', () => {
    expect(canAddSelf(undefined, [])).toBe(false);
    expect(canAddSelf(me, undefined)).toBe(false);
  });
});

describe('playerOptions', () => {
  const kid = player('kid', { firstName: '小明', lastName: '王' });
  const taken = player('taken', { firstName: 'Tom', lastName: 'Lee', userId: 'u2' });
  const me = { ownPlayers: [] as Player[], children: [kid] };

  it('marks a player who already has an account as linked when I look for myself', () => {
    expect(playerOptions([kid, taken], me, 'self', '').map((o) => [o.player.id, o.linked])).toEqual(expect.arrayContaining([['kid', false], ['taken', true]]));
  });
  it('marks only my own children as linked when I add a child', () => {
    expect(playerOptions([kid, taken], me, 'guardian', '').map((o) => [o.player.id, o.linked])).toEqual(expect.arrayContaining([['kid', true], ['taken', false]]));
  });
  it('marks myself as linked when I add a child', () => {
    expect(playerOptions([taken], { ownPlayers: [taken], children: [] }, 'guardian', '')[0].linked).toBe(true);
  });
  it('lists a player on several teams once', () => {
    expect(playerOptions([taken, { ...taken, teamId: 't2' }], me, 'self', '')).toHaveLength(1);
  });
  it.each([['tom'], ['LEE'], ['tom lee'], [' lee tom ']])('finds Tom Lee by "%s"', (q) => {
    expect(playerOptions([kid, taken], me, 'self', q).map((o) => o.player.id)).toEqual(['taken']);
  });
  it('finds a Chinese name typed surname first without a space', () => {
    expect(playerOptions([kid, taken], me, 'self', '王小明').map((o) => o.player.id)).toEqual(['kid']);
  });
});

describe('accountErrorKey', () => {
  it('explains the last admin error in Traditional Chinese', () => {
    const key = accountErrorKey('last admin');
    expect(key).toBe('me.deleteLastAdmin');
    expect(zhHant.me.deleteLastAdmin).toBe('你是這個俱樂部唯一的管理員，請先把管理員交給別人。');
  });
  it('leaves other errors alone', () => {
    expect(accountErrorKey('network down')).toBeNull();
  });
});

describe('childErrorKey', () => {
  it.each([
    ['team archived', 'requests.teamArchived'],
    ['requester left', 'requests.requesterLeft'],
    ['already decided', 'requests.alreadyDecided'],
    ['already linked', 'addChild.alreadyLinked'],
    ['not on team', 'addChild.notOnTeam'],
    ['player taken', 'addChild.playerTaken'],
    ['already player', 'addChild.alreadyPlayer'],
    ['self pending', 'addChild.selfPending'],
    ['not in club', 'addChild.notInClub'],
    ['not linked', 'requests.notLinked'],
    ['already on team', 'join.alreadyOnTeam'],
  ])('translates %s', (msg, key) => {
    expect(childErrorKey(msg)).toBe(key);
  });
  it('leaves other errors alone', () => {
    expect(childErrorKey('boom')).toBeNull();
  });
});
