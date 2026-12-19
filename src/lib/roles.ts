export type Role = 'admin' | 'player' | 'parent';
export const ROLES: Role[] = ['admin', 'player', 'parent'];

export function roleKey(role: Role): string {
  return `roles.${role}`;
}

export function canManage(role: Role | null | undefined): boolean {
  return role === 'admin';
}
