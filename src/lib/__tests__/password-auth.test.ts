const mockAuth = {
  signInWithPassword: jest.fn(),
  signUp: jest.fn(),
  verifyOtp: jest.fn(),
  resend: jest.fn(),
  resetPasswordForEmail: jest.fn(),
  updateUser: jest.fn(),
};
jest.mock('@/lib/supabase', () => ({ supabase: { get auth() { return mockAuth; } } }));

// eslint-disable-next-line import/first -- 要在 jest.mock 之後載入
import {
  confirmSignUp,
  passwordProblem,
  resendSignUpCode,
  resetPassword,
  sendResetCode,
  signInWithPassword,
  signUp,
} from '@/lib/password-auth';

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

test('密碼登入：帳號未驗證時重寄驗證碼並回 needsCode', async () => {
  mockAuth.signInWithPassword.mockResolvedValue({ data: {}, error: { message: 'Email not confirmed' } });
  await expect(signInWithPassword('ann@x.com', 'pw123456')).resolves.toBe('needsCode');
  expect(mockAuth.resend).toHaveBeenCalledWith({ type: 'signup', email: 'ann@x.com' });
});

test('密碼登入：其他錯誤丟出', async () => {
  mockAuth.signInWithPassword.mockResolvedValue({ data: {}, error: { message: 'Invalid login credentials', status: 400 } });
  await expect(signInWithPassword('ann@x.com', 'bad')).rejects.toMatchObject({ message: 'Invalid login credentials' });
});

test('註冊：沒有 session 時要輸入驗證碼', async () => {
  mockAuth.signUp.mockResolvedValue({ data: { session: null, user: {} }, error: null });
  await expect(signUp(' Ann@X.com', 'pw123456')).resolves.toBe('needsCode');
  expect(mockAuth.signUp).toHaveBeenCalledWith({ email: 'ann@x.com', password: 'pw123456' });
});

test('註冊：已直接登入時回 signedIn', async () => {
  mockAuth.signUp.mockResolvedValue({ data: { session: { access_token: 't' } }, error: null });
  await expect(signUp('ann@x.com', 'pw123456')).resolves.toBe('signedIn');
});

test('註冊錯誤丟出', async () => {
  mockAuth.signUp.mockResolvedValue({ data: {}, error: { message: 'Password should be at least 8 characters' } });
  await expect(signUp('ann@x.com', 'pw')).rejects.toMatchObject({ message: 'Password should be at least 8 characters' });
});

test('確認註冊與重寄驗證碼', async () => {
  await confirmSignUp('Ann@x.com', '123456');
  expect(mockAuth.verifyOtp).toHaveBeenCalledWith({ email: 'ann@x.com', token: '123456', type: 'signup' });
  await resendSignUpCode('Ann@x.com');
  expect(mockAuth.resend).toHaveBeenCalledWith({ type: 'signup', email: 'ann@x.com' });
});

test('確認註冊失敗丟出', async () => {
  mockAuth.verifyOtp.mockResolvedValue({ data: {}, error: { message: 'Token has expired or is invalid' } });
  await expect(confirmSignUp('ann@x.com', '000000')).rejects.toMatchObject({ message: 'Token has expired or is invalid' });
});

test('寄送重設密碼驗證碼', async () => {
  await sendResetCode(' Ann@x.com ');
  expect(mockAuth.resetPasswordForEmail).toHaveBeenCalledWith('ann@x.com');
});

test('重設密碼：先驗證碼再更新密碼', async () => {
  await resetPassword('Ann@x.com', '123456', 'newpass99');
  expect(mockAuth.verifyOtp).toHaveBeenCalledWith({ email: 'ann@x.com', token: '123456', type: 'recovery' });
  expect(mockAuth.updateUser).toHaveBeenCalledWith({ password: 'newpass99' });
});

test('重設密碼：驗證碼錯誤時不更新密碼', async () => {
  mockAuth.verifyOtp.mockResolvedValue({ data: {}, error: { message: 'Token has expired or is invalid' } });
  await expect(resetPassword('ann@x.com', '000000', 'newpass99')).rejects.toMatchObject({ message: 'Token has expired or is invalid' });
  expect(mockAuth.updateUser).not.toHaveBeenCalled();
});

test('重設密碼：更新失敗丟出', async () => {
  mockAuth.updateUser.mockResolvedValue({ data: {}, error: { message: 'New password should be different from the old password.' } });
  await expect(resetPassword('ann@x.com', '123456', 'samepass1')).rejects.toMatchObject({ message: 'New password should be different from the old password.' });
});
