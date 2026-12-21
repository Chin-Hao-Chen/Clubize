import { router } from 'expo-router';
import { View } from 'react-native';

import { RoleChips } from '@/components/MemberRoles';
import { Card, Divider, Empty, ErrorView, Loading, Row, Screen, T } from '@/components/ui';
import { useClubPeople, usePermissions, useTeams } from '@/data/queries';
import { useLang } from '@/i18n/useLang';

/** Club admins: everyone in the club with an account and all their roles. */
export default function MembersScreen() {
  const { t } = useLang();
  const perms = usePermissions();
  const people = useClubPeople(perms.isClubAdmin);
  const teams = useTeams();

  if (perms.loading || people.isLoading) return <Loading />;
  if (!perms.isClubAdmin) return <Screen><Card><Empty text={t('members.notAllowed')} /></Card></Screen>;
  if (people.error) return <ErrorView error={people.error} onRetry={people.refetch} />;

  return (
    <Screen onRefresh={() => people.refetch()}>
      <T variant="small">{t('members.intro')}</T>
      <Card>
        {people.data?.length ? (
          people.data.map((p, i) => (
            <View key={p.userId}>
              {i > 0 ? <Divider /> : null}
              <Row
                title={p.name || t('teamAdmin.noName')}
                onPress={() => router.push({ pathname: '/members/[id]', params: { id: p.userId } })}
                chevron
              />
              <View style={{ paddingBottom: 8 }}>
                <RoleChips person={p} teams={teams.data} />
              </View>
            </View>
          ))
        ) : (
          <Empty text={t('members.empty')} />
        )}
      </Card>
    </Screen>
  );
}
