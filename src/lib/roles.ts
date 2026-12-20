// 俱樂部身分只代表權限；球員本人與家長由綁定關係判斷（見 relations.ts）
export type Role = 'admin' | 'staff' | 'member';
export const ROLES: Role[] = ['admin', 'staff', 'member'];

export function roleKey(role: Role): string {
  return `roles.${role}`;
}

// 管理俱樂部（成員、邀請、名稱）：只有管理員
export function canManage(role: Role | null | undefined): boolean {
  return role === 'admin';
}

// 管理球隊日常（名單、行程、點名、記分）：管理員與教練／職員
export function canCoach(role: Role | null | undefined): boolean {
  return role === 'admin' || role === 'staff';
}
