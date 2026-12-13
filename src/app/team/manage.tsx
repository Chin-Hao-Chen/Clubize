import { router } from 'expo-router';
import { View } from 'react-native';

import { Checkbox } from '@/components/form';
import { Badge, Button, Card, Divider, Empty, ErrorView, Loading, Row, Screen, SectionHeader, T } from '@/components/ui';
import { useClub, usePermissions, useTeamAdmin, useTeams } from '@/data/queries';
import { SPORTS, type SportId } from '@/data/types';
import { useLang } from '@/i18n/useLang';
import { showError } from '@/lib/confirm';

/** Club admins: the club's sports and all its teams or groups, archived ones included. */
export default function ManageTeamsScreen() {
  const { t, L } = useLang();
  const perms = usePermissions();
  const club = useClub();
  const teams = useTeams({ includeArchived: true });
  const admin = useTeamAdmin();

  if (perms.loading || club.isLoading || teams.isLoading) return <Loading />;
  if (!perms.isClubAdmin) return <Card><Empty text={t('teamAdmin.notAllowed')} /></Card>;
  if (club.error || teams.error) return <ErrorView error={club.error ?? teams.error} onRetry={() => { club.refetch(); teams.refetch(); }} />;

  const sports = club.data!.sports;
  const active = teams.data!.filter((x) => !x.archived);
  const archived = teams.data!.filter((x) => x.archived);
  const inUse = new Set(teams.data!.map((x) => x.sport));

  const toggleSport = (s: SportId) => {
    const next = sports.includes(s) ? sports.filter((x) => x !== s) : [...sports, s];
    if (!next.length) return;
    if (!next.includes(s) && inUse.has(s)) {
      showError(t('teamAdmin.sportInUseTitle'), t('teamAdmin.sportInUse', { sport: t(`sports.${s}`) }));
      return;
    }
    admin.mutate({ kind: 'sports', sports: next }, { onError: (e) => showError(t('common.error'), e.message) });
  };

  const row = (x: (typeof active)[number]) => (
    <Row
      key={x.id}
      left={<Badge text={x.abbr} />}
      title={L(x.name)}
      subtitle={[
        t('team.players', { count: x.playerCount }),
        sports.length > 1 ? t(`sports.${x.sport}`) : null,
        x.level ? t(`level.${x.level}`) : null,
        x.season ? t('teamAdmin.seasonShort', { year: x.season }) : null,
      ].filter(Boolean).join(' · ')}
      onPress={() => router.push({ pathname: '/team/edit', params: { id: x.id } })}
    />
  );

  return (
    <Screen>
      <Card>
        <T variant="heading">{t('teamAdmin.sports')}</T>
        {SPORTS.map((s) => (
          <Checkbox
            key={s}
            label={sports[0] === s ? t('teamAdmin.mainSport', { sport: t(`sports.${s}`) }) : t(`sports.${s}`)}
            value={sports.includes(s)}
            onChange={() => toggleSport(s)}
          />
        ))}
        <T variant="caption">{t('teamAdmin.sportsHint')}</T>
      </Card>

      <Card>
        <SectionHeader title={t('club.ourTeams')} />
        {active.map((x, i) => (
          <View key={x.id}>
            {i > 0 ? <Divider /> : null}
            {row(x)}
          </View>
        ))}
        <Button label={t('teamAdmin.add')} icon="add" onPress={() => router.push('/team/edit')} />
      </Card>

      {archived.length ? (
        <Card>
          <SectionHeader title={t('teamAdmin.archived')} />
          {archived.map((x, i) => (
            <View key={x.id}>
              {i > 0 ? <Divider /> : null}
              {row(x)}
            </View>
          ))}
          <T variant="caption">{t('teamAdmin.archivedHint')}</T>
        </Card>
      ) : null}
    </Screen>
  );
}
