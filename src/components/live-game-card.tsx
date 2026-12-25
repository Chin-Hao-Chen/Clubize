import { useQueryClient } from '@tanstack/react-query';
import { router, useIsFocused } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card, Chip, T } from '@/components/ui';
import { useRepo } from '@/data/DataProvider';
import { useLiveGames, useMe, useTeams } from '@/data/queries';
import { myPlayers, type GameListItem } from '@/data/types';
import { useLang } from '@/i18n/useLang';
import { liveGames, liveSituation } from '@/lib/live-games';
import { useGameFeed } from '@/lib/scoring/data';
import { snapshot, type GameState } from '@/lib/scoring/engine';
import { watchClubGames } from '@/lib/scoring/feed-channel';
import { supabase } from '@/lib/supabase';

/** 首頁最上方：每場進行中的比賽一張比分卡；沒有比賽時不顯示。離開首頁時停止更新；`pulls` 改變（下拉更新）時重讀。 */
export function LiveGames({ pulls }: { pulls: number }) {
  const focused = useIsFocused();
  const client = useQueryClient();
  const { scope } = useRepo();
  const { data } = useLiveGames();
  const teams = useTeams();
  const me = useMe();
  const teamIds = (teams.data ?? []).map((x) => x.id).join(',');

  // 比賽開始或結束時重新讀取清單
  useEffect(() => {
    if (!focused || !teamIds) return;
    const refetch = () => void client.invalidateQueries({ queryKey: [scope, 'liveGames'] });
    refetch();
    return watchClubGames(supabase, teamIds.split(','), refetch);
  }, [focused, teamIds, client, scope, pulls]);

  const mine = me.data ? myPlayers(me.data).flatMap((p) => p.teamIds) : [];
  return liveGames(data ?? [], mine, new Date()).map((g) => <LiveGameCard key={g.id} game={g} active={focused} pulls={pulls} />);
}

function LiveGameCard({ game, active, pulls }: { game: GameListItem; active: boolean; pulls: number }) {
  const { t2 } = useLang();
  const { clubId } = useRepo();
  const { state, reload } = useGameFeed(game.id, clubId, { batter: (n) => t2('games.batter', { n }), pitcher: (n) => t2('games.pitcher', { n }) }, active);
  useEffect(() => {
    if (pulls) void reload();
  }, [pulls, reload]);
  return <LiveGameCardView game={game} state={state} onPress={() => router.push({ pathname: '/game/[id]', params: { id: game.id } })} />;
}

/** 比分卡：客隊在左、主隊在右。`state` 是 null 表示還沒有比分（名單還沒排好，或只有對方在記分）。 */
export function LiveGameCardView({ game, state, onPress }: { game: GameListItem; state: GameState | null; onPress: () => void }) {
  const { t2 } = useLang();
  const status = state?.over ? t2('gameStatus.final') : t2('games.live');
  const situation = state && !state.over ? liveSituation(snapshot(state), t2) : null;
  const names = [game.awayName, game.homeName];
  const label = [status, ...names.map((n, i) => (state ? `${n} ${state.score[i]}` : n)), situation].filter(Boolean).join(', ');
  const team = (side: 0 | 1) => (
    <View style={styles.team}>
      <T variant="caption">{t2(side === 0 ? 'score.away' : 'score.home')}</T>
      {/* 隊名最多兩行，固定高度讓兩邊的比分對齊 */}
      <View style={styles.name}>
        <T variant="bodyStrong" numberOfLines={2} style={styles.center}>
          {names[side]}
        </T>
      </View>
      {state ? (
        <T variant="title" style={styles.score}>
          {state.score[side]}
        </T>
      ) : null}
    </View>
  );
  return (
    <Card onPress={onPress} accessibilityLabel={label}>
      <View style={styles.head}>
        <Chip label={status} tone={state?.over ? 'neutral' : 'orange'} />
        <T variant="caption" numberOfLines={1} style={styles.meta}>
          {[t2(game.kind === 'official' ? 'games.official' : 'games.friendly'), game.competition].filter(Boolean).join(' · ')}
        </T>
      </View>
      <View style={styles.teams}>
        {team(0)}
        {/* 跟比分（沒有比分時跟隊名）同一條線 */}
        <T variant="heading" style={[styles.middle, { lineHeight: state ? 50 : 44 }]}>
          {state && !state.over ? `${state.inning} ${state.top ? '▲' : '▼'}` : state ? '–' : 'vs'}
        </T>
        {team(1)}
      </View>
      {situation ? (
        <T variant="small" style={styles.center}>
          {situation}
        </T>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  meta: { flexShrink: 1 },
  teams: { flexDirection: 'row', alignItems: 'flex-end' },
  team: { flex: 1, alignItems: 'center', gap: 2 },
  name: { height: 44, justifyContent: 'center' },
  center: { textAlign: 'center' },
  middle: { width: 64, textAlign: 'center' },
  score: { fontSize: 44, lineHeight: 50, fontWeight: '800', fontVariant: ['tabular-nums'] },
});
