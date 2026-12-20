import { authRedirectUrl } from '@/lib/auth-link';
import { supabase } from '@/lib/supabase';

// Email + 密碼登入。只有註冊（驗證 email）與忘記密碼時才會寄信。
export const MIN_PASSWORD = 8;

export type AuthOutcome = 'signedIn' | 'needsConfirm';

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
  // 註冊後還沒點驗證信：重寄一次，畫面切到「請去收信」
  if (error && error.message.toLowerCase().includes('email not confirmed')) {
    await resendConfirmation(address);
    return 'needsConfirm';
  }
  check(error);
  return 'signedIn';
}

export async function signUp(email: string, password: string): Promise<AuthOutcome> {
  const { data, error } = await supabase.auth.signUp({ email: norm(email), password, options: { emailRedirectTo: authRedirectUrl } });
  check(error);
  return data?.session ? 'signedIn' : 'needsConfirm';
}

export async function resendConfirmation(email: string): Promise<void> {
  const { error } = await supabase.auth.resend({ type: 'signup', email: norm(email), options: { emailRedirectTo: authRedirectUrl } });
  check(error);
}

// 信裡的連結會帶回 App 並登入，接著由路由守門員帶到 /set-password
export async function sendResetLink(email: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(norm(email), { redirectTo: authRedirectUrl });
  check(error);
}

export async function setNewPassword(password: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password });
  check(error);
}
