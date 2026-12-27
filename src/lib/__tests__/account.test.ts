import { canChangePassword, pendingEmail, signInMethods } from '@/lib/account';

test('從 app_metadata 判斷登入方式', () => {
  expect(signInMethods({ app_metadata: { providers: ['email'] } })).toEqual(['email']);
  expect(signInMethods({ app_metadata: { providers: ['google'] } })).toEqual(['google']);
  expect(signInMethods({ app_metadata: { providers: ['google', 'email'] } })).toEqual(['email', 'google']);
  expect(signInMethods({ app_metadata: { provider: 'email' } })).toEqual(['email']);
  expect(signInMethods({ app_metadata: { providers: ['github', 'google'] } })).toEqual(['google']);
  expect(signInMethods(null)).toEqual([]);
});

test('只有 email 登入的人才能修改密碼', () => {
  expect(canChangePassword(['google'])).toBe(false);
  expect(canChangePassword(['email', 'google'])).toBe(true);
  expect(canChangePassword([])).toBe(false);
});

test('還在等確認的新 Email', () => {
  expect(pendingEmail({ email: 'a@x.com', new_email: 'b@x.com' })).toBe('b@x.com');
  expect(pendingEmail({ email: 'b@x.com', new_email: 'b@x.com' })).toBeNull();
  expect(pendingEmail({ email: 'a@x.com', new_email: '' })).toBeNull();
  expect(pendingEmail({ email: 'a@x.com' })).toBeNull();
  expect(pendingEmail(null)).toBeNull();
});
