export type Role = 'admin' | 'staff' | 'player' | 'parent';
export const ROLES: Role[] = ['admin', 'staff', 'player', 'parent'];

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
