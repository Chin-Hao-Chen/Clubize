import { Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { EventRow, openPlayer } from '@/components/domain';
import { Avatar, Badge, Card, Divider, Empty, ErrorView, Loading, Row, Screen, SectionHeader, T } from '@/components/ui';
import { useEvents, useJudoProgressList, usePermissions, usePlayers, useTeam } from '@/data/queries';
import { useLang } from '@/i18n/useLang';
import { avatarText, sportConfig } from '@/sports';
import { Belt, progressLabel, useGradeName } from '@/sports/judo/JudoPlayerSections';

export default function TeamScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, L } = useLang();
  const team = useTeam(id);
  const players = usePlayers(id);
  const from = new Date(new Date().setMinutes(0, 0, 0)).toISOString();
  const events = useEvents({ kind: 'team', teamId: id }, { from, limit: 3 });
  const isJudo = team.data?.sport === 'judo';
  const judo = useJudoProgressList(id, isJudo);
  const perms = usePermissions();
  const gradeName = useGradeName();

  if (team.isLoading) return <Loading />;
  if (team.error) return <ErrorView error={team.error} onRetry={team.refetch} />;
  const tm = team.data!;
  const sport = sportConfig(tm.sport);
  const isStaff = perms.canEditTeam(tm.id);
  const progress = new Map((judo.data ?? []).map((p) => [p.playerId, p]));
  const subtitleOf = (playerId: string, position: string | null) => {
    if (!isJudo) return position ? t(`positions.${position}`) : undefined;
    const p = progress.get(playerId);
    if (!p) return undefined;
    const extra = isStaff ? progressLabel(p, t) : '';
    return [gradeName(p.grade), extra].filter(Boolean).join(' · ');
  };

  return (
    <Screen onRefresh={() => { players.refetch(); events.refetch(); if (isJudo) judo.refetch(); }}>
      <Stack.Screen options={{ title: L(tm.name) }} />
      <Card>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <Badge text={tm.abbr} size={56} />
          <View style={{ flex: 1 }}>
            <T variant="title">{L(tm.name)}</T>
            <T variant="small">{[t('team.players', { count: tm.playerCount }), sport.hasTeamRecord ? t('team.record', { w: tm.wins, l: tm.losses }) : null].filter(Boolean).join(' · ')}</T>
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
              left={<Avatar url={p.photoStatus === 'approved' ? p.photoUrl : null} text={avatarText(tm.sport, p)} />}
              title={`${p.firstName} ${p.lastName}`}
              subtitle={subtitleOf(p.id, p.position)}
              right={isJudo && progress.get(p.id) ? <Belt grade={progress.get(p.id)!.grade} width={28} /> : undefined}
              onPress={() => openPlayer(p.id)}
            />
          </View>
        ))}
      </Card>

      <T variant="small" style={{ textAlign: 'center' }}>{t('team.shopSoon')}</T>
    </Screen>
  );
}
