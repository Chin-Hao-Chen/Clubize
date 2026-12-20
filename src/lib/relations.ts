// 成員與球員的關係：是不是某位球員本人、是哪些小孩的家長
export type LinkedPlayer = { id: string; name: string; user_id: string | null };
export type GuardianLink = { player_id: string; user_id: string };
export type Relations = { self: boolean; children: string[] };
type T = (key: string, params?: Record<string, string | number>) => string;

export function memberRelations(userId: string, players: LinkedPlayer[], guardians: GuardianLink[]): Relations {
  const mine = new Set(guardians.filter((g) => g.user_id === userId).map((g) => g.player_id));
  return {
    self: players.some((p) => p.user_id === userId),
    children: players.filter((p) => mine.has(p.id)).map((p) => p.name),
  };
}

// 名單副標題：「權限 · 職稱 · 球員 · 小明、小華的家長」
export function memberSubtitle(t: T, roleLabel: string, title: string | null, rel: Relations): string {
  const parts = [roleLabel];
  if (title) parts.push(title);
  if (rel.self) parts.push(t('links.self'));
  if (rel.children.length) parts.push(t('links.parentOf', { names: rel.children.join(t('links.sep')) }));
  return parts.join(' · ');
}
