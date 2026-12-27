import { POSITIONS } from '@/data/types';

/** 一人多守位：資料庫存成「P,SS」，第一個是主守位，最多 4 個。 */
export const MAX_POSITIONS = 4;

export const parsePositions = (s: string | null | undefined): string[] => (s ?? '').split(',').map((x) => x.trim()).filter(Boolean);

export const joinPositions = (list: string[]): string | null => list.join(',') || null;

/** 已經選滿時不再增加。 */
export const limitPositions = (prev: string[], next: string[]): string[] => (next.length > MAX_POSITIONS ? prev : next);

/** 可以選的守位；已存的守位不在清單裡（例如 DH）時也列出來，才能取消。 */
export const positionOptions = (saved: string | null): string[] => [...new Set<string>([...POSITIONS, ...parsePositions(saved)])];

export const positionsLabel = (s: string | null, name: (p: string) => string): string | null => parsePositions(s).map(name).join(' / ') || null;
