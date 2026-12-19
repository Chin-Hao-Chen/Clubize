import { lookup } from '@/i18n/lookup';
import { canManage, roleKey } from '@/lib/roles';

test('roles', () => {
  expect(lookup('de', roleKey('player'))).toBe('Spieler');
  expect(lookup('fr', roleKey('admin'))).toBe('Administrateur');
  expect(canManage('admin')).toBe(true);
  expect(canManage('player')).toBe(false);
  expect(canManage('parent')).toBe(false);
});
