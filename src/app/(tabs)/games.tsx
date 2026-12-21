import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { View } from 'react-native';

import { Button, Card, Chip, Divider, Empty, ErrorView, Loading, Row, Screen, SectionHeader } from '@/components/ui';
import { useGames, useMe, useTeams } from '@/data/queries';
import type { GameListItem } from '@/data/types';
import { useLang } from '@/i18n/useLang';
import { formatDayMonth, formatTime } from '@/lib/dates';
import { groupGames } from '@/lib/games-list';
import { canCoach } from '@/lib/roles';

/** 比賽分頁：進行中、即將開始、已結束；教練可以新增比賽（從行程建立）。 */
export default function GamesScreen() {
  const { t2, lang } = useLang();
  const games = useGames();
  const teams = useTeams();
  const me = useMe();
  // 從比賽頁回來時重新讀取（比賽可能剛開始或剛結束）
  const { refetch } = games;
  useFocusEffect(useCallback(() => void refetch(), [refetch]));

  if (games.isLoading || teams.isLoading) return <Loading />;
  if (games.error) return <ErrorView error={games.error} onRetry={games.refetch} />;

  const hasTeams = (teams.data ?? []).some((x) => !x.archived);
  const groups = groupGames(games.data ?? []);
  const titles = { live: t2('games.live'), scheduled: t2('games.upcoming'), final: t2('games.finished') };

  const row = (g: GameListItem) => (
    <Row
      title={t2('games.vs', { away: g.awayName, home: g.homeName })}
      subtitle={[g.kind === 'official' ? t2('games.official') : t2('games.friendly'), g.competition, `${formatDayMonth(g.startsAt, lang)} ${formatTime(g.startsAt, lang)}`].filter(Boolean).join(' · ')}
      right={g.status === 'live' ? <Chip label={t2('games.live')} tone="orange" /> : g.score ? <Chip label={`${g.score[0]} : ${g.score[1]}`} /> : undefined}
      onPress={() => router.push({ pathname: '/game/[id]', params: { id: g.id } })}
    />
  );

  return (
    <Screen onRefresh={() => games.refetch()}>
      {canCoach(me.data?.role) && hasTeams ? (
        <Button label={t2('games.create')} icon="add" onPress={() => router.push({ pathname: '/event/edit', params: { kind: 'game' } })} />
      ) : null}
      {!hasTeams ? (
        <Card>
          <Empty text={t2('games.needTeam')} />
        </Card>
      ) : !games.data?.length ? (
        <Card>
          <Empty text={t2('games.none')} />
        </Card>
      ) : null}
      {(['live', 'scheduled', 'final'] as const).map((s) =>
        groups[s].length ? (
          <Card key={s}>
            <SectionHeader title={titles[s]} />
            {groups[s].map((g, i) => (
              <View key={g.id}>
                {i > 0 ? <Divider /> : null}
                {row(g)}
              </View>
            ))}
          </Card>
        ) : null,
      )}
    </Screen>
  );
}
