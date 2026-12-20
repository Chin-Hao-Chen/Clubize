import { lookup } from '@/i18n/lookup';
import { canCoach, canManage, ROLES, roleKey } from '@/lib/roles';

test('roles', () => {
  expect(lookup('de', roleKey('member'))).toBe('Mitglied');
  expect(lookup('fr', roleKey('admin'))).toBe('Administrateur');
  expect(lookup('zh-Hant', roleKey('staff'))).toBe('教練／職員');
  expect(lookup('zh-Hant', roleKey('member'))).toBe('成員');
  expect(ROLES).toEqual(['admin', 'staff', 'member']);
  expect(canManage('admin')).toBe(true);
  expect(canManage('staff')).toBe(false);
  expect(canManage('member')).toBe(false);
});

test('canCoach', () => {
  expect(canCoach('admin')).toBe(true);
  expect(canCoach('staff')).toBe(true);
  expect(canCoach('member')).toBe(false);
  expect(canCoach(null)).toBe(false);
});
