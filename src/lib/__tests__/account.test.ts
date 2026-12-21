import { canChangePassword, signInMethods } from '@/lib/account';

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
