import { useState } from 'react';
import { View } from 'react-native';

import { openPlayer } from '@/components/domain';
import { ChoiceChips, TextField } from '@/components/form';
import { HeaderBell } from '@/components/header-bell';
import { Avatar, Card, Divider, Empty, ErrorView, Loading, Row, Screen } from '@/components/ui';
import { RequireRepo } from '@/data/DataProvider';
import { useClubPlayers, usePlayers, useTeams } from '@/data/queries';
import { useLang } from '@/i18n/useLang';
import { logoInitial } from '@/lib/club-logo-initial';
import { playerList } from '@/lib/player-list';
import { positionsLabel } from '@/lib/positions';

/** 選單「球員」：俱樂部各隊的球員，可搜尋與用球隊篩選。 */
function PlayersScreen() {
  const { t, t2 } = useLang();
  const [team, setTeam] = useState('all');
  const [query, setQuery] = useState('');
  const teams = useTeams();
  const everyone = useClubPlayers();
  // 選了某一隊就讀那一隊的名單，才會是那一隊的背號與守位
  const ofTeam = usePlayers(team === 'all' ? null : team);
  const players = team === 'all' ? everyone : ofTeam;
  const error = teams.error ?? players.error;
  const refetch = () => {
    teams.refetch();
    players.refetch();
  };

  if (error) return <ErrorView error={error} onRetry={refetch} />;
  if (teams.isLoading || everyone.isLoading) return <Loading />;
  const active = (teams.data ?? []).filter((x) => !x.archived);
  const list = playerList(players.data ?? [], query);

  return (
    <Screen onRefresh={refetch}>
      <HeaderBell />
      <TextField label={t2('playerList.search')} value={query} onChangeText={setQuery} autoCapitalize="none" />
      {active.length > 1 ? (
        <ChoiceChips options={[{ key: 'all', label: t('schedule.allTeams') }, ...active.map((x) => ({ key: x.id, label: x.name }))]} value={team} onChange={setTeam} />
      ) : null}
      <Card>
        {list.map((p, i) => (
          <View key={p.id}>
            {i > 0 ? <Divider /> : null}
            <Row
              left={<Avatar url={null} text={p.jerseyNumber ?? logoInitial(p.firstName)} />}
              title={`${p.firstName} ${p.lastName}`.trim()}
              subtitle={[active.filter((x) => p.teamIds.includes(x.id)).map((x) => x.name).join('、'), positionsLabel(p.position, (x) => t(`positions.${x}`, { defaultValue: x }))].filter(Boolean).join(' · ')}
              onPress={() => openPlayer(p.id)}
            />
          </View>
        ))}
        {list.length || players.isLoading ? null : <Empty text={t2(query.trim() ? 'playerList.noMatch' : 'playerList.none')} />}
      </Card>
    </Screen>
  );
}

export default function PlayersRoute() {
  return <RequireRepo fallback={<Loading />}><PlayersScreen /></RequireRepo>;
}
