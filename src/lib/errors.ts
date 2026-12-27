// 把 Supabase 或資料庫函式的錯誤換成 i18n key；不認得的錯誤原樣回傳
export function friendlyError(err: { message: string; status?: number }): string {
  const msg = err.message.toLowerCase();
  if (msg.includes('invite invalid')) return 'errors.inviteInvalid';
  if (msg.includes('too many attempts')) return 'errors.tooManyAttempts';
  if (msg.includes('last admin')) return 'errors.lastAdmin';
  if (msg.includes('not admin')) return 'errors.notAdmin';
  if (msg.includes('already linked')) return 'errors.alreadyLinked';
  if (msg.includes('not member')) return 'errors.notMember';
  if (msg.includes('not coach')) return 'errors.notCoach';
  if (msg.includes('invalid login credentials')) return 'errors.badLogin';
  if (msg.includes('password should be at least')) return 'errors.passwordShort';
  if (msg.includes('already registered') || msg.includes('already been registered')) return 'errors.alreadyRegistered';
  if (msg.includes('should be different from the old password')) return 'errors.samePassword';
  if (err.status === 429 || msg.includes('rate limit') || msg.includes('security purposes')) return 'errors.rateLimit';
  if (msg.includes('expired') || (msg.includes('invalid') && msg.includes('token'))) return 'errors.badCode';
  if (msg.includes('failed to fetch') || msg.includes('network request failed')) return 'errors.network';
  if (msg.includes('row-level security') || msg.includes('not allowed') || msg.includes('permission denied')) return 'errors.permission';
  if (msg.includes('duplicate key')) return 'errors.duplicate';
  return err.message;
}
