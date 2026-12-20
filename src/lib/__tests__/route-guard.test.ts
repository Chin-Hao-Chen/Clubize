import { decideRoute } from '@/lib/route-guard';

const base = { signedIn: true, hasProfile: true, hasClubs: true };

test('未登入：公開頁面留著，其他頁記住路徑後去登入', () => {
  expect(decideRoute({ ...base, signedIn: false, pathname: '/sign-in' })).toEqual({ kind: 'stay' });
  expect(decideRoute({ ...base, signedIn: false, pathname: '/auth-callback' })).toEqual({ kind: 'stay' });
  expect(decideRoute({ ...base, signedIn: false, pathname: '/join' })).toEqual({ kind: 'signIn' });
});

test('登入但沒有名稱：去填名稱', () => {
  expect(decideRoute({ ...base, hasProfile: false, pathname: '/sign-in' })).toEqual({ kind: 'go', to: '/profile-name' });
  expect(decideRoute({ ...base, hasProfile: false, pathname: '/profile-name' })).toEqual({ kind: 'stay' });
});

test('登入完成後從登入相關頁面回到原本要去的地方', () => {
  for (const pathname of ['/sign-in', '/auth-callback', '/profile-name'])
    expect(decideRoute({ ...base, hasClubs: false, pathname })).toEqual({ kind: 'returnTo' });
});

test('沒有俱樂部：只能留在建立／加入相關頁面', () => {
  expect(decideRoute({ ...base, hasClubs: false, pathname: '/' })).toEqual({ kind: 'go', to: '/welcome' });
  expect(decideRoute({ ...base, hasClubs: false, pathname: '/join' })).toEqual({ kind: 'stay' });
  expect(decideRoute({ ...base, hasClubs: false, pathname: '/scan' })).toEqual({ kind: 'stay' });
  expect(decideRoute({ ...base, pathname: '/club' })).toEqual({ kind: 'stay' });
});

test('用重設密碼連結登入後：先去設定新密碼', () => {
  expect(decideRoute({ ...base, recovering: true, pathname: '/' })).toEqual({ kind: 'go', to: '/set-password' });
  expect(decideRoute({ ...base, recovering: true, hasProfile: false, pathname: '/sign-in' })).toEqual({ kind: 'go', to: '/set-password' });
  expect(decideRoute({ ...base, recovering: true, pathname: '/set-password' })).toEqual({ kind: 'stay' });
});

test('設定完密碼後從 /set-password 回到原本要去的地方', () => {
  expect(decideRoute({ ...base, pathname: '/set-password' })).toEqual({ kind: 'returnTo' });
});
