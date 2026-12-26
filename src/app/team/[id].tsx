import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { EventRow, openPlayer } from '@/components/domain';
import { JoinTeamCard } from '@/components/join-team-card';
import { AddExistingPlayer, AddPlayerForm, RosterEntryEditor, TeamCoaches } from '@/components/roster';
import { TeamHeader } from '@/components/team-header';
import { Avatar, Card, Divider, Empty, ErrorView, Loading, Row, Screen, SectionHeader } from '@/components/ui';
import { RequireRepo } from '@/data/DataProvider';
import { useClubAction, useEvents, useMe, usePlayers, useTeam, useTeamJoins } from '@/data/queries';
import { useLang } from '@/i18n/useLang';
import { logoInitial } from '@/lib/club-logo-initial';
import { childErrorKey } from '@/lib/children';
import { showError } from '@/lib/confirm';
import { upcomingRange } from '@/lib/dates';
import { positionsLabel } from '@/lib/positions';
import { canCoach } from '@/lib/roles';

/** 球隊頁：負責教練、接下來 3 個活動與球員名單；教練職員可以編輯名單。 */
function TeamScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useLang();
  const team = useTeam(id);
  const players = usePlayers(id);
  const events = useEvents({ kind: 'team', teamId: id }, upcomingRange(new Date(), 60));
  const me = useMe();
  const joins = useTeamJoins();
  const request = useClubAction((repo, playerId: string) => repo.requestTeamJoin(id, playerId));
  const cancel = useClubAction((repo, joinId: string) => repo.cancelTeamJoin(joinId));
  const coach = canCoach(me.data?.role);
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);

  if (team.isLoading) return <Loading />;
  if (team.error) return <ErrorView error={team.error} onRetry={team.refetch} />;
  const tm = team.data!;
  const tryIt = async (f: () => Promise<unknown>) => {
    try {
      await f();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const key = childErrorKey(msg);
      showError(t('common.error'), key ? t(key) : msg);
    }
  };
  const upcoming = (events.data ?? []).slice(0, 3);

  return (
    <Screen onRefresh={() => { team.refetch(); players.refetch(); events.refetch(); joins.refetch(); }}>
      <Stack.Screen options={{ title: tm.name }} />
      <TeamHeader team={tm} />

      {me.data && joins.data ? (
        <JoinTeamCard
          teamId={tm.id}
          me={me.data}
          joins={joins.data}
          onRequest={(playerId) => tryIt(() => request.mutateAsync(playerId))}
          onCancel={(joinId) => tryIt(() => cancel.mutateAsync(joinId))}
          busy={request.isPending || cancel.isPending}
        />
      ) : null}

      <TeamCoaches teamId={tm.id} role={me.data?.role} />

      <Card>
        <SectionHeader title={t('team.schedule')} />
        {upcoming.length ? upcoming.map((e) => <EventRow key={e.id} event={e} />) : <Empty text={t('schedule.empty')} />}
      </Card>

      <Card>
        <SectionHeader
          title={t('team.roster')}
          actionLabel={coach ? (editing ? t('common.done') : t('roster.edit')) : undefined}
          onAction={coach ? () => { setEditing((x) => !x); setSelected(null); } : undefined}
        />
        {editing ? <AddExistingPlayer teamId={tm.id} /> : null}
        {editing ? <AddPlayerForm teamId={tm.id} onDone={() => undefined} /> : null}
        {editing ? <Divider /> : null}
        {players.isLoading ? (
          <Loading />
        ) : players.data?.length ? (
          players.data.map((p, i) => (
            <View key={p.id}>
              {i > 0 ? <Divider /> : null}
              <Row
                left={<Avatar url={null} text={p.jerseyNumber ?? logoInitial(p.firstName)} />}
                title={`${p.firstName} ${p.lastName}`.trim()}
                subtitle={positionsLabel(p.position, (x) => t(`positions.${x}`, { defaultValue: x })) ?? undefined}
                onPress={() => (editing ? setSelected(selected === p.id ? null : p.id) : openPlayer(p.id))}
              />
              {editing && selected === p.id ? <RosterEntryEditor teamId={tm.id} player={p} onDone={() => setSelected(null)} /> : null}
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
