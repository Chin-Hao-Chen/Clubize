import type { Member } from '@/data/types';
import { memberActions } from '@/lib/members';

const m = (userId: string, role: Member['role']): Member => ({ userId, name: userId, role, title: null, playerIds: [], childIds: [] });

describe('memberActions', () => {
  it('lets an admin change roles, remove and link members', () => {
    expect(memberActions(m('u2', 'member'), { userId: 'u1', role: 'admin' }, 1)).toMatchObject({ canChangeRole: true, canRemove: true, canLink: true });
  });

  it('keeps the last admin: no demotion and no removal', () => {
    expect(memberActions(m('u1', 'admin'), { userId: 'u1', role: 'admin' }, 1)).toMatchObject({ canChangeRole: false, canRemove: false });
    expect(memberActions(m('u1', 'admin'), { userId: 'u2', role: 'admin' }, 2)).toMatchObject({ canChangeRole: true, canRemove: true });
  });

  it('lets staff link players and parents but not change roles or remove', () => {
    expect(memberActions(m('u2', 'member'), { userId: 'u1', role: 'staff' }, 1)).toMatchObject({ canChangeRole: false, canRemove: false, canLink: true });
  });

  it('gives a plain member nothing', () => {
    expect(memberActions(m('u2', 'member'), { userId: 'u1', role: 'member' }, 1)).toMatchObject({ canChangeRole: false, canRemove: false, canLink: false });
  });
});

describe('memberActions lastAdmin', () => {
  const admin = { userId: 'a', name: 'A', role: 'admin' as const, title: null, playerIds: [], childIds: [] };
  it('flags the last admin so the screen can explain why the role is locked', () => {
    expect(memberActions(admin, { userId: 'a', role: 'admin' }, 1).lastAdmin).toBe(true);
    expect(memberActions(admin, { userId: 'a', role: 'admin' }, 2).lastAdmin).toBe(false);
  });
});
