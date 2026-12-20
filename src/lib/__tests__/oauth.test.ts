const mockSignInWithOAuth = jest.fn();
const mockSetSession = jest.fn();
const mockOpenAuthSessionAsync = jest.fn();

jest.mock('@/lib/supabase', () => ({ supabase: { auth: { signInWithOAuth: (...a: unknown[]) => mockSignInWithOAuth(...a), setSession: (...a: unknown[]) => mockSetSession(...a), exchangeCodeForSession: jest.fn(), verifyOtp: jest.fn() } } }));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: (...a: unknown[]) => mockOpenAuthSessionAsync(...a), maybeCompleteAuthSession: jest.fn() }));
jest.mock('expo-linking', () => ({ createURL: () => 'exp://x/--/auth-callback', getInitialURL: jest.fn(), addEventListener: jest.fn() }));

// eslint-disable-next-line import/first -- 要在 jest.mock 之後載入
import { OAUTH_REDIRECT, signInWithGoogle } from '@/lib/oauth';

beforeEach(() => jest.clearAllMocks());

test('用 clubize:// 當回傳網址（在允許清單上，Expo Go 也能由登入視窗接住）', async () => {
  mockSignInWithOAuth.mockResolvedValue({ data: { url: 'https://auth/authorize' }, error: null });
  mockOpenAuthSessionAsync.mockResolvedValue({ type: 'success', url: `${OAUTH_REDIRECT}#access_token=A&refresh_token=R` });
  mockSetSession.mockResolvedValue({ error: null });
  await expect(signInWithGoogle()).resolves.toBe('ok');
  expect(mockSignInWithOAuth).toHaveBeenCalledWith({ provider: 'google', options: { redirectTo: OAUTH_REDIRECT, skipBrowserRedirect: true } });
  expect(mockOpenAuthSessionAsync).toHaveBeenCalledWith('https://auth/authorize', OAUTH_REDIRECT);
  expect(mockSetSession).toHaveBeenCalledWith({ access_token: 'A', refresh_token: 'R' });
  expect(OAUTH_REDIRECT).toBe('clubize://auth-callback');
});

test('使用者關掉登入視窗', async () => {
  mockSignInWithOAuth.mockResolvedValue({ data: { url: 'https://auth/authorize' }, error: null });
  mockOpenAuthSessionAsync.mockResolvedValue({ type: 'cancel' });
  await expect(signInWithGoogle()).resolves.toBe('cancelled');
  expect(mockSetSession).not.toHaveBeenCalled();
});

test('Supabase 回錯誤時丟出', async () => {
  mockSignInWithOAuth.mockResolvedValue({ data: { url: null }, error: { message: 'Unsupported provider' } });
  await expect(signInWithGoogle()).rejects.toThrow('Unsupported provider');
});
