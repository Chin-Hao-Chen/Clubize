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
  expect(friendlyError({ message: 'Invalid login credentials', status: 400 })).toBe('errors.badLogin');
  expect(friendlyError({ message: 'Password should be at least 8 characters.' })).toBe('errors.passwordShort');
  expect(friendlyError({ message: 'User already registered' })).toBe('errors.alreadyRegistered');
  expect(friendlyError({ message: 'New password should be different from the old password.' })).toBe('errors.samePassword');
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

test('新登入錯誤四種語言都有', () => {
  for (const lang of ['en', 'fr', 'de', 'zh-Hant'] as const) {
    for (const k of ['badLogin', 'passwordShort', 'passwordMismatch', 'alreadyRegistered', 'samePassword']) {
      expect(lookup(lang, `errors.${k}`)).not.toBe(`errors.${k}`);
    }
  }
});

test('更換 Email 時對方已使用同一個 Email', () => {
  expect(friendlyError({ message: 'A user with this email address has already been registered', status: 422 })).toBe('errors.alreadyRegistered');
});
