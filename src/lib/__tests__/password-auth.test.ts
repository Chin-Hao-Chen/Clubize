const mockAuth = {
  signInWithPassword: jest.fn(),
  signUp: jest.fn(),
  verifyOtp: jest.fn(),
  resend: jest.fn(),
  resetPasswordForEmail: jest.fn(),
  updateUser: jest.fn(),
};
jest.mock('@/lib/auth-link', () => ({ authRedirectUrl: 'exp://x/--/auth-callback' }));
jest.mock('@/lib/supabase', () => ({ supabase: { get auth() { return mockAuth; } } }));

// eslint-disable-next-line import/first -- 要在 jest.mock 之後載入
import { changeEmail, emailProblem, passwordProblem, resendConfirmation, sendResetLink, setNewPassword, signInWithPassword, signUp } from '@/lib/password-auth';

const ok = { data: {}, error: null };
beforeEach(() => {
  jest.clearAllMocks();
  Object.values(mockAuth).forEach((f) => f.mockResolvedValue(ok));
});

test('passwordProblem 擋下太短與不一致', () => {
  expect(passwordProblem('1234567')).toBe('errors.passwordShort');
  expect(passwordProblem('12345678', '12345679')).toBe('errors.passwordMismatch');
  expect(passwordProblem('12345678', '12345678')).toBeNull();
  expect(passwordProblem('12345678')).toBeNull();
});

test('密碼登入：email 會去空白轉小寫', async () => {
  await expect(signInWithPassword('  Ann@X.com ', 'pw123456')).resolves.toBe('signedIn');
  expect(mockAuth.signInWithPassword).toHaveBeenCalledWith({ email: 'ann@x.com', password: 'pw123456' });
});

test('密碼登入：帳號未驗證時重寄驗證信並回 needsConfirm', async () => {
  mockAuth.signInWithPassword.mockResolvedValue({ data: {}, error: { message: 'Email not confirmed' } });
  await expect(signInWithPassword('ann@x.com', 'pw123456')).resolves.toBe('needsConfirm');
  expect(mockAuth.resend).toHaveBeenCalledWith({ type: 'signup', email: 'ann@x.com', options: { emailRedirectTo: 'exp://x/--/auth-callback' } });
});

test('密碼登入：其他錯誤丟出', async () => {
  mockAuth.signInWithPassword.mockResolvedValue({ data: {}, error: { message: 'Invalid login credentials', status: 400 } });
  await expect(signInWithPassword('ann@x.com', 'bad')).rejects.toMatchObject({ message: 'Invalid login credentials' });
});

test('註冊：沒有 session 時要先去點驗證信', async () => {
  mockAuth.signUp.mockResolvedValue({ data: { session: null, user: {} }, error: null });
  await expect(signUp(' Ann@X.com', 'pw123456')).resolves.toBe('needsConfirm');
  expect(mockAuth.signUp).toHaveBeenCalledWith({ email: 'ann@x.com', password: 'pw123456', options: { emailRedirectTo: 'exp://x/--/auth-callback' } });
});

test('註冊：已直接登入時回 signedIn', async () => {
  mockAuth.signUp.mockResolvedValue({ data: { session: { access_token: 't' } }, error: null });
  await expect(signUp('ann@x.com', 'pw123456')).resolves.toBe('signedIn');
});

test('註冊錯誤丟出', async () => {
  mockAuth.signUp.mockResolvedValue({ data: {}, error: { message: 'Password should be at least 8 characters' } });
  await expect(signUp('ann@x.com', 'pw')).rejects.toMatchObject({ message: 'Password should be at least 8 characters' });
});

test('重寄驗證信', async () => {
  await resendConfirmation('Ann@x.com');
  expect(mockAuth.resend).toHaveBeenCalledWith({ type: 'signup', email: 'ann@x.com', options: { emailRedirectTo: 'exp://x/--/auth-callback' } });
});

test('寄送重設密碼信', async () => {
  await sendResetLink(' Ann@x.com ');
  expect(mockAuth.resetPasswordForEmail).toHaveBeenCalledWith('ann@x.com', { redirectTo: 'exp://x/--/auth-callback' });
});

test('寄送重設密碼信失敗丟出', async () => {
  mockAuth.resetPasswordForEmail.mockResolvedValue({ data: {}, error: { message: 'rate limit', status: 429 } });
  await expect(sendResetLink('ann@x.com')).rejects.toMatchObject({ status: 429 });
});

test('設定新密碼', async () => {
  await setNewPassword('newpass99');
  expect(mockAuth.updateUser).toHaveBeenCalledWith({ password: 'newpass99' });
});

test('設定新密碼失敗丟出', async () => {
  mockAuth.updateUser.mockResolvedValue({ data: {}, error: { message: 'New password should be different from the old password.' } });
  await expect(setNewPassword('samepass1')).rejects.toMatchObject({ message: 'New password should be different from the old password.' });
});

test('emailProblem 擋下格式不對與沒有改變的 Email', () => {
  expect(emailProblem('ann', 'old@x.com')).toBe('errors.emailInvalid');
  expect(emailProblem('ann@x', 'old@x.com')).toBe('errors.emailInvalid');
  expect(emailProblem(' Old@X.com ', 'old@x.com')).toBe('errors.sameEmail');
  expect(emailProblem(' ann@x.com ', 'old@x.com')).toBeNull();
});

test('更換 Email：寄出確認信，連結回到 App', async () => {
  await changeEmail(' Ann@X.com ');
  expect(mockAuth.updateUser).toHaveBeenCalledWith({ email: 'ann@x.com' }, { emailRedirectTo: 'exp://x/--/auth-callback' });
});

test('更換 Email 失敗丟出', async () => {
  mockAuth.updateUser.mockResolvedValue({ data: {}, error: { message: 'A user with this email address has already been registered', status: 422 } });
  await expect(changeEmail('ann@x.com')).rejects.toMatchObject({ status: 422 });
});
