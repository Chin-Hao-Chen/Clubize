import { View } from 'react-native';

import { ClubCircle } from '@/components/club-mark';
import { openTeam } from '@/components/domain';
import { Badge, Card, Chip, Divider, Empty, ErrorView, Loading, Row, Screen, SectionHeader, T } from '@/components/ui';
import { useClub, useMe, useTeams } from '@/data/queries';
import { myPlayers } from '@/data/types';
import { useLang } from '@/i18n/useLang';
import { logoInitial } from '@/lib/club-logo-initial';

/** 球隊分頁：俱樂部名稱與 logo，下方是所有（未封存的）球隊。 */
export default function TeamsScreen() {
  const { t } = useLang();
  const club = useClub();
  const teams = useTeams();
  const me = useMe();

  if (club.isLoading || teams.isLoading) return <Loading />;
  if (club.error || teams.error) return <ErrorView error={club.error ?? teams.error} onRetry={() => { club.refetch(); teams.refetch(); }} />;

  const mine = new Set(me.data ? myPlayers(me.data).flatMap((p) => p.teamIds) : []);
  const c = club.data!;
  const list = (teams.data ?? []).filter((x) => !x.archived);

  return (
    <Screen onRefresh={() => { club.refetch(); teams.refetch(); }}>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <ClubCircle name={c.name} url={c.logoUrl} size={76} rowSize={56} />
          <View style={{ flex: 1, gap: 2 }}>
            <T variant="small">{t('club.overview')}</T>
            <T variant="title">{c.name}</T>
          </View>
        </View>
      </Card>

      <Card>
        <SectionHeader title={t('club.ourTeams')} />
        {list.length ? (
          list.map((team, i) => (
            <View key={team.id}>
              {i > 0 ? <Divider /> : null}
              <Row
                left={<Badge text={team.shortName ?? logoInitial(team.name)} />}
                title={team.name}
                subtitle={t('team.players', { count: team.playerCount })}
                right={mine.has(team.id) ? <Chip label={t('team.mine')} tone="ok" /> : undefined}
                onPress={() => openTeam(team.id)}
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
