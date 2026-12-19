// 依登入狀態、個人名稱、是否已有俱樂部，決定目前頁面該不該換
export const PUBLIC_PATHS = ['/sign-in', '/auth-callback'];
// 登入流程的頁面：流程完成後回到登入前要去的地方
export const ENTRY_PATHS = ['/sign-in', '/auth-callback', '/profile-name'];
// 還沒有俱樂部時能留的頁面
export const NO_CLUB_PATHS = ['/welcome', '/create-club', '/join', '/scan'];

export type RouteDecision = { kind: 'stay' } | { kind: 'signIn' } | { kind: 'returnTo' } | { kind: 'go'; to: string };

export function decideRoute(s: { signedIn: boolean; hasProfile: boolean; hasClubs: boolean; pathname: string }): RouteDecision {
  if (!s.signedIn) return PUBLIC_PATHS.includes(s.pathname) ? { kind: 'stay' } : { kind: 'signIn' };
  if (!s.hasProfile) return s.pathname === '/profile-name' ? { kind: 'stay' } : { kind: 'go', to: '/profile-name' };
  if (ENTRY_PATHS.includes(s.pathname)) return { kind: 'returnTo' };
  if (!s.hasClubs && !NO_CLUB_PATHS.includes(s.pathname)) return { kind: 'go', to: '/welcome' };
  return { kind: 'stay' };
}
