import { lookup } from '@/i18n/lookup';
import { friendlyError } from '@/lib/errors';

test('friendlyError 對應 i18n key', () => {
  expect(friendlyError({ message: 'invite invalid' })).toBe('errors.inviteInvalid');
  expect(friendlyError({ message: 'last admin' })).toBe('errors.lastAdmin');
  expect(friendlyError({ message: 'not admin' })).toBe('errors.notAdmin');
  expect(friendlyError({ message: 'x', status: 429 })).toBe('errors.rateLimit');
  expect(friendlyError({ message: 'Token has expired or is invalid' })).toBe('errors.badCode');
  expect(friendlyError({ message: 'Failed to fetch' })).toBe('errors.network');
  expect(friendlyError({ message: 'new row violates row-level security policy' })).toBe('errors.permission');
  expect(friendlyError({ message: 'too many attempts' })).toBe('errors.tooManyAttempts');
  expect(friendlyError({ message: 'something else' })).toBe('something else');
});

test('英文錯誤文字', () => {
  expect(lookup('en', 'errors.inviteInvalid')).toBe('This invite code is invalid or has expired.');
  expect(lookup('en', 'errors.lastAdmin')).toBe('A club needs at least one admin.');
});

test('linking errors', () => {
  expect(friendlyError({ message: 'already linked' })).toBe('errors.alreadyLinked');
  expect(friendlyError({ message: 'not member' })).toBe('errors.notMember');
  expect(friendlyError({ message: 'not coach' })).toBe('errors.notCoach');
});
