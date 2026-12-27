// 帳號的登入方式：從 Supabase 使用者的 app_metadata 判斷（providers；舊資料只有 provider）
export type SignInMethod = 'email' | 'google';

const ORDER: SignInMethod[] = ['email', 'google'];

type UserLike = { app_metadata?: { providers?: string[]; provider?: string } } | null | undefined;

export function signInMethods(user: UserLike): SignInMethod[] {
  const meta = user?.app_metadata;
  const list = meta?.providers ?? (meta?.provider ? [meta.provider] : []);
  return ORDER.filter((m) => list.includes(m));
}

// 用 email 登入的人才有密碼可以改
export const canChangePassword = (methods: SignInMethod[]) => methods.includes('email');

// 已申請更換、還沒點確認信的新 Email；確認前仍用舊的登入
export function pendingEmail(user: { email?: string; new_email?: string } | null | undefined): string | null {
  return user?.new_email && user.new_email !== user.email ? user.new_email : null;
}
