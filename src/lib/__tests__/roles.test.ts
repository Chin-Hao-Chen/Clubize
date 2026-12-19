import { lookup } from '@/i18n/lookup';
import { canCoach, canManage, ROLES, roleKey } from '@/lib/roles';

test('roles', () => {
  expect(lookup('de', roleKey('player'))).toBe('Spieler');
  expect(lookup('fr', roleKey('admin'))).toBe('Administrateur');
  expect(lookup('zh-Hant', roleKey('staff'))).toBe('教練／職員');
  expect(ROLES).toEqual(['admin', 'staff', 'player', 'parent']);
  expect(canManage('admin')).toBe(true);
  expect(canManage('staff')).toBe(false);
  expect(canManage('player')).toBe(false);
  expect(canManage('parent')).toBe(false);
});

test('canCoach', () => {
  expect(canCoach('admin')).toBe(true);
  expect(canCoach('staff')).toBe(true);
  expect(canCoach('player')).toBe(false);
  expect(canCoach('parent')).toBe(false);
  expect(canCoach(null)).toBe(false);
});
