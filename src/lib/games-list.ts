import type { GameListItem } from '@/data/types';
import { GAME_LIST_SELECT, type GameRow } from '@/lib/scoring/game-row';

export { GAME_LIST_SELECT };
export type GameListRow = GameRow & { records: { status: string; home_score: number | null; away_score: number | null }[] };

// 比賽列表的一列：正式比分優先，其次是已完成的記錄；有任何記錄完成就算已結束
export function toGameListItem(g: GameListRow): GameListItem {
  const rec = g.records.find((r) => r.status === 'final');
  const final = g.status === 'final' || !!rec;
  const score: [number, number] | null =
    g.home_score !== null && g.away_score !== null ? [g.away_score, g.home_score] : rec && rec.away_score !== null && rec.home_score !== null ? [rec.away_score, rec.home_score] : null;
  return {
    id: g.id,
    status: final ? 'final' : g.status === 'live' ? 'live' : 'scheduled',
    kind: g.kind,
    competition: g.competition,
    startsAt: g.starts_at,
    homeTeamId: g.home_team_id,
    awayTeamId: g.away_team_id,
    awayName: g.away?.name ?? '?',
    homeName: g.home?.name ?? '?',
    score,
  };
}

// 比賽分頁：進行中、即將開始（最近的在前）、已結束（最新的在前）
export function groupGames(list: GameListItem[]): { live: GameListItem[]; scheduled: GameListItem[]; final: GameListItem[] } {
  const by = (s: GameListItem['status']) => list.filter((g) => g.status === s);
  return {
    live: by('live'),
    scheduled: by('scheduled').sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
    final: by('final').sort((a, b) => b.startsAt.localeCompare(a.startsAt)),
  };
}
