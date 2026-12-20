import { supabase } from '@/lib/supabase';

// Email + 密碼登入。只有註冊與忘記密碼時才會寄 6 位數驗證碼。
export const MIN_PASSWORD = 8;

export type AuthOutcome = 'signedIn' | 'needsCode';

const norm = (email: string) => email.trim().toLowerCase();

function check(error: { message: string; status?: number } | null) {
  if (error) throw error;
}

// 送出前先在畫面上擋下，回傳 i18n key
export function passwordProblem(pw: string, confirm?: string): string | null {
  if (pw.length < MIN_PASSWORD) return 'errors.passwordShort';
  if (confirm !== undefined && confirm !== pw) return 'errors.passwordMismatch';
  return null;
}

export async function signInWithPassword(email: string, password: string): Promise<AuthOutcome> {
  const address = norm(email);
  const { error } = await supabase.auth.signInWithPassword({ email: address, password });
  // 註冊後還沒輸入驗證碼：重寄一次，讓他直接到輸入碼的畫面
  if (error && error.message.toLowerCase().includes('email not confirmed')) {
    await resendSignUpCode(address);
    return 'needsCode';
  }
  check(error);
  return 'signedIn';
}

export async function signUp(email: string, password: string): Promise<AuthOutcome> {
  const { data, error } = await supabase.auth.signUp({ email: norm(email), password });
  check(error);
  return data?.session ? 'signedIn' : 'needsCode';
}

export async function confirmSignUp(email: string, code: string): Promise<void> {
  const { error } = await supabase.auth.verifyOtp({ email: norm(email), token: code, type: 'signup' });
  check(error);
}

export async function resendSignUpCode(email: string): Promise<void> {
  const { error } = await supabase.auth.resend({ type: 'signup', email: norm(email) });
  check(error);
}

export async function sendResetCode(email: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(norm(email));
  check(error);
}

// 碼和新密碼一起送：驗證成功的瞬間就會登入並離開這頁，所以要接著馬上設定密碼
export async function resetPassword(email: string, code: string, newPassword: string): Promise<void> {
  const { error } = await supabase.auth.verifyOtp({ email: norm(email), token: code, type: 'recovery' });
  check(error);
  const { error: e2 } = await supabase.auth.updateUser({ password: newPassword });
  check(e2);
}
