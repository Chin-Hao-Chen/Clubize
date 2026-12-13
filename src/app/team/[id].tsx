import { Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { EventRow, openPlayer } from '@/components/domain';
import { Avatar, Badge, Card, Divider, Empty, ErrorView, Loading, Row, Screen, SectionHeader, T } from '@/components/ui';
import { useEvents, usePlayers, useTeam } from '@/data/queries';
import { useLang } from '@/i18n/useLang';

export default function TeamScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, L } = useLang();
  const team = useTeam(id);
  const players = usePlayers(id);
  const from = new Date(new Date().setMinutes(0, 0, 0)).toISOString();
  const events = useEvents({ kind: 'team', teamId: id }, { from, limit: 3 });

  if (team.isLoading) return <Loading />;
  if (team.error) return <ErrorView error={team.error} onRetry={team.refetch} />;
  const tm = team.data!;

  return (
    <Screen onRefresh={() => { players.refetch(); events.refetch(); }}>
      <Stack.Screen options={{ title: L(tm.name) }} />
      <Card>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <Badge text={tm.abbr} size={56} />
          <View style={{ flex: 1 }}>
            <T variant="title">{L(tm.name)}</T>
            <T variant="small">{`${t('team.players', { count: tm.playerCount })} · ${t('team.record', { w: tm.wins, l: tm.losses })}`}</T>
          </View>
        </View>
        {tm.headCoach ? <T variant="small">{t('team.headCoach', { name: tm.headCoach })}</T> : null}
      </Card>

      <Card>
        <SectionHeader title={t('team.schedule')} />
        {events.data?.length ? events.data.map((e) => <EventRow key={e.id} event={e} />) : <Empty text={t('schedule.empty')} />}
      </Card>

      <Card>
        <SectionHeader title={t('team.roster')} />
        {players.data?.map((p, i) => (
          <View key={p.id}>
            {i > 0 ? <Divider /> : null}
            <Row
              left={<Avatar url={p.photoStatus === 'approved' ? p.photoUrl : null} text={p.jerseyNumber ?? '–'} />}
              title={`${p.firstName} ${p.lastName}`}
              subtitle={p.position ? t(`positions.${p.position}`) : undefined}
              onPress={() => openPlayer(p.id)}
            />
          </View>
        ))}
      </Card>

      <T variant="small" style={{ textAlign: 'center' }}>{t('team.shopSoon')}</T>
    </Screen>
  );
}
