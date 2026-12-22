import type { GameListItem } from '@/data/types';
import type { LiveSnapshot } from '@/lib/scoring/engine';

const STALE_MS = 24 * 60 * 60 * 1000;

/** 首頁要顯示的進行中比賽：自己球隊的在前，其次依開賽時間；開賽超過 24 小時的當作忘了按結束，不顯示。 */
export function liveGames(list: GameListItem[], myTeamIds: string[], now: Date): GameListItem[] {
  const mine = (g: GameListItem) => (myTeamIds.includes(g.homeTeamId) || myTeamIds.includes(g.awayTeamId) ? 0 : 1);
  return list
    .filter((g) => g.status === 'live' && now.getTime() - new Date(g.startsAt).getTime() <= STALE_MS)
    .sort((a, b) => mine(a) - mine(b) || a.startsAt.localeCompare(b.startsAt));
}

/** 一行局況，例如「4 局下 · 1 出局 · 一、三壘有人」。 */
export function liveSituation(snap: LiveSnapshot, t: (key: string, params?: Record<string, string | number>) => string): string {
  const bases = snap.bases.map((on, i) => (on ? i + 1 : '')).join('');
  return [t(snap.top ? 'score.top' : 'score.bottom', { n: snap.inning }), t(`games.situation.o${snap.outs}`), t(`games.situation.b${bases}`)].join(' · ');
}
