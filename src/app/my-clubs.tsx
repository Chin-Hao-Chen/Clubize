import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { View } from 'react-native';

import { ClubCircle } from '@/components/club-mark';
import { Card, Divider, Row, Screen, SectionHeader } from '@/components/ui';
import { useLang } from '@/i18n/useLang';
import { useClubs } from '@/lib/clubs';
import { canCoach, canManage, roleKey } from '@/lib/roles';
import { useTheme } from '@/theme/ThemeProvider';

/** 我的俱樂部：切換俱樂部、管理目前的俱樂部、加入或建立其他俱樂部。從「我」分頁最上面進來。 */
export default function MyClubsScreen() {
  const { colors } = useTheme();
  const { t, t2 } = useLang();
  const { clubs, current, select } = useClubs();
  return (
    <Screen>
      <Card>
        {clubs.map((c, i) => (
          <View key={c.id}>
            {i > 0 ? <Divider /> : null}
            <Row
              left={<ClubCircle name={c.name} url={c.logoUrl} size={48} rowSize={32} />}
              title={c.name}
              subtitle={t2(roleKey(c.role))}
              onPress={() => select(c.id)}
              chevron={false}
              right={c.id === current?.id ? <Ionicons name="checkmark" size={22} color={colors.accentText} accessibilityLabel={t('common.selected')} /> : undefined}
            />
          </View>
        ))}
      </Card>

      {current && canCoach(current.role) ? (
        <Card>
          <SectionHeader title={current.name} />
          <Row title={t('members.title')} subtitle={t('members.manageHint')} onPress={() => router.push('/members')} left={<Ionicons name="people-outline" size={20} color={colors.accentText} />} />
          <Divider />
          <Row title={t('requests.title')} onPress={() => router.push('/requests')} left={<Ionicons name="person-add-outline" size={20} color={colors.accentText} />} />
          {canManage(current.role) ? (
            <>
              <Divider />
              <Row title={t2('club.manage')} subtitle={t2('club.manageHint')} onPress={() => router.push('/club-manage')} left={<Ionicons name="settings-outline" size={20} color={colors.accentText} />} />
            </>
          ) : null}
        </Card>
      ) : null}

      <Card>
        <Row title={t2('club.joinAnother')} onPress={() => router.push('/join')} left={<Ionicons name="enter-outline" size={20} color={colors.accentText} />} />
        <Divider />
        <Row title={t2('club.createAnother')} onPress={() => router.push('/create-club')} left={<Ionicons name="add-circle-outline" size={20} color={colors.accentText} />} />
      </Card>
    </Screen>
  );
}
