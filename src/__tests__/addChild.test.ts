import zhHant from '@/i18n/locales/zh-Hant.json';
import { accountErrorKey, childErrorKey, childRequestInput } from '@/lib/children';

describe('childRequestInput', () => {
  const base = { teamId: 't1', mode: 'pick' as const, playerId: null, firstName: '', lastName: '' };

  it('sends a roster pick as the player id', () => {
    expect(childRequestInput({ ...base, playerId: 'p1' })).toEqual({ ok: true, value: { teamId: 't1', pick: { playerId: 'p1' } } });
  });
  it('asks to pick or type when nothing is chosen', () => {
    expect(childRequestInput(base)).toEqual({ ok: false, error: 'pickOrType' });
    expect(childRequestInput({ ...base, teamId: null, playerId: 'p1' })).toEqual({ ok: false, error: 'pickOrType' });
  });
  it('sends a typed name, trimmed', () => {
    expect(childRequestInput({ ...base, mode: 'type', firstName: ' 小明 ', lastName: ' 王 ' })).toEqual({
      ok: true,
      value: { teamId: 't1', pick: { firstName: '小明', lastName: '王' } },
    });
  });
  it('needs a first name when typing', () => {
    expect(childRequestInput({ ...base, mode: 'type', firstName: '  ', lastName: '王' })).toEqual({ ok: false, error: 'nameRequired' });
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
  ])('translates %s', (msg, key) => {
    expect(childErrorKey(msg)).toBe(key);
  });
  it('leaves other errors alone', () => {
    expect(childErrorKey('boom')).toBeNull();
  });
});
