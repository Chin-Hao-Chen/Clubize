import { router, Stack } from 'expo-router';
import { View } from 'react-native';

import { ClubInvites } from '@/components/club-invites';
import { Avatar, Card, Chip, Divider, Empty, ErrorView, Loading, Row, Screen, T } from '@/components/ui';
import { RequireRepo } from '@/data/DataProvider';
import { useMe, useMembers } from '@/data/queries';
import { useLang } from '@/i18n/useLang';
import { logoInitial } from '@/lib/club-logo-initial';
import { sortMembers } from '@/lib/members';
import { useClubs } from '@/lib/clubs';
import { canCoach, canManage, roleKey } from '@/lib/roles';

/** 成員清單：管理員與教練職員可看，點進去管理角色與綁定；管理員在這裡邀請成員。 */
function MembersScreen() {
  const { t, t2 } = useLang();
  const me = useMe();
  const { current } = useClubs();
  const allowed = canCoach(me.data?.role);
  const members = useMembers(allowed);

  if (me.isLoading || (allowed && members.isLoading)) return <Loading />;
  if (members.error) return <ErrorView error={members.error} onRetry={members.refetch} />;
  if (!allowed) return <Screen><Empty text={t('members.noAccess')} /></Screen>;
  const list = sortMembers(members.data ?? []);

  return (
    <Screen onRefresh={() => members.refetch()}>
      <Stack.Screen options={{ title: t('members.title') }} />
      {current && canManage(me.data?.role) ? <ClubInvites clubId={current.id} /> : null}
      <T variant="small">{t('members.count', { count: list.length })}</T>
      <Card>
        {list.map((m, i) => (
          <View key={m.userId}>
            {i > 0 ? <Divider /> : null}
            <Row
              left={<Avatar url={null} text={logoInitial(m.name || '?')} />}
              title={m.name || '—'}
              subtitle={m.title ?? undefined}
              right={<Chip label={t2(roleKey(m.role))} tone={m.role === 'admin' ? 'purple' : m.role === 'staff' ? 'blue' : 'neutral'} />}
              onPress={() => router.push({ pathname: '/members/[id]', params: { id: m.userId } })}
            />
          </View>
        ))}
      </Card>
    </Screen>
  );
}

export default function MembersRoute() {
  return (
    <RequireRepo fallback={<Loading />}>
      <MembersScreen />
    </RequireRepo>
  );
}
