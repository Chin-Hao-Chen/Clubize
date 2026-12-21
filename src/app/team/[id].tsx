import { Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { EventRow, openPlayer } from '@/components/domain';
import { Avatar, Badge, Card, Divider, Empty, ErrorView, Loading, Row, Screen, SectionHeader, T } from '@/components/ui';
import { RequireRepo } from '@/data/DataProvider';
import { useEvents, usePlayers, useTeam } from '@/data/queries';
import { useLang } from '@/i18n/useLang';
import { logoInitial } from '@/lib/club-logo-initial';
import { upcomingRange } from '@/lib/dates';

/** 球隊頁：接下來 3 個活動與球員名單。 */
function TeamScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useLang();
  const team = useTeam(id);
  const players = usePlayers(id);
  const events = useEvents({ kind: 'team', teamId: id }, upcomingRange(new Date(), 60));

  if (team.isLoading) return <Loading />;
  if (team.error) return <ErrorView error={team.error} onRetry={team.refetch} />;
  const tm = team.data!;
  const upcoming = (events.data ?? []).slice(0, 3);

  return (
    <Screen onRefresh={() => { team.refetch(); players.refetch(); events.refetch(); }}>
      <Stack.Screen options={{ title: tm.name }} />
      <Card>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <Badge text={tm.shortName ?? logoInitial(tm.name)} size={56} />
          <View style={{ flex: 1 }}>
            <T variant="title">{tm.name}</T>
            <T variant="small">{t('team.players', { count: tm.playerCount })}</T>
          </View>
        </View>
      </Card>

      <Card>
        <SectionHeader title={t('team.schedule')} />
        {upcoming.length ? upcoming.map((e) => <EventRow key={e.id} event={e} />) : <Empty text={t('schedule.empty')} />}
      </Card>

      <Card>
        <SectionHeader title={t('team.roster')} />
        {players.isLoading ? (
          <Loading />
        ) : players.data?.length ? (
          players.data.map((p, i) => (
            <View key={p.id}>
              {i > 0 ? <Divider /> : null}
              <Row
                left={<Avatar url={null} text={p.jerseyNumber ?? logoInitial(p.firstName)} />}
                title={`${p.firstName} ${p.lastName}`.trim()}
                subtitle={p.position ? t(`positions.${p.position}`, { defaultValue: p.position }) : undefined}
                onPress={() => openPlayer(p.id)}
              />
            </View>
          ))
        ) : (
          <Empty text={t('common.comingSoon')} />
        )}
      </Card>
    </Screen>
  );
}

/** 還沒載入俱樂部時（冷啟動直接開這頁）先顯示載入中。 */
export default function TeamScreenRoute() {
  return (
    <RequireRepo fallback={<Loading />}>
      <TeamScreen />
    </RequireRepo>
  );
}
