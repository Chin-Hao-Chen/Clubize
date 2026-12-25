import { canEditShortName, parseShortName } from '@/lib/team-short-name';

describe('parseShortName', () => {
  it.each([['NLA', 'NLA'], [' 1lg ', '1LG'], ['u15', 'U15'], ['台北鷹', '台北鷹']])('把 %s 存成 %s', (raw, value) =>
    expect(parseShortName(raw)).toEqual({ ok: true, value }));
  it.each(['', '   '])('空白等於清空', (raw) => expect(parseShortName(raw)).toEqual({ ok: true, value: null }));
  it('超過 3 個字不行', () => expect(parseShortName('NLAB')).toEqual({ ok: false }));
  it('轉大寫後超過 3 個字也不行', () => expect(parseShortName('ßab')).toEqual({ ok: false }));
});

describe('canEditShortName', () => {
  it('管理員可以改任何一隊', () => expect(canEditShortName('admin', 'u1', [])).toBe(true));
  it('負責這隊的教練可以改', () => expect(canEditShortName('staff', 'u1', ['u1'])).toBe(true));
  it('沒負責這隊的教練不行', () => expect(canEditShortName('staff', 'u1', ['u2'])).toBe(false));
  it('一般成員不行', () => expect(canEditShortName('member', 'u1', ['u1'])).toBe(false));
  it('身分還沒載入時不行', () => expect(canEditShortName(undefined, undefined, [])).toBe(false));
});
