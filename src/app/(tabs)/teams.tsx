import { router } from 'expo-router';
import { View } from 'react-native';

import { openTeam } from '@/components/domain';
import { Badge, Card, Chip, Divider, ErrorView, Loading, Row, Screen, SectionHeader, T } from '@/components/ui';
import { useClub, useMe, usePermissions, useTeams } from '@/data/queries';
import { useLang } from '@/i18n/useLang';
import { sportConfig } from '@/sports';

export default function TeamsScreen() {
  const { t, L } = useLang();
  const club = useClub();
  const teams = useTeams();
  const me = useMe();
  const perms = usePermissions();

  if (club.isLoading || teams.isLoading) return <Loading />;
  if (club.error || teams.error) return <ErrorView error={club.error ?? teams.error} onRetry={() => { club.refetch(); teams.refetch(); }} />;

  const mine = new Set([...(me.data?.memberTeamIds ?? []), ...(me.data?.staffTeamIds ?? [])]);
  const c = club.data!;

  return (
    <Screen onRefresh={() => teams.refetch()}>
      <Card>
        <T variant="small">{t('club.overview')}</T>
        <T variant="title">{c.name}</T>
        {L(c.description) ? <T>{L(c.description)}</T> : null}
        <View style={{ gap: 2 }}>
          {c.foundedYear ? <T variant="small">{t('club.founded', { year: c.foundedYear })}</T> : null}
          {c.homeField ? <T variant="small">{t('club.homeField', { name: c.homeField })}</T> : null}
          <T variant="small">{c.sports.map((s) => t(`sports.${s}`)).join(' · ')}</T>
        </View>
      </Card>

      <Card>
        <SectionHeader
          title={t('club.ourTeams')}
          actionLabel={perms.isClubAdmin ? t('teamAdmin.manage') : undefined}
          onAction={() => router.push('/team/manage')}
        />
        {teams.data!.map((team, i) => (
          <View key={team.id}>
            {i > 0 ? <Divider /> : null}
            <Row
              left={<Badge text={team.abbr} />}
              title={L(team.name)}
              subtitle={[
                t('team.players', { count: team.playerCount }),
                sportConfig(team.sport).hasTeamRecord ? t('team.record', { w: team.wins, l: team.losses }) : null,
                c.sports.length > 1 ? t(`sports.${team.sport}`) : null,
              ].filter(Boolean).join(' · ')}
              right={mine.has(team.id) ? <Chip label={t('team.mine')} tone="ok" /> : undefined}
              onPress={() => openTeam(team.id)}
            />
          </View>
        ))}
      </Card>
    </Screen>
  );
}
